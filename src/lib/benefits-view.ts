/**
 * The benefits screen's view model: every card's benefits in one list,
 * split into what is still to use and what is used. Pure.
 */
import { unusedCredits, type BenefitStatus } from "@/lib/mcp/benefits";
import { round2 } from "@/lib/rewards/types";

/** One benefit with the name of the card it is on. */
export type CardBenefit = BenefitStatus & { card: string };

/**
 * A row on the benefits screen. Usually one benefit; a set of credits that
 * run together (the two Edit credits, the three DoorDash promos) is one
 * row with their amounts added up.
 */
export interface BenefitRow extends CardBenefit {
  /** How many credits the row stands for. */
  count: number;
}

/** Benefits on one card that share this key are shown as one row. */
export function benefitSetKey(b: { group: string | null; name: string }): string {
  return b.group ?? b.name;
}

/**
 * Merge credits that run together into one row. The row carries the id of
 * the member to open: the one with money left that ends soonest.
 */
export function groupBenefits(benefits: CardBenefit[]): BenefitRow[] {
  const sets = new Map<string, CardBenefit[]>();
  for (const b of benefits) {
    // Memberships are switched on one by one; they never merge.
    const key = b.kind === "credit" ? `${b.card}|${benefitSetKey(b)}` : `${b.card}|${b.id}`;
    sets.set(key, [...(sets.get(key) ?? []), b]);
  }

  return Array.from(sets.values(), (all) => {
    if (all.length === 1) return { ...all[0], count: 1 };

    // "Not for me" members drop out of the set; a set that is all "not for me" stays, marked so.
    const kept = all.filter((b) => !b.notForMe);
    const members = kept.length > 0 ? kept : all;
    const open = members
      .filter((b) => (b.remaining ?? 0) > 0.005)
      .sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0));
    const lead = open[0] ?? members[0];
    const used = round2(members.reduce((sum, b) => sum + (b.used ?? 0), 0));
    const remaining = round2(members.reduce((sum, b) => sum + (b.remaining ?? 0), 0));

    return {
      ...lead,
      name: benefitSetKey(lead),
      value: round2(members.reduce((sum, b) => sum + b.value, 0)),
      used,
      remaining,
      state: remaining <= 0.005 ? "used" : used > 0 ? "partly_used" : "unused",
      enrollment: members.some((b) => b.enrollment === "not_confirmed") ? "not_confirmed" : lead.enrollment,
      tracking: members.every((b) => b.tracking === "automatic") ? "automatic" : "manual",
      notForMe: kept.length === 0,
      markedByUser: members.some((b) => b.markedByUser),
      reminder: members.every((b) => b.reminder === "off") ? "off" : "on",
      count: members.length,
    };
  });
}

export interface BenefitsView {
  /** Credits with money left (soonest deadline first), then memberships not yet turned on. */
  toUse: BenefitRow[];
  /** Fully used credits and active memberships. */
  used: BenefitRow[];
  /** Everything, with "not for me" benefits last. */
  all: BenefitRow[];
  /** Dollars left across the credits in `toUse`. */
  toUseTotal: number;
  /** e.g. "9 credits end Dec 31, in 27 days. 1 later." Null when nothing is open. */
  deadlineLine: string | null;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-31" → "Dec 31" */
export function shortDate(iso: string): string {
  return `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}`;
}

/** $300, $12.95 */
export function money(n: number): string {
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function buildBenefitsView(benefits: CardBenefit[]): BenefitsView {
  const rows = groupBenefits(benefits);
  const visible = rows.filter((r) => !r.notForMe);
  // Soonest deadline first; within a deadline, the most money first.
  const openCredits = (unusedCredits(visible) as BenefitRow[]).sort(
    (a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0) || (b.remaining ?? 0) - (a.remaining ?? 0)
  );
  const toUse = [...openCredits, ...visible.filter((r) => r.state === "not_activated")];
  const used = visible.filter((r) => r.state === "used" || r.state === "active");

  let deadlineLine: string | null = null;
  const first = openCredits[0];
  if (first?.deadline) {
    const sameDay = openCredits.filter((r) => r.deadline === first.deadline).length;
    const days = first.daysLeft ?? 0;
    const when = days <= 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
    deadlineLine = `${plural(sameDay, "credit")} ${sameDay === 1 ? "ends" : "end"} ${shortDate(first.deadline)}, ${when}.`;
    if (openCredits.length > sameDay) deadlineLine += ` ${openCredits.length - sameDay} later.`;
  }

  return {
    toUse,
    used,
    all: [...toUse, ...used, ...rows.filter((r) => r.notForMe)],
    toUseTotal: round2(openCredits.reduce((sum, r) => sum + (r.remaining ?? 0), 0)),
    deadlineLine,
  };
}
