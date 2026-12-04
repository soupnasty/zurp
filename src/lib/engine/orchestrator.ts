import { db } from "@/db";
import { eq, and, inArray, gte } from "drizzle-orm";
import * as schema from "@/db/schema";
import type { MatcherTransaction, MatchedStatus } from "@/lib/types";
import { runMatcher } from "./matcher";
import { detectAnniversary } from "./anniversary-detector";
import { getCurrentCycleBounds } from "./cycle-utils";
import { roundCents } from "./money";
import { getCardDefinition } from "@/lib/cards";
import { generateAndPersistInsights } from "@/lib/insights/orchestrator";
import { generateAndPersistAlerts } from "@/lib/alerts/orchestrator";
import { computeAndPersistPointsSummary, clearPointsSummary } from "@/lib/points/persistence";
import { computeAndPersistSimulations, clearSimulations } from "@/lib/points/simulation-persistence";

/**
 * Process new transactions for a Plaid connection.
 * Reads from DB, runs the matching engine, and writes results.
 */
export async function processTransactionsForConnection(
  plaidConnectionId: string
) {
  // Get the connection
  const connection = await db.query.plaidConnections.findFirst({
    where: eq(schema.plaidConnections.id, plaidConnectionId),
  });

  if (!connection) throw new Error(`Connection ${plaidConnectionId} not found`);

  // Find the active card profile for this connection
  const cardProfile = await db.query.cardProfiles.findFirst({
    where: and(
      eq(schema.cardProfiles.plaidConnectionId, plaidConnectionId),
      eq(schema.cardProfiles.isActive, true)
    ),
  });

  if (!cardProfile) throw new Error(`Connection ${plaidConnectionId} has no active card profile`);

  const cardDef = getCardDefinition(cardProfile.cardType);
  if (!cardDef) throw new Error(`Card definition ${cardProfile.cardType} not found`);

  // Fetch unmatched transactions for this connection
  const rawTransactions = await db.query.transactions.findMany({
    where: and(
      eq(schema.transactions.plaidConnectionId, plaidConnectionId),
      eq(schema.transactions.matchedStatus, "unmatched")
    ),
  });

  if (rawTransactions.length === 0) {
    // No new transactions to match, but still recompute summaries
    // (e.g. after historical backfill when all txns were already processed)
    await recomputeSummaries(connection.userId, cardProfile, plaidConnectionId);
    return;
  }

  // Run anniversary detection
  const allTransactions = await db.query.transactions.findMany({
    where: eq(schema.transactions.plaidConnectionId, plaidConnectionId),
  });

  const txForDetection: MatcherTransaction[] = allTransactions.map(txToMatcherTx);

  // Only attempt anniversary detection for cards with annual fees.
  // $0-fee cards (CFF, CFU) never charge a fee, so there's nothing to detect.
  if (cardProfile.anniversarySource === "pending" && cardDef.annualFee > 0) {
    const detection = detectAnniversary(
      txForDetection,
      cardDef.annualFee,
      cardDef.feeDescriptor
    );

    if (detection.detected && detection.anniversaryDate && detection.transactionId) {
      await db
        .update(schema.cardProfiles)
        .set({
          anniversaryDate: detection.anniversaryDate,
          anniversarySource: "auto_detected",
        })
        .where(eq(schema.cardProfiles.id, cardProfile.id));

      await db
        .update(schema.transactions)
        .set({ isAnnualFee: true })
        .where(eq(schema.transactions.id, detection.transactionId));

      cardProfile.anniversaryDate = detection.anniversaryDate;
    }
  }

  // Ensure benefit usage records exist for current periods + transaction months
  await initializeBenefitUsage(
    connection.userId,
    cardProfile.cardType,
    cardProfile.id,
    cardProfile.anniversaryDate,
    rawTransactions.map((tx) => tx.date)
  );

  // Pre-fetch all usage records (used by overrides, matcher, match writing, and flag replay)
  const usageRecords = await db.query.benefitUsage.findMany({
    where: and(
      eq(schema.benefitUsage.userId, connection.userId),
      eq(schema.benefitUsage.cardProfileId, cardProfile.id)
    ),
  });

  // Build lookup map keyed by "benefitId:periodKey"
  const usageLookup = new Map<string, typeof usageRecords[number]>();
  for (const usage of usageRecords) {
    usageLookup.set(`${usage.benefitId}:${usage.periodKey}`, usage);
  }

  // Replay durable manual redemption overrides (before auto-matching)
  const overrides = await db.query.benefitOverrides.findMany({
    where: and(
      eq(schema.benefitOverrides.userId, connection.userId),
      eq(schema.benefitOverrides.cardProfileId, cardProfile.id)
    ),
  });

  // Collect override updates and execute sequentially to avoid
  // parallel HTTP request storms on Neon's HTTP driver
  const overrideIds: { id: string; creditAmount: number }[] = [];
  for (const override of overrides) {
    const benefitDef = cardDef.benefits.find((b) => b.id === override.benefitId);
    if (!benefitDef) continue;

    const usageRecord = usageLookup.get(`${override.benefitId}:${override.periodKey}`);
    if (usageRecord && !usageRecord.isFullyUsed) {
      // Mutate in-memory so downstream code sees overridden state
      usageRecord.amountUsed = benefitDef.creditAmount;
      usageRecord.amountRemaining = 0;
      usageRecord.isFullyUsed = true;
      usageRecord.manualOverride = true;

      overrideIds.push({ id: usageRecord.id, creditAmount: benefitDef.creditAmount });
    }
  }
  for (const { id, creditAmount } of overrideIds) {
    await db
      .update(schema.benefitUsage)
      .set({
        amountUsed: creditAmount,
        amountRemaining: 0,
        isFullyUsed: true,
        manualOverride: true,
        updatedAt: new Date(),
      })
      .where(eq(schema.benefitUsage.id, id));
  }

  // Build usage map keyed by "benefitId:periodKey" — includes ALL periods
  // so cross-month transaction batches resolve against correct usage data
  const usageMap = new Map<string, number>();
  for (const usage of usageRecords) {
    usageMap.set(`${usage.benefitId}:${usage.periodKey}`, usage.amountUsed);
  }

  // Run matcher — sort transactions by date so older ones match first
  const matcherTx: MatcherTransaction[] = rawTransactions
    .map(txToMatcherTx)
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  const result = runMatcher(matcherTx, {
    benefits: cardDef.benefits,
    usageMap,
    anniversaryDate: cardProfile.anniversaryDate,
  });

  // Fetch removed flags for this user to skip flagged-out matches
  const removedFlags = await db.query.transactionFlags.findMany({
    where: and(
      eq(schema.transactionFlags.userId, connection.userId),
      eq(schema.transactionFlags.flagType, "removed")
    ),
  });

  const removedFlagSet = new Set(
    removedFlags.map((f) => `${f.transactionId}:${f.benefitId}`)
  );

  // Track running usage totals per benefit+period (avoids stale reads)
  const runningUsage = new Map<string, number>();
  for (const usage of usageRecords) {
    runningUsage.set(`${usage.benefitId}:${usage.periodKey}`, usage.amountUsed);
  }

  // Build tx lookup for date-aware period resolution
  const txLookup = new Map(rawTransactions.map((tx) => [tx.id, tx]));

  // Phase 1: Process matches in-memory, collecting batch operations
  const matchedTxInserts: (typeof schema.matchedTx.$inferInsert)[] = [];
  const matchedTransactionIds: string[] = [];
  // Track final state per usage record: id → {newUsed, effectiveCredit}
  const usageFinalState = new Map<string, { newUsed: number; effectiveCredit: number }>();

  for (const match of result.matches) {
    if (removedFlagSet.has(`${match.transactionId}:${match.benefitId}`)) {
      continue;
    }

    const benefit = cardDef.benefits.find((b) => b.id === match.benefitId)!;
    const matchTx = txLookup.get(match.transactionId);
    const bounds = getCurrentCycleBounds(
      benefit.cycle,
      matchTx?.date ?? new Date(),
      cardProfile.anniversaryDate
    );

    const usageRecord = usageLookup.get(`${match.benefitId}:${bounds.periodKey}`);
    if (!usageRecord) continue;

    const effectiveCredit =
      benefit.carriesOver && benefit.maxAccrued
        ? benefit.maxAccrued
        : benefit.creditAmount;

    const usageKey = `${benefit.id}:${bounds.periodKey}`;
    const currentUsed = runningUsage.get(usageKey) ?? 0;

    // Purchases consume remaining credit; refunds (negative creditApplied)
    // release usage, floored at zero.
    let creditApplied: number;
    if (match.creditApplied < 0) {
      creditApplied = -roundCents(Math.min(-match.creditApplied, currentUsed));
      if (creditApplied === 0) continue;
    } else {
      if (currentUsed >= effectiveCredit) continue;
      creditApplied = roundCents(
        Math.min(match.creditApplied, effectiveCredit - currentUsed)
      );
    }

    matchedTxInserts.push({
      transactionId: match.transactionId,
      benefitUsageId: usageRecord.id,
      creditApplied,
      matchMethod: match.matchMethod,
      matchConfidence: match.matchConfidence,
    });
    matchedTransactionIds.push(match.transactionId);

    const newUsed = roundCents(Math.max(0, currentUsed + creditApplied));
    runningUsage.set(usageKey, newUsed);
    usageFinalState.set(usageRecord.id, { newUsed, effectiveCredit });
  }

  // Phase 2: Batch writes
  if (matchedTxInserts.length > 0) {
    await db
      .insert(schema.matchedTx)
      .values(matchedTxInserts)
      .onConflictDoNothing();
  }
  if (matchedTransactionIds.length > 0) {
    await db
      .update(schema.transactions)
      .set({ matchedStatus: "matched" as MatchedStatus })
      .where(inArray(schema.transactions.id, matchedTransactionIds));
  }
  // Sequential updates to avoid parallel HTTP request storm on Neon
  for (const [usageId, { newUsed, effectiveCredit }] of usageFinalState.entries()) {
    await db
      .update(schema.benefitUsage)
      .set({
        amountUsed: newUsed,
        amountRemaining: Math.max(0, effectiveCredit - newUsed),
        isFullyUsed: newUsed >= effectiveCredit,
        updatedAt: new Date(),
      })
      .where(eq(schema.benefitUsage.id, usageId));
  }

  // Batch mark ambiguous transactions. Defensively exclude anything that
  // received a match above — a transaction must never be credited AND
  // flagged for review at the same time.
  const matchedIdSet = new Set(matchedTransactionIds);
  const ambiguousOnly = result.ambiguousTransactions.filter(
    (id) => !matchedIdSet.has(id)
  );
  if (ambiguousOnly.length > 0) {
    await db
      .update(schema.transactions)
      .set({ matchedStatus: "ambiguous" as MatchedStatus })
      .where(inArray(schema.transactions.id, ambiguousOnly));
  }

  // Replay "skipped" flags — batch override ambiguous back to skipped
  const skippedFlags = await db.query.transactionFlags.findMany({
    where: and(
      eq(schema.transactionFlags.userId, connection.userId),
      eq(schema.transactionFlags.flagType, "skipped")
    ),
  });

  const skippedTxIds = skippedFlags.map((f) => f.transactionId);
  if (skippedTxIds.length > 0) {
    await db
      .update(schema.transactions)
      .set({ matchedStatus: "skipped" as MatchedStatus })
      .where(
        and(
          inArray(schema.transactions.id, skippedTxIds),
          eq(schema.transactions.matchedStatus, "ambiguous")
        )
      );
  }

  // Replay "added" flags — recreate manual matches that survived reprocessing
  const addedFlags = await db.query.transactionFlags.findMany({
    where: and(
      eq(schema.transactionFlags.userId, connection.userId),
      eq(schema.transactionFlags.flagType, "added")
    ),
  });

  if (addedFlags.length > 0) {
    // Fetch the flagged transactions first: the billing period a manual
    // match belongs to is determined by the TRANSACTION's date, not by
    // when this replay happens to run. (Resolving from "now" migrated
    // old manual matches into the current period on every reprocess.)
    const flagTransactions = await db.query.transactions.findMany({
      where: inArray(
        schema.transactions.id,
        addedFlags.map((f) => f.transactionId)
      ),
    });
    const flagTxMap = new Map(flagTransactions.map((tx) => [tx.id, tx]));

    // Resolve bounds per flag from its transaction's date
    const flagUsageIds = new Set<string>();
    const flagBoundsMap = new Map<string, ReturnType<typeof getCurrentCycleBounds>>();

    for (const flag of addedFlags) {
      const benefitDef = cardDef.benefits.find((b) => b.id === flag.benefitId);
      if (!benefitDef) continue;

      const tx = flagTxMap.get(flag.transactionId);
      if (!tx) continue;

      const bounds = getCurrentCycleBounds(
        benefitDef.cycle,
        tx.date,
        cardProfile.anniversaryDate
      );
      flagBoundsMap.set(flag.id, bounds);

      const usageRecord = usageLookup.get(`${flag.benefitId}:${bounds.periodKey}`);
      if (usageRecord) {
        flagUsageIds.add(usageRecord.id);
      }
    }

    // Bulk fetch existing matches for dedup
    const existingMatches =
      flagUsageIds.size > 0
        ? await db.query.matchedTx.findMany({
            where: inArray(
              schema.matchedTx.benefitUsageId,
              Array.from(flagUsageIds)
            ),
          })
        : [];

    const existingMatchSet = new Set(
      existingMatches.map((m) => `${m.transactionId}:${m.benefitUsageId}`)
    );

    // Process in-memory, tracking running usage across flags
    const flagMatchInserts: (typeof schema.matchedTx.$inferInsert)[] = [];
    const flagMatchedTxIds: string[] = [];
    const flagUsageUpdates = new Map<string, { newUsed: number; effectiveCredit: number }>();

    for (const flag of addedFlags) {
      const benefitDef = cardDef.benefits.find((b) => b.id === flag.benefitId);
      if (!benefitDef) continue;

      const bounds = flagBoundsMap.get(flag.id);
      if (!bounds) continue;

      const usageRecord = usageLookup.get(`${flag.benefitId}:${bounds.periodKey}`);
      if (!usageRecord) continue;

      if (existingMatchSet.has(`${flag.transactionId}:${usageRecord.id}`)) continue;

      const tx = flagTxMap.get(flag.transactionId);
      if (!tx) continue;

      const effectiveCredit =
        benefitDef.carriesOver && benefitDef.maxAccrued
          ? benefitDef.maxAccrued
          : benefitDef.creditAmount;

      // Use running total from earlier phases (auto-match may have updated it)
      const usageKey = `${benefitDef.id}:${bounds.periodKey}`;
      const currentUsed = runningUsage.get(usageKey) ?? usageRecord.amountUsed;
      const remaining = Math.max(0, effectiveCredit - currentUsed);

      const creditApplied = roundCents(Math.min(tx.amount, remaining));
      if (creditApplied <= 0) continue;

      flagMatchInserts.push({
        transactionId: flag.transactionId,
        benefitUsageId: usageRecord.id,
        creditApplied,
        matchMethod: "manual",
        matchConfidence: "high",
      });
      flagMatchedTxIds.push(flag.transactionId);

      const newUsed = roundCents(currentUsed + creditApplied);
      runningUsage.set(usageKey, newUsed);
      flagUsageUpdates.set(usageRecord.id, { newUsed, effectiveCredit });
    }

    // Batch writes
    if (flagMatchInserts.length > 0) {
      await db
        .insert(schema.matchedTx)
        .values(flagMatchInserts)
        .onConflictDoNothing();
    }
    if (flagMatchedTxIds.length > 0) {
      await db
        .update(schema.transactions)
        .set({ matchedStatus: "matched" as MatchedStatus })
        .where(inArray(schema.transactions.id, flagMatchedTxIds));
    }
    // Sequential updates to avoid parallel HTTP request storm on Neon
    for (const [usageId, { newUsed, effectiveCredit }] of flagUsageUpdates.entries()) {
      await db
        .update(schema.benefitUsage)
        .set({
          amountUsed: newUsed,
          amountRemaining: Math.max(0, effectiveCredit - newUsed),
          isFullyUsed: newUsed >= effectiveCredit,
          updatedAt: new Date(),
        })
        .where(eq(schema.benefitUsage.id, usageId));
    }
  }

  await recomputeSummaries(connection.userId, cardProfile, plaidConnectionId);
}

