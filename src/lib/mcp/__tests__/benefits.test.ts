import { describe, it, expect } from "vitest";
import type { BenefitDefinition } from "@/lib/types";
import { buildBenefitStatuses, unusedCredits, type BenefitInputs } from "../benefits";

const benefit = (o: Partial<BenefitDefinition> & { id: string }): BenefitDefinition => ({
  cardId: "test_card",
  name: o.id,
  icon: "Star",
  category: "travel",
  type: "credit",
  creditAmount: 100,
  cycle: "monthly",
  carriesOver: false,
  maxCarryoverPeriods: null,
  maxAccrued: null,
  merchantPatterns: [],
  plaidCategories: [],
  autoMatchable: true,
  requiresActivation: false,
  priority: 1,
  description: "",
  notes: null,
  sunsetDate: null,
  sourceUrl: null,
  displayGroup: null,
  displayGroupName: null,
  displayGroupIcon: null,
  details: null,
  ...o,
});

const inputs = (o: Partial<BenefitInputs> = {}): BenefitInputs => ({
  usage: [],
  hiddenIds: new Set(),
  enrolledIds: new Set(),
  reminderOffIds: new Set(),
  linked: true,
  ...o,
});

const NOW = new Date("2026-12-04T15:00:00Z");
const build = (benefits: BenefitDefinition[], i: Partial<BenefitInputs> = {}) =>
  buildBenefitStatuses(benefits, inputs(i), null, NOW);

describe("buildBenefitStatuses", () => {
  it("treats a credit with no usage row as fully unused, due at period end", () => {
    const [row] = build([benefit({ id: "uber", creditAmount: 15 })]);
    expect(row).toMatchObject({
      kind: "credit",
      state: "unused",
      used: 0,
      remaining: 15,
      value: 15,
      per: "month",
      deadline: "2026-12-31",
      daysLeft: 28,
    });
  });

  it("reads used and remaining from the running period's row only", () => {
    const usage = [
      { benefitId: "uber", periodKey: "2026-11", amountUsed: 15, amountRemaining: 0 },
      { benefitId: "uber", periodKey: "2026-12", amountUsed: 6.5, amountRemaining: 8.5 },
    ];
    const [row] = build([benefit({ id: "uber", creditAmount: 15 })], { usage });
    expect(row).toMatchObject({ state: "partly_used", used: 6.5, remaining: 8.5 });

    const [done] = build([benefit({ id: "uber", creditAmount: 15 })], {
      usage: [{ benefitId: "uber", periodKey: "2026-12", amountUsed: 15, amountRemaining: 0 }],
    });
    expect(done.state).toBe("used");
  });

  it("shows only the quarter or half that is running", () => {
    const rows = build([
      benefit({ id: "resy_q3", cycle: "quarterly_q3" }),
      benefit({ id: "resy_q4", cycle: "quarterly_q4" }),
      benefit({ id: "hotel_h1", cycle: "biannual_h1" }),
      benefit({ id: "hotel_h2", cycle: "biannual_h2" }),
    ]);
    expect(rows.map((r) => r.id)).toEqual(["resy_q4", "hotel_h2"]);
    expect(rows[1]).toMatchObject({ per: "half-year", deadline: "2026-12-31" });
  });

  it("leaves out discontinued benefits and out-of-season ones", () => {
    const rows = build([
      benefit({ id: "saks", cycle: "biannual_h2", sunsetDate: "2026-06-30" }),
      benefit({ id: "summer", activeMonths: [5, 6, 7] }),
    ]);
    expect(rows).toEqual([]);
  });

  it("uses the benefit's last day as the deadline when it ends mid-period", () => {
    const [row] = build([benefit({ id: "ending", cycle: "annual_calendar", sunsetDate: "2026-12-15" })]);
    expect(row).toMatchObject({ deadline: "2026-12-15", daysLeft: 12, benefitEnds: "2026-12-15" });
  });

  it("reports memberships as active or not, with no dollar balance", () => {
    const dashpass = benefit({
      id: "dashpass",
      type: "subscription",
      cycle: "subscription",
      creditAmount: 9.99,
      requiresActivation: true,
    });
    expect(build([dashpass])[0]).toMatchObject({
      kind: "membership",
      state: "not_activated",
      enrollment: "not_confirmed",
      remaining: null,
      deadline: null,
    });
    expect(build([dashpass], { enrolledIds: new Set(["dashpass"]) })[0]).toMatchObject({
      state: "active",
      enrollment: "confirmed",
    });
  });

  it("flags enrollment, manual tracking and not-for-me", () => {
    const [row] = build(
      [benefit({ id: "clear", requiresActivation: true, autoMatchable: false })],
      { hiddenIds: new Set(["clear"]) }
    );
    expect(row).toMatchObject({ enrollment: "not_confirmed", tracking: "manual", notForMe: true });
  });

  it("reports reminders turned off and periods the user marked used", () => {
    const [row] = build([benefit({ id: "lyft", creditAmount: 10 })], {
      reminderOffIds: new Set(["lyft"]),
      usage: [{ benefitId: "lyft", periodKey: "2026-12", amountUsed: 10, amountRemaining: 0, manualOverride: true }],
    });
    expect(row).toMatchObject({ reminder: "off", markedByUser: true, state: "used" });
    expect(build([benefit({ id: "lyft" })])[0]).toMatchObject({ reminder: "on", markedByUser: false });
  });

  it("treats every benefit on an unlinked card as tracked by hand", () => {
    const [linked] = build([benefit({ id: "uber" })]);
    const [unlinked] = build([benefit({ id: "uber" })], { linked: false });
    expect(linked.tracking).toBe("automatic");
    expect(unlinked.tracking).toBe("manual");
  });
});

describe("unusedCredits", () => {
  const rows = build(
    [
      benefit({ id: "annual", cycle: "annual_calendar", creditAmount: 300 }),
      benefit({ id: "monthly", creditAmount: 15, sunsetDate: "2026-12-10" }),
      benefit({ id: "spent", creditAmount: 10 }),
      benefit({ id: "hidden", creditAmount: 25 }),
      benefit({ id: "membership", type: "subscription", cycle: "subscription" }),
    ],
    {
      usage: [{ benefitId: "spent", periodKey: "2026-12", amountUsed: 10, amountRemaining: 0 }],
      hiddenIds: new Set(["hidden"]),
    }
  );

  it("keeps credits with money left, soonest deadline first", () => {
    expect(unusedCredits(rows).map((r) => r.id)).toEqual(["monthly", "annual"]);
  });

  it("narrows to a deadline window", () => {
    expect(unusedCredits(rows, 7).map((r) => r.id)).toEqual(["monthly"]);
    expect(unusedCredits(rows, 3)).toEqual([]);
  });
});
