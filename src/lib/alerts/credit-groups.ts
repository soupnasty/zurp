import type { CardDefinition } from "@/lib/types";
import { isLiveOn } from "@/lib/rewards/types";
import { resolveReminder } from "./generators";
import type { BenefitPreference, CreditGroupState } from "./types";

/**
 * Collapse benefit usage rows into per-group current-period state plus
 * a recent full-use history for habit suppression. Pure — no DB access.
 */
export function buildCreditGroups(
  cardDef: CardDefinition,
  usage: Array<{
    benefitId: string;
    periodKey: string;
    amountUsed: number;
    amountRemaining: number;
    cycleEnd: Date;
  }>,
  now: Date,
  prefs: Map<string, BenefitPreference> = new Map()
): CreditGroupState[] {
  const benefitById = new Map(cardDef.benefits.map((b) => [b.id, b]));

  // group key → periodKey → { remaining, used, cycleEnd }
  const byGroupPeriod = new Map<
    string,
    Map<string, { remaining: number; used: number; cycleEnd: Date }>
  >();
  const groupMeta = new Map<string, { name: string; cycle: string }>();

  for (const row of usage) {
    const benefit = benefitById.get(row.benefitId);
    if (!benefit || benefit.type !== "credit") continue;
    // A discontinued credit still gets usage rows; never remind about it.
    if (!isLiveOn(benefit, now)) continue;

    const key = benefit.displayGroup ?? benefit.id;
    if (!groupMeta.has(key)) {
      groupMeta.set(key, {
        name: benefit.displayGroupName ?? benefit.name,
        cycle: benefit.cycle,
      });
    }

    let periods = byGroupPeriod.get(key);
    if (!periods) {
      periods = new Map();
      byGroupPeriod.set(key, periods);
    }
    const agg = periods.get(row.periodKey) ?? {
      remaining: 0,
      used: 0,
      cycleEnd: row.cycleEnd,
    };
    agg.remaining += row.amountRemaining;
    agg.used += row.amountUsed;
    if (row.cycleEnd > agg.cycleEnd) agg.cycleEnd = row.cycleEnd;
    periods.set(row.periodKey, agg);
  }

  const groups: CreditGroupState[] = [];
  for (const [key, periods] of byGroupPeriod) {
    const meta = groupMeta.get(key)!;
    const all = Array.from(periods.entries()).map(([periodKey, agg]) => ({
      periodKey,
      ...agg,
    }));

    // Current period: the one ending soonest that hasn't ended yet
    const current = all
      .filter((p) => p.cycleEnd >= now)
      .sort((a, b) => a.cycleEnd.getTime() - b.cycleEnd.getTime())[0];
    if (!current) continue;

    // Completed periods, newest first, for habit suppression
    const recentFullUse = all
      .filter((p) => p.cycleEnd < now)
      .sort((a, b) => b.cycleEnd.getTime() - a.cycleEnd.getTime())
      .slice(0, 6)
      .map((p) => p.remaining <= 0.005);

    groups.push({
      key,
      name: meta.name,
      cycle: meta.cycle as CreditGroupState["cycle"],
      periodKey: current.periodKey,
      remaining: Math.round(current.remaining * 100) / 100,
      cycleEnd: current.cycleEnd,
      recentFullUse,
      reminder: resolveReminder(
        cardDef.benefits
          .filter((b) => (b.displayGroup ?? b.id) === key)
          .map((b) => prefs.get(b.id))
      ),
    });
  }

  return groups;
}
