import { describe, it, expect } from "vitest";
import { buildAlertDigest, type DigestAlert } from "../digest";
import { buildCreditGroups } from "../credit-groups";
import { generateCreditExpiryAlerts } from "../generators";
import type { BenefitDefinition, CardDefinition } from "@/lib/types";

const NOW = new Date(Date.UTC(2026, 11, 3)); // Dec 3, 2026
const DEC_31 = new Date(Date.UTC(2026, 11, 31, 23, 59, 59));
const CARDS = new Map([
  ["csr", "Chase Sapphire Reserve"],
  ["plat", "Amex Platinum"],
]);

function alert(overrides: Partial<DigestAlert> = {}): DigestAlert {
  return {
    id: "a1",
    type: "credit_expiring",
    cardProfileId: "csr",
    title: "The Edit Hotel Credit — $250 unused",
    body: "Resets Dec 31 (29d). Spend it or it's forfeit.",
    payload: { remaining: 250 },
    expiresAt: DEC_31,
    emailedAt: null,
    ...overrides,
  };
}

describe("buildAlertDigest", () => {
  it("returns null when there are no alerts", () => {
    expect(buildAlertDigest([], CARDS, NOW)).toBeNull();
  });

  it("returns null when every alert was already emailed", () => {
    expect(buildAlertDigest([alert({ emailedAt: NOW })], CARDS, NOW)).toBeNull();
  });

  it("covers already-emailed credits alongside a new one", () => {
    const digest = buildAlertDigest(
      [
        alert({ id: "old", emailedAt: NOW }),
        alert({ id: "new", cardProfileId: "plat", title: "Resy Credit — $100 unused", payload: { remaining: 100 } }),
      ],
      CARDS,
      NOW
    )!;
    expect(digest.alertIds.sort()).toEqual(["new", "old"]);
    expect(digest).toMatchObject({
      subject: "$350 in card credits end Dec 31",
      headline: "2 credits end in 29 days",
      summary: "You have $350 unused across 2 cards.",
      count: 2,
      total: 350,
      more: null,
    });
  });

  it("lists the largest credits first, with name, card and deadline", () => {
    const digest = buildAlertDigest(
      [
        alert({ id: "small", title: "Lyft Credit — $10 unused", payload: { remaining: 10 } }),
        alert({ id: "big" }),
      ],
      CARDS,
      NOW
    )!;
    expect(digest.credits).toEqual([
      { name: "The Edit Hotel Credit", cardName: "Chase Sapphire Reserve", amount: 250, endsOn: "Dec 31", daysLeft: 29, url: null },
      { name: "Lyft Credit", cardName: "Chase Sapphire Reserve", amount: 10, endsOn: "Dec 31", daysLeft: 29, url: null },
    ]);
    expect(digest.summary).toBe("You have $260 unused across one card.");
  });

  it("names five credits and counts the rest", () => {
    const amounts = [300, 250, 200, 150, 100, 75, 35];
    const digest = buildAlertDigest(
      amounts.map((remaining, i) => alert({ id: `a${i}`, title: `Credit ${i} — $${remaining} unused`, payload: { remaining } })),
      CARDS,
      NOW
    )!;
    expect(digest.credits.map((c) => c.amount)).toEqual([300, 250, 200, 150, 100]);
    expect(digest.more).toEqual({ count: 2, amount: 110 });
    expect(digest.summary).toBe("You have $1,110 unused across one card. The five largest:");
    expect(digest.headline).toBe("7 credits end in 29 days");
    expect(digest.alertIds).toHaveLength(7);
  });

  it("says how many end first when deadlines differ", () => {
    const digest = buildAlertDigest(
      [
        alert({ id: "later" }),
        alert({ id: "sooner", title: "Lyft Credit — $10 unused", payload: { remaining: 10 }, expiresAt: new Date(Date.UTC(2026, 11, 4)) }),
      ],
      CARDS,
      NOW
    )!;
    expect(digest.subject).toBe("$260 in card credits to use, first ends Dec 4");
    expect(digest.headline).toBe("1 of 2 credits ends tomorrow");
  });

  it("links each credit to its benefit page", () => {
    const digest = buildAlertDigest(
      [alert({ payload: { remaining: 250, benefitKey: "csr_edit_h1" } })],
      CARDS,
      NOW,
      (cardProfileId, key) => `https://zurp.test/${cardProfileId}/${key}`
    )!;
    expect(digest.credits[0].url).toBe("https://zurp.test/csr/csr_edit_h1");
    expect(digest.subject).toBe("A $250 card credit ends Dec 31");
  });

  it("leaves renewal verdicts out of the email", () => {
    expect(
      buildAlertDigest([alert({ type: "renewal_verdict" })], CARDS, NOW)
    ).toBeNull();
  });

  it("emails a broken connection on its own, using its title as the subject", () => {
    const digest = buildAlertDigest(
      [alert({ id: "c1", type: "connection_broken", cardProfileId: null, title: "Chase connection needs re-authentication", body: "Sign in again.", expiresAt: null, payload: {} })],
      CARDS,
      NOW
    )!;
    expect(digest.subject).toBe("Chase connection needs re-authentication");
    expect(digest.credits).toEqual([]);
    expect(digest.count).toBe(0);
    expect(digest.connections).toEqual([{ title: "Chase connection needs re-authentication", body: "Sign in again." }]);
    expect(digest.alertIds).toEqual(["c1"]);
  });
});