/**
 * Recompute points summaries, card simulations, insights, and debug reports.
 * Called after matching and also when there are no new transactions to match
 * (to pick up changes in date bounds or reprocessing).
 */
export async function recomputeSummaries(
  userId: string,
  cardProfile: { id: string; cardType: string; anniversaryDate?: Date | null },
  plaidConnectionId: string
) {
  // Compute and persist points earning summaries (anniversary-year for Track, rolling-365 for Compare)
  try {
    await computeAndPersistPointsSummary(
      userId,
      cardProfile.id,
      cardProfile.cardType,
      { periodType: "anniversary_year", anniversaryDate: cardProfile.anniversaryDate ?? null },
    );
  } catch (err) {
    console.error("Points summary (anniversary) failed:", err);
  }

  try {
    await computeAndPersistPointsSummary(
      userId,
      cardProfile.id,
      cardProfile.cardType,
      { periodType: "rolling_365" },
    );
  } catch (err) {
    console.error("Points summary (rolling) failed:", err);
  }

  // Precompute card simulations (all cards × 2 portal modes)
  try {
    await computeAndPersistSimulations(
      userId,
      cardProfile.id,
    );
  } catch (err) {
    console.error("Card simulations failed:", err);
  }

  // Generate insights after all matches are written
  try {
    await generateAndPersistInsights(userId);
  } catch (err) {
    console.error("Insight generation failed:", err);
    // Non-fatal: don't block transaction processing
  }

  // Refresh the alert stream after matching + insights
  try {
    await generateAndPersistAlerts(userId);
  } catch (err) {
    console.error("Alert generation failed:", err);
    // Non-fatal: don't block transaction processing
  }

  // Write debug transaction report (dev only, tree-shaken in production)
  if (process.env.NODE_ENV === "development") {
    try {
      const { writeDebugReport } = await import("./debug-report");
      await writeDebugReport(plaidConnectionId);
    } catch (err) {
      console.error("Debug report failed:", err);
    }
  }

  // Tier L: classify newly-seen unclassified merchants via LLM cache.
  // Runs last, never blocks or fails the sync; no-op without ANTHROPIC_API_KEY.
  try {
    const { runLlmClassification } = await import("@/lib/points/llm-classifier");
    const { categoryNotExcluded } = await import("@/lib/points/tx-filter");
    const txs = await db.query.transactions.findMany({
      where: and(
        eq(schema.transactions.plaidConnectionId, plaidConnectionId),
        eq(schema.transactions.pending, false),
        eq(schema.transactions.isAnnualFee, false),
        categoryNotExcluded()
      ),
      columns: {
        merchantName: true,
        merchantEntityId: true,
        amount: true,
        plaidCategoryPrimary: true,
        plaidCategoryDetailed: true,
        paymentChannel: true,
      },
    });
    await runLlmClassification(txs);
  } catch (err) {
    console.error("LLM classification failed:", err);
  }
}

