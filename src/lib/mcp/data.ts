import "server-only";
import { db } from "@/db";
import { and, desc, eq, gte, isNull, lt, notInArray, or } from "drizzle-orm";
import * as schema from "@/db/schema";
import { getCardDefinition } from "@/lib/cards";
import { getCardYear } from "@/lib/rewards/card-year";
import { round2 } from "@/lib/rewards/types";
import { classifyTransaction } from "@/lib/spending/categories";
import { buildBenefitStatuses, type BenefitStatus } from "./benefits";
import { NOT_SPENDING, type SpendingTransaction } from "./spending";

export interface CardBenefits {
  /** Card profile id. */
  id: string;
  cardType: string;
  name: string;
  issuer: string;
  annualFee: number;
  lastFour: string | null;
  cardYear: { start: string; end: string; estimated: boolean };
  /**
   * How fresh the used amounts are. `not_linked`: the card was added by
   * hand, so there are no transactions and use is only what the user marked.
   */
  transactions: { connection: string; lastSynced: string | null };
  /** Date the card's benefit terms were last checked against the issuer. */
  termsVerified: string | null;
  /** Dollars of credit used in periods that began this calendar year. */
  usedThisYear: number;
  benefits: BenefitStatus[];
}

const day = (d: Date) => d.toISOString().slice(0, 10);

/** Every active card the user holds, with the status of each benefit. */
export async function loadCards(userId: string, now: Date = new Date()): Promise<CardBenefits[]> {
  const [profiles, usage, prefs, overrides] = await Promise.all([
    db.query.cardProfiles.findMany({
      where: and(eq(schema.cardProfiles.userId, userId), eq(schema.cardProfiles.isActive, true)),
      with: { plaidConnection: true },
      orderBy: (cp, { asc }) => [asc(cp.createdAt)],
    }),
    db.query.benefitUsage.findMany({ where: eq(schema.benefitUsage.userId, userId) }),
    db.query.benefitPreferences.findMany({ where: eq(schema.benefitPreferences.userId, userId) }),
    db.query.benefitOverrides.findMany({ where: eq(schema.benefitOverrides.userId, userId) }),
  ]);

  return profiles.flatMap((p) => {
    const cardDef = getCardDefinition(p.cardType);
    if (!cardDef) return [];

    const cardUsage = usage.filter((u) => u.cardProfileId === p.id);
    const cardPrefs = prefs.filter((x) => x.cardProfileId === p.id);
    const cardYear = getCardYear(p.anniversaryDate, now);
    const creditIds = new Set(cardDef.benefits.filter((x) => x.type === "credit").map((x) => x.id));

    return [
      {
        id: p.id,
        cardType: p.cardType,
        name: p.cardLabel ?? cardDef.name,
        issuer: cardDef.issuer,
        annualFee: cardDef.annualFee,
        lastFour: p.plaidConnection?.accountMask ?? null,
        cardYear: { start: day(cardYear.start), end: day(cardYear.end), estimated: cardYear.estimated },
        transactions: {
          connection: p.plaidConnection?.status ?? "not_linked",
          lastSynced: p.plaidConnection?.lastSyncedAt?.toISOString() ?? null,
        },
        termsVerified: cardDef.lastVerifiedAt ?? null,
        usedThisYear: round2(
          cardUsage
            .filter((u) => creditIds.has(u.benefitId) && u.cycleStart.getUTCFullYear() === now.getUTCFullYear())
            .reduce((sum, u) => sum + u.amountUsed, 0)
        ),
        benefits: buildBenefitStatuses(
          cardDef.benefits,
          {
            usage: cardUsage,
            linked: p.plaidConnection !== null,
            hiddenIds: new Set(cardPrefs.filter((x) => x.hidden).map((x) => x.benefitId)),
            reminderOffIds: new Set(cardPrefs.filter((x) => x.reminderMode === "off").map((x) => x.benefitId)),
            // On if the user said so, or if it has ever paid out (the Rewards page rule).
            enrolledIds: new Set([
              ...cardPrefs.filter((x) => x.activatedAt).map((x) => x.benefitId),
              ...cardUsage.filter((u) => u.amountUsed > 0).map((u) => u.benefitId),
              ...overrides
                .filter((o) => o.cardProfileId === p.id && o.periodKey.startsWith("ACTIVATED:"))
                .map((o) => o.benefitId),
            ]),
          },
          p.anniversaryDate,
          now
        ),
      },
    ];
  });
}

/**
 * Posted spending transactions from `start` up to (not including) `end`,
 * newest first. Leaves out pending rows, annual fees, and money movement
 * (payments, transfers, income). Returns null when `cardId` is not one of
 * the user's active cards. A card added by hand has none.
 */
export async function loadTransactions(
  userId: string,
  range: { start: Date; end: Date },
  cardId?: string
): Promise<SpendingTransaction[] | null> {
  const profiles = await db.query.cardProfiles.findMany({
    where: and(eq(schema.cardProfiles.userId, userId), eq(schema.cardProfiles.isActive, true)),
  });
  const card = cardId ? profiles.find((p) => p.id === cardId) : undefined;
  if (cardId && !card) return null;
  if (card && !card.plaidConnectionId) return [];

  const cardName = new Map<string, string>();
  const benefitName = new Map<string, string>();
  for (const p of profiles) {
    const cardDef = getCardDefinition(p.cardType);
    if (p.plaidConnectionId) cardName.set(p.plaidConnectionId, p.cardLabel ?? cardDef?.name ?? p.cardType);
    for (const b of cardDef?.benefits ?? []) benefitName.set(b.id, b.name);
  }

  const t = schema.transactions;
  const rows = await db.query.transactions.findMany({
    where: and(
      eq(t.userId, userId),
      gte(t.date, range.start),
      lt(t.date, range.end),
      eq(t.pending, false),
      eq(t.isAnnualFee, false),
      or(isNull(t.plaidCategoryPrimary), notInArray(t.plaidCategoryPrimary, NOT_SPENDING)),
      card?.plaidConnectionId ? eq(t.plaidConnectionId, card.plaidConnectionId) : undefined
    ),
    orderBy: desc(t.date),
    with: { matches: { with: { benefitUsage: { columns: { benefitId: true } } } } },
  });

  return rows.map((tx) => ({
    date: day(tx.date),
    merchant: tx.merchantName,
    amount: tx.amount,
    category: classifyTransaction(tx.plaidCategoryPrimary, tx.plaidCategoryDetailed),
    card: cardName.get(tx.plaidConnectionId) ?? null,
    credits: tx.matches.map((m) => ({
      benefitId: m.benefitUsage.benefitId,
      name: benefitName.get(m.benefitUsage.benefitId) ?? m.benefitUsage.benefitId,
      applied: m.creditApplied,
    })),
  }));
}