function benefit(overrides: Partial<BenefitDefinition>): BenefitDefinition {
  return {
    id: "b",
    cardId: "card",
    name: "Credit",
    icon: "Plane",
    category: "travel",
    type: "credit",
    creditAmount: 50,
    cycle: "biannual_h2",
    carriesOver: false,
    maxCarryoverPeriods: null,
    maxAccrued: null,
    merchantPatterns: [],
    plaidCategories: [],
    autoMatchable: true,
    requiresActivation: false,
    priority: 10,
    description: "",
    notes: null,
    sunsetDate: null,
    sourceUrl: null,
    displayGroup: null,
    displayGroupName: null,
    displayGroupIcon: null,
    details: null,
    ...overrides,
  };
}

function card(benefits: BenefitDefinition[]): CardDefinition {
  return {
    id: "card",
    name: "Card",
    issuer: "amex",
    network: "amex",
    annualFee: 895,
    feeDescriptor: "ANNUAL FEE",
    imageUrl: null,
    isActive: true,
    benefits,
  };
}

const H2_ROW = { periodKey: "2026-H2", amountUsed: 0, amountRemaining: 50, cycleEnd: DEC_31 };

describe("buildCreditGroups", () => {
  it("skips a discontinued credit even though it has a current-period row", () => {
    const def = card([
      benefit({ id: "saks_h2", name: "Saks Credit (H2)", sunsetDate: "2026-06-30" }),
      benefit({ id: "hotel_h2", name: "Hotel Credit (H2)" }),
    ]);
    const groups = buildCreditGroups(
      def,
      [
        { benefitId: "saks_h2", ...H2_ROW },
        { benefitId: "hotel_h2", ...H2_ROW },
      ],
      NOW
    );
    expect(groups.map((g) => g.key)).toEqual(["hotel_h2"]);
  });

  it("keeps a credit through its last day", () => {
    const def = card([benefit({ id: "select_hotels", cycle: "annual_calendar", sunsetDate: "2026-12-31" })]);
    const groups = buildCreditGroups(
      def,
      [{ benefitId: "select_hotels", periodKey: "2026", amountUsed: 0, amountRemaining: 250, cycleEnd: DEC_31 }],
      NOW
    );
    expect(groups).toHaveLength(1);
    expect(generateCreditExpiryAlerts("p1", groups, NOW)).toHaveLength(1);
  });

  it("sums a display group's members into one current-period state", () => {
    const def = card([
      benefit({ id: "dd1", cycle: "monthly", creditAmount: 5, displayGroup: "dd", displayGroupName: "DoorDash Credits" }),
      benefit({ id: "dd2", cycle: "monthly", creditAmount: 10, displayGroup: "dd", displayGroupName: "DoorDash Credits" }),
    ]);
    const decRow = { periodKey: "2026-12", amountUsed: 0, cycleEnd: DEC_31 };
    const groups = buildCreditGroups(
      def,
      [
        { benefitId: "dd1", ...decRow, amountRemaining: 5 },
        { benefitId: "dd2", ...decRow, amountRemaining: 10 },
      ],
      NOW
    );
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ key: "dd", name: "DoorDash Credits", remaining: 15, periodKey: "2026-12" });
  });
});