/**
 * Initialize benefit usage records for current period + any periods
 * that have unmatched transactions (so cross-month matching works).
 */
export async function initializeBenefitUsage(
  userId: string,
  cardType: string,
  cardProfileId: string,
  anniversaryDate: Date | null,
  transactionDates?: Date[]
) {
  const cardDef = getCardDefinition(cardType);
  if (!cardDef) return;

  // Collect one reference date per (year, month) — current + transaction
  // months. UTC getters: transaction dates are stored at UTC midnight.
  const refDates = new Map<string, Date>();
  const now = new Date();
  refDates.set(`${now.getUTCFullYear()}-${now.getUTCMonth()}`, now);
  if (transactionDates) {
    for (const d of transactionDates) {
      const key = `${d.getUTCFullYear()}-${d.getUTCMonth()}`;
      if (!refDates.has(key)) refDates.set(key, d);
    }
  }

  // Pre-compute all needed usage records, deduplicating by benefitId:periodKey
  const usageInserts = new Map<string, typeof schema.benefitUsage.$inferInsert>();

  for (const benefit of cardDef.benefits) {
    if (benefit.type === "subscription") continue;

    for (const [, refDate] of refDates) {
      if (benefit.activeMonths && !benefit.activeMonths.includes(refDate.getUTCMonth())) {
        continue;
      }

      const bounds = getCurrentCycleBounds(
        benefit.cycle,
        refDate,
        anniversaryDate
      );

      const dedupKey = `${benefit.id}:${bounds.periodKey}`;
      if (usageInserts.has(dedupKey)) continue;

      const effectiveCredit =
        benefit.carriesOver && benefit.maxAccrued
          ? benefit.maxAccrued
          : benefit.creditAmount;

      usageInserts.set(dedupKey, {
        userId,
        benefitId: benefit.id,
        cardProfileId,
        periodKey: bounds.periodKey,
        cycleStart: bounds.cycleStart,
        cycleEnd: bounds.cycleEnd,
        amountUsed: 0,
        amountRemaining: effectiveCredit,
        isFullyUsed: false,
        carriedFrom: null,
        carriedAmount: 0,
      });
    }
  }

  // Single bulk insert — unique constraint (userId, benefitId, periodKey) handles dedup
  const insertValues = Array.from(usageInserts.values());
  if (insertValues.length > 0) {
    await db
      .insert(schema.benefitUsage)
      .values(insertValues)
      .onConflictDoNothing();
  }
}

