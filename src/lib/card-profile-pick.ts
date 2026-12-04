/**
 * Which of a user's cards a benefit belongs to. Pure.
 *
 * Benefit ids are unique to a card type, so the first profile whose card
 * defines the benefit is the one.
 */
export function pickProfileForBenefit<P extends { cardType: string }>(
  profiles: P[],
  benefitId: string,
  benefitsOf: (cardType: string) => { id: string }[]
): P | null {
  return profiles.find((p) => benefitsOf(p.cardType).some((b) => b.id === benefitId)) ?? null;
}
