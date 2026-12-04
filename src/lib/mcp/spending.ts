/**
 * Pure spending views for the MCP tools: filtering a transaction list and
 * totalling it by category, merchant and month. No DB access.
 */
import { CATEGORY_LABELS } from "@/lib/spending/categories";
import type { SpendingCategory } from "@/lib/spending/types";
import { round2 } from "@/lib/rewards/types";

/**
 * Plaid categories that are money moving, not spending. Rows in these
 * never reach the tools.
 */
export const NOT_SPENDING = [
  "INCOME",
  "TRANSFER_IN",
  "TRANSFER_OUT",
  "LOAN_PAYMENTS",
  "LOAN_DISBURSEMENTS",
  "BANK_FEES",
];

export interface SpendingTransaction {
  /** YYYY-MM-DD */
  date: string;
  merchant: string | null;
  /** Positive for a purchase; negative for a refund or statement credit. */
  amount: number;
  category: SpendingCategory;
  /** The card whose bank login this came from; null if that card was removed. */
  card: string | null;
  /** Card credits this purchase was counted toward. */
  credits: { benefitId: string; name: string; applied: number }[];
}

export interface TransactionFilter {
  /** Case-insensitive substring of the merchant name. */
  merchant?: string;
  category?: SpendingCategory;
  /** Only purchases that counted toward a card credit. */
  creditOnly?: boolean;
}

export function filterTransactions(
  txs: SpendingTransaction[],
  { merchant, category, creditOnly }: TransactionFilter
): SpendingTransaction[] {
  const needle = merchant?.toLowerCase();
  return txs.filter(
    (t) =>
      (!needle || (t.merchant ?? "").toLowerCase().includes(needle)) &&
      (!category || t.category === category) &&
      (!creditOnly || t.credits.length > 0)
  );
}

export interface SpendingSummary {
  /** Purchases only. */
  spent: number;
  purchases: number;
  /** Refunds and statement credits, as a positive total. Not netted out of `spent`. */
  refundsAndCredits: number;
  byCategory: {
    category: SpendingCategory;
    label: string;
    spent: number;
    purchases: number;
    topMerchants: { merchant: string; spent: number; purchases: number }[];
  }[];
  /** Oldest month first. */
  byMonth: { month: string; spent: number }[];
}

const TOP_MERCHANTS = 5;

export function summarizeSpending(txs: SpendingTransaction[]): SpendingSummary {
  const purchases = txs.filter((t) => t.amount > 0);
  const months = new Map<string, number>();
  const categories = new Map<SpendingCategory, Map<string, { spent: number; purchases: number }>>();

  for (const t of purchases) {
    const month = t.date.slice(0, 7);
    months.set(month, (months.get(month) ?? 0) + t.amount);

    const merchants = categories.get(t.category) ?? new Map();
    const name = t.merchant ?? "Unknown merchant";
    const m = merchants.get(name) ?? { spent: 0, purchases: 0 };
    m.spent += t.amount;
    m.purchases += 1;
    merchants.set(name, m);
    categories.set(t.category, merchants);
  }

  const byCategory = Array.from(categories, ([category, merchants]) => {
    const rows = Array.from(merchants, ([merchant, m]) => ({ merchant, ...m }));
    return {
      category,
      label: CATEGORY_LABELS[category],
      spent: round2(rows.reduce((s, r) => s + r.spent, 0)),
      purchases: rows.reduce((s, r) => s + r.purchases, 0),
      topMerchants: rows
        .sort((a, b) => b.spent - a.spent)
        .slice(0, TOP_MERCHANTS)
        .map((r) => ({ ...r, spent: round2(r.spent) })),
    };
  }).sort((a, b) => b.spent - a.spent);

  return {
    spent: round2(purchases.reduce((s, t) => s + t.amount, 0)),
    purchases: purchases.length,
    refundsAndCredits: round2(txs.filter((t) => t.amount < 0).reduce((s, t) => s - t.amount, 0)),
    byCategory,
    byMonth: Array.from(months, ([month, spent]) => ({ month, spent: round2(spent) })).sort((a, b) =>
      a.month.localeCompare(b.month)
    ),
  };
}