/**
 * Reprocess all transactions for a card profile (e.g., when anniversary date changes).
 */
export async function reprocessAllTransactions(cardProfileId: string) {
  const cardProfile = await db.query.cardProfiles.findFirst({
    where: eq(schema.cardProfiles.id, cardProfileId),
  });

  if (!cardProfile) return;

  const connectionId = cardProfile.plaidConnectionId;

  // Clear points summary and simulations for this card profile
  await clearPointsSummary(cardProfileId);
  await clearSimulations(cardProfileId);

  if (!connectionId) {
    // A card added by hand has no transactions to replay, and its usage
    // exists only because the user marked it. Keep every touched row and
    // every ended period (the record of what expired); rebuild the open,
    // untouched ones for the new card type or anniversary.
    await db
      .delete(schema.benefitUsage)
      .where(and(
        eq(schema.benefitUsage.cardProfileId, cardProfileId),
        eq(schema.benefitUsage.amountUsed, 0),
        gte(schema.benefitUsage.cycleEnd, new Date())
      ));
    await initializeBenefitUsage(
      cardProfile.userId,
      cardProfile.cardType,
      cardProfileId,
      cardProfile.anniversaryDate
    );
    return;
  }

  // Reset all matched transactions to unmatched
  await db
    .update(schema.transactions)
    .set({ matchedStatus: "unmatched" as MatchedStatus })
    .where(eq(schema.transactions.plaidConnectionId, connectionId));

  // Clear existing matches and usage
  const usageRecords = await db.query.benefitUsage.findMany({
    where: and(
      eq(schema.benefitUsage.userId, cardProfile.userId),
      eq(schema.benefitUsage.cardProfileId, cardProfileId)
    ),
  });

  const usageIds = usageRecords.map((u) => u.id);
  if (usageIds.length > 0) {
    await db
      .delete(schema.matchedTx)
      .where(inArray(schema.matchedTx.benefitUsageId, usageIds));
  }

  await db
    .delete(schema.benefitUsage)
    .where(and(
      eq(schema.benefitUsage.userId, cardProfile.userId),
      eq(schema.benefitUsage.cardProfileId, cardProfileId)
    ));

  // Re-run processing for the connection
  await processTransactionsForConnection(connectionId);
}

function txToMatcherTx(tx: typeof schema.transactions.$inferSelect): MatcherTransaction {
  return {
    id: tx.id,
    date: tx.date,
    merchantName: tx.merchantName,
    merchantNameRaw: tx.merchantNameRaw,
    amount: tx.amount,
    plaidCategoryPrimary: tx.plaidCategoryPrimary,
    plaidCategoryDetailed: tx.plaidCategoryDetailed,
    pending: tx.pending,
    matchedStatus: tx.matchedStatus as MatchedStatus,
  };
}
