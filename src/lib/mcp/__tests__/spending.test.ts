import { describe, it, expect } from "vitest";
import { filterTransactions, summarizeSpending, type SpendingTransaction } from "../spending";

const tx = (o: Partial<SpendingTransaction>): SpendingTransaction => ({
  date: "2026-11-10",
  merchant: "Somewhere",
  amount: 10,
  category: "other",
  card: "Sapphire Reserve",
  credits: [],
  ...o,
});

const TXS = [
  tx({ date: "2026-11-03", merchant: "Uber Eats", amount: 30, category: "dining" }),
  tx({ date: "2026-11-20", merchant: "DoorDash", amount: 42.5, category: "dining", credits: [{ benefitId: "csr_doordash_restaurant", name: "DoorDash $15 Promo", applied: 15 }] }),
  tx({ date: "2026-12-01", merchant: "DoorDash", amount: 20.25, category: "dining" }),
  tx({ date: "2026-12-02", merchant: "Delta", amount: 400, category: "travel" }),
  tx({ date: "2026-12-03", merchant: "Delta", amount: -120, category: "travel" }),
  tx({ date: "2026-12-03", merchant: null, amount: 5, category: "other" }),
];

describe("filterTransactions", () => {
  it("matches merchant by case-insensitive substring", () => {
    expect(filterTransactions(TXS, { merchant: "UBER" }).map((t) => t.merchant)).toEqual(["Uber Eats"]);
    expect(filterTransactions(TXS, { merchant: "dash" })).toHaveLength(2);
  });

  it("filters by category and by credit use, together", () => {
    expect(filterTransactions(TXS, { category: "travel" })).toHaveLength(2);
    expect(filterTransactions(TXS, { creditOnly: true }).map((t) => t.date)).toEqual(["2026-11-20"]);
    expect(filterTransactions(TXS, { category: "travel", creditOnly: true })).toEqual([]);
  });

  it("returns everything with no filter", () => {
    expect(filterTransactions(TXS, {})).toHaveLength(TXS.length);
  });
});

describe("summarizeSpending", () => {
  const s = summarizeSpending(TXS);

  it("totals purchases and keeps refunds separate", () => {
    expect(s.spent).toBe(497.75);
    expect(s.purchases).toBe(5);
    expect(s.refundsAndCredits).toBe(120);
  });

  it("ranks categories and their merchants by spend", () => {
    expect(s.byCategory.map((c) => [c.category, c.spent, c.purchases])).toEqual([
      ["travel", 400, 1],
      ["dining", 92.75, 3],
      ["other", 5, 1],
    ]);
    expect(s.byCategory[1].topMerchants).toEqual([
      { merchant: "DoorDash", spent: 62.75, purchases: 2 },
      { merchant: "Uber Eats", spent: 30, purchases: 1 },
    ]);
    expect(s.byCategory[2].topMerchants[0].merchant).toBe("Unknown merchant");
  });

  it("totals by month, oldest first", () => {
    expect(s.byMonth).toEqual([
      { month: "2026-11", spent: 72.5 },
      { month: "2026-12", spent: 425.25 },
    ]);
  });

  it("handles no transactions", () => {
    expect(summarizeSpending([])).toEqual({ spent: 0, purchases: 0, refundsAndCredits: 0, byCategory: [], byMonth: [] });
  });
});
