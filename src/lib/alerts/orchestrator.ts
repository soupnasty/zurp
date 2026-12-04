import { db } from "@/db";
import { eq, and, inArray } from "drizzle-orm";
import * as schema from "@/db/schema";
import { getCardDefinition } from "@/lib/cards";
import { getRenewalStatus } from "./queries";
import { readComparison } from "@/lib/points/comparison-reader";
import { decideVerdict } from "@/lib/verdict/decide";
import {
  generateCreditExpiryAlerts,
  generateRenewalVerdictAlert,
  generateConnectionAlerts,
} from "./generators";
import { buildCreditGroups } from "./credit-groups";
import type { AlertCandidate } from "./types";

/**
 * Generate and persist alerts for a user. Runs after every sync, on
 * Rewards view, and on the weekly digest schedule. Idempotent: candidates upsert by
 * (userId, dedupKey); active alerts whose condition cleared are
 * auto-resolved; past-window alerts expire.
 */
export async function generateAndPersistAlerts(userId: string) {
  const now = new Date();

  const [profiles, connections] = await Promise.all([
    db.query.cardProfiles.findMany({
      where: eq(schema.cardProfiles.userId, userId),
    }),
    db.query.plaidConnections.findMany({
      where: eq(schema.plaidConnections.userId, userId),
      columns: { id: true, institutionName: true, status: true },
    }),
  ]);

  const candidates: AlertCandidate[] = [];

  // ── credit_expiring + renewal_verdict per card profile ──
  for (const profile of profiles) {
    const cardDef = getCardDefinition(profile.cardType);
    if (!cardDef) continue;

    const usage = await db.query.benefitUsage.findMany({
      where: and(
        eq(schema.benefitUsage.userId, userId),
        eq(schema.benefitUsage.cardProfileId, profile.id)
      ),
      columns: {
        benefitId: true,
        periodKey: true,
        amountUsed: true,
        amountRemaining: true,
        cycleEnd: true,
      },
    });

    const prefRows = await db.query.benefitPreferences.findMany({
      where: and(
        eq(schema.benefitPreferences.userId, userId),
        eq(schema.benefitPreferences.cardProfileId, profile.id)
      ),
    });
    const prefs = new Map(prefRows.map((p) => [p.benefitId, p]));

    candidates.push(
      ...generateCreditExpiryAlerts(
        profile.id,
        buildCreditGroups(cardDef, usage, now, prefs),
        now
      )
    );

    // Simulations exist only for the active profile (readComparison).
    const renewal = profile.isActive ? await getRenewalStatus(userId, profile.id) : null;
    if (renewal && renewal.daysUntil <= 30) {
      const comparison = await readComparison(userId, false);
      const verdict = comparison
        ? decideVerdict(comparison.cards, profile.cardType, "realistic", "proven", comparison.monthCount)
        : null;
      if (verdict) {
        const alert = generateRenewalVerdictAlert(
          profile.id,
          profile.cardLabel ?? cardDef.name,
          renewal,
          {
            state: verdict.state,
            compareToName: verdict.compareTo.cardName,
            gap: verdict.gap,
            points: verdict.yours.points,
            benefits: verdict.yours.benefits,
          }
        );
        if (alert) candidates.push(alert);
      }
    }
  }

  // ── connection_broken ──
  candidates.push(...generateConnectionAlerts(connections, now));

  // ── upsert candidates ──
  const existing = await db.query.alerts.findMany({
    where: eq(schema.alerts.userId, userId),
  });
  const existingByKey = new Map(existing.map((a) => [a.dedupKey, a]));

  for (const c of candidates) {
    const prev = existingByKey.get(c.dedupKey);

    if (!prev) {
      await db.insert(schema.alerts).values({
        userId,
        cardProfileId: c.cardProfileId,
        type: c.type,
        dedupKey: c.dedupKey,
        severity: c.severity,
        title: c.title,
        body: c.body,
        payload: c.payload,
        effectiveAt: c.effectiveAt,
        expiresAt: c.expiresAt,
        state: "active",
      });
      continue;
    }

    // A dismissal is a user decision — never resurrect over it.
    if (prev.state === "dismissed") continue;

    const prevStage = (prev.payload as Record<string, unknown>)?.stage;
    const nextStage = c.payload.stage;
    const escalating = prevStage !== nextStage;
    const reactivating = prev.state !== "active";

    await db
      .update(schema.alerts)
      .set({
        title: c.title,
        body: c.body,
        payload: c.payload,
        severity: c.severity,
        expiresAt: c.expiresAt,
        state: "active",
        // Re-badge on escalation or reactivation, otherwise keep read state
        readAt: escalating || reactivating ? null : prev.readAt,
        // Same rule for the email digest: a new stage is worth a new email
        emailedAt: escalating || reactivating ? null : prev.emailedAt,
        resolvedAt: null,
        updatedAt: now,
      })
      .where(eq(schema.alerts.id, prev.id));
  }

  // ── auto-resolve/expire active alerts whose condition cleared ──
  const candidateKeys = new Set(candidates.map((c) => c.dedupKey));
  const toClose = existing.filter(
    (a) => a.state === "active" && !candidateKeys.has(a.dedupKey)
  );

  const expireIds = toClose
    .filter((a) => a.expiresAt !== null && a.expiresAt < now)
    .map((a) => a.id);
  const resolveIds = toClose
    .filter((a) => a.expiresAt === null || a.expiresAt >= now)
    .map((a) => a.id);

  if (expireIds.length > 0) {
    await db
      .update(schema.alerts)
      .set({ state: "expired", updatedAt: now })
      .where(inArray(schema.alerts.id, expireIds));
  }
  if (resolveIds.length > 0) {
    await db
      .update(schema.alerts)
      .set({ state: "resolved", resolvedAt: now, updatedAt: now })
      .where(inArray(schema.alerts.id, resolveIds));
  }
}
