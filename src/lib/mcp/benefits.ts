/**
 * Pure benefit status for the MCP tools: what each benefit on a card is
 * worth, how much of the running period is used, and when it resets.
 * No DB access.
 */
import type { BenefitCycle, BenefitDefinition } from "@/lib/types";
import { getCurrentCycleBounds } from "@/lib/engine/cycle-utils";
import { isLiveOn, round2 } from "@/lib/rewards/types";

const DAY_MS = 24 * 60 * 60 * 1000;

const PER: Record<BenefitCycle, string> = {
  monthly: "month",
  quarterly_q1: "quarter",
  quarterly_q2: "quarter",
  quarterly_q3: "quarter",
  quarterly_q4: "quarter",
  biannual_h1: "half-year",
  biannual_h2: "half-year",
  annual_calendar: "calendar year",
  annual_anniversary: "card year",
  quadrennial: "4 years",
  subscription: "month",
};

export interface BenefitStatus {
  id: string;
  name: string;
  /** Credits the app shows as one row (the DoorDash credits). */
  group: string | null;
  category: string;
  /** A credit is spent; a membership is switched on once. */
  kind: "credit" | "membership";
  /** Dollar value per `per`. */
  value: number;
  per: string;
  state: "unused" | "partly_used" | "used" | "active" | "not_activated";
  /** Credits only: dollars in the running period. */
  used: number | null;
  remaining: number | null;
  /** Credits only: last day (YYYY-MM-DD) to use what remains. */
  deadline: string | null;
  daysLeft: number | null;
  /** `not_confirmed`: the issuer requires enrollment and zurp has no sign it happened. */
  enrollment: "not_needed" | "confirmed" | "not_confirmed";
  /** `manual`: zurp cannot see use in transactions (or the card has no bank link); the user marks it. */
  tracking: "automatic" | "manual";
  /** The user marked this benefit "not for me". */
  notForMe: boolean;
  /** The user marked the running period used by hand (so it can be undone). */
  markedByUser: boolean;
  /** `off`: the user turned the expiry reminder off for this benefit. */
  reminder: "on" | "off";
  /** Last day (YYYY-MM-DD) the issuer offers the benefit, when known. */
  benefitEnds: string | null;
  description: string;
}

export interface BenefitInputs {
  usage: { benefitId: string; periodKey: string; amountUsed: number; amountRemaining: number; manualOverride?: boolean }[];
  hiddenIds: Set<string>;
  /** Benefits whose expiry reminder the user turned off. */
  reminderOffIds: Set<string>;
  /** Credits the user turned on or has used; memberships the user activated. */
  enrolledIds: Set<string>;
  /** The card has a bank link, so transactions can show use. */
  linked: boolean;
}

/**
 * One row per benefit whose period is running on `now`. Cards model each
 * quarter or half-year as its own benefit, so only the current one shows.
 * Discontinued benefits are left out.
 */
export function buildBenefitStatuses(
  benefits: BenefitDefinition[],
  inputs: BenefitInputs,
  anniversaryDate: Date | null,
  now: Date
): BenefitStatus[] {
  const out: BenefitStatus[] = [];

  for (const b of benefits) {
    if (!isLiveOn(b, now)) continue;
    if (b.activeMonths && !b.activeMonths.includes(now.getUTCMonth())) continue;
    const bounds = getCurrentCycleBounds(b.cycle, now, anniversaryDate);
    if (bounds.cycleStart > now || bounds.cycleEnd < now) continue;

    const enrolled = inputs.enrolledIds.has(b.id);
    const base = {
      id: b.id,
      name: b.name,
      group: b.displayGroupName,
      category: b.category,
      value: b.creditAmount,
      per: PER[b.cycle],
      enrollment: !b.requiresActivation ? "not_needed" : enrolled ? "confirmed" : "not_confirmed",
      tracking: inputs.linked && b.autoMatchable ? "automatic" : "manual",
      notForMe: inputs.hiddenIds.has(b.id),
      reminder: inputs.reminderOffIds.has(b.id) ? "off" : "on",
      benefitEnds: b.sunsetDate,
      description: b.description,
    } as const;

    if (b.type === "subscription") {
      out.push({
        ...base,
        kind: "membership",
        markedByUser: false,
        state: enrolled ? "active" : "not_activated",
        used: null,
        remaining: null,
        deadline: null,
        daysLeft: null,
      });
      continue;
    }

    const row = inputs.usage.find((u) => u.benefitId === b.id && u.periodKey === bounds.periodKey);
    const used = round2(row?.amountUsed ?? 0);
    const remaining = round2(row?.amountRemaining ?? b.creditAmount);
    // A benefit that ends mid-period must be used by its last day.
    const sunset = b.sunsetDate ? Date.parse(`${b.sunsetDate}T23:59:59.999Z`) : Infinity;
    const end = Math.min(bounds.cycleEnd.getTime(), sunset);

    out.push({
      ...base,
      kind: "credit",
      markedByUser: row?.manualOverride === true && used > 0,
      state: remaining <= 0.005 ? "used" : used > 0 ? "partly_used" : "unused",
      used,
      remaining,
      deadline: new Date(end).toISOString().slice(0, 10),
      daysLeft: Math.ceil((end - now.getTime()) / DAY_MS),
    });
  }

  return out;
}

/**
 * Credits with money left that the user has not ruled out, soonest
 * deadline first; optionally only those due within `withinDays`.
 */
export function unusedCredits(rows: BenefitStatus[], withinDays?: number): BenefitStatus[] {
  return rows
    .filter(
      (r) =>
        r.kind === "credit" &&
        !r.notForMe &&
        (r.remaining ?? 0) > 0.005 &&
        (withinDays === undefined || (r.daysLeft ?? Infinity) <= withinDays)
    )
    .sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0));
}
