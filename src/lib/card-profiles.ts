import "server-only";
import { db } from "@/db";
import { and, eq, isNull } from "drizzle-orm";
import * as schema from "@/db/schema";
import { getCardDefinition } from "@/lib/cards";
import { pickProfileForBenefit } from "./card-profile-pick";

/**
 * The user's active card that carries `benefitId`. A user can hold several
 * cards, so "the active profile" is not enough to place a benefit.
 */
export async function findCardProfileForBenefit(userId: string, benefitId: string) {
  const profiles = await db.query.cardProfiles.findMany({
    where: and(eq(schema.cardProfiles.userId, userId), eq(schema.cardProfiles.isActive, true)),
    orderBy: (cp, { asc }) => [asc(cp.createdAt)],
  });
  return pickProfileForBenefit(profiles, benefitId, (cardType) => getCardDefinition(cardType)?.benefits ?? []);
}

/**
 * Give a new bank link its card. If the user already tracks this card by
 * hand, the link is attached to that profile so its history is kept;
 * otherwise a new profile is created.
 */
export async function attachOrCreateCardProfile(userId: string, connectionId: string, cardType: string) {
  const manual = await db.query.cardProfiles.findFirst({
    where: and(
      eq(schema.cardProfiles.userId, userId),
      eq(schema.cardProfiles.cardType, cardType),
      eq(schema.cardProfiles.isActive, true),
      isNull(schema.cardProfiles.plaidConnectionId)
    ),
  });
  if (manual) {
    const [updated] = await db
      .update(schema.cardProfiles)
      .set({ plaidConnectionId: connectionId })
      .where(eq(schema.cardProfiles.id, manual.id))
      .returning();
    return updated;
  }
  const [created] = await db
    .insert(schema.cardProfiles)
    .values({ userId, plaidConnectionId: connectionId, cardType, isActive: true, anniversarySource: "pending" })
    .returning();
  return created;
}
