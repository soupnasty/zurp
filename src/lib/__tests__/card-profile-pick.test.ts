import { describe, it, expect } from "vitest";
import { pickProfileForBenefit } from "../card-profile-pick";

const BENEFITS: Record<string, { id: string }[]> = {
  reserve: [{ id: "csr_travel" }, { id: "csr_lyft" }],
  platinum: [{ id: "plat_resy" }, { id: "plat_uber" }],
};
const benefitsOf = (cardType: string) => BENEFITS[cardType] ?? [];

const RESERVE = { id: "p1", cardType: "reserve" };
const PLATINUM = { id: "p2", cardType: "platinum" };

describe("pickProfileForBenefit", () => {
  it("finds the card that carries the benefit, whatever the order", () => {
    expect(pickProfileForBenefit([RESERVE, PLATINUM], "plat_resy", benefitsOf)).toBe(PLATINUM);
    expect(pickProfileForBenefit([PLATINUM, RESERVE], "csr_lyft", benefitsOf)).toBe(RESERVE);
  });

  it("returns null for a benefit on none of the user's cards", () => {
    expect(pickProfileForBenefit([RESERVE], "plat_resy", benefitsOf)).toBeNull();
    expect(pickProfileForBenefit([], "csr_travel", benefitsOf)).toBeNull();
  });

  it("ignores a card type missing from the registry", () => {
    expect(pickProfileForBenefit([{ id: "p3", cardType: "gone" }, RESERVE], "csr_travel", benefitsOf)).toBe(RESERVE);
  });
});
