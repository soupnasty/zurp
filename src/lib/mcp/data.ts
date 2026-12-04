import "server-only";
import { db } from "@/db";
import { and, eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import { getCardDefinition } from "@/lib/cards";
import { getCardYear } from "@/lib/rewards/card-year";
import { buildBenefitStatuses, type BenefitStatus } from "./benefits";

export interface CardBenefits {
  /** Card profile id. */
  id: string;
  cardType: string;
  name: string;
  issuer: string;
  annualFee: number;
  lastFour: string | null;
  cardYear: { start: string; end: string; estimated: boolean };
  /** How fresh the used amounts are: they come from synced transactions. */
  transactions: { connection: string; lastSynced: string | null };
  /** Date the card's benefit terms were last checked against the issuer. */
  termsVerified: string | null;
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

    return [
      {
        id: p.id,
        cardType: p.cardType,
        name: p.cardLabel ?? cardDef.name,
        issuer: cardDef.issuer,
        annualFee: cardDef.annualFee,
        lastFour: p.plaidConnection.accountMask,
        cardYear: { start: day(cardYear.start), end: day(cardYear.end), estimated: cardYear.estimated },
        transactions: {
          connection: p.plaidConnection.status,
          lastSynced: p.plaidConnection.lastSyncedAt?.toISOString() ?? null,
        },
        termsVerified: cardDef.lastVerifiedAt ?? null,
        benefits: buildBenefitStatuses(
          cardDef.benefits,
          {
            usage: cardUsage,
            hiddenIds: new Set(cardPrefs.filter((x) => x.hidden).map((x) => x.benefitId)),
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
