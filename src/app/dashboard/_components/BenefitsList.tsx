"use client";

import { useState } from "react";
import Link from "next/link";
import { BellOff } from "lucide-react";
import { money, type BenefitRow, type BenefitsView } from "@/lib/benefits-view";

type Filter = "toUse" | "used" | "all";

const mono = { fontFamily: "var(--font-mono)" } as const;
const SOON_DAYS = 30;

function Row({ row }: { row: BenefitRow }) {
  const credit = row.kind === "credit";
  const open = credit && (row.remaining ?? 0) > 0.005;
  const set = row.count > 1 ? ` · ${row.count} credits` : "";
  const sub = credit
    ? `${row.card}${set} · ${money(row.used ?? 0)} of ${money((row.used ?? 0) + (row.remaining ?? 0))} used`
    : `${row.card} · membership`;

  let amount = credit ? money(open ? row.remaining ?? 0 : row.used ?? 0) : `${money(row.value)}/${row.per === "month" ? "mo" : "yr"}`;
  let meta: string;
  let metaColor = "var(--text-secondary)";
  if (row.notForMe) {
    meta = "not for me";
    amount = credit ? money(row.value) : amount;
  } else if (open) {
    meta = `${row.daysLeft}d`;
    if ((row.daysLeft ?? 0) <= SOON_DAYS) metaColor = "var(--color-accent-amber)";
  } else if (row.state === "not_activated") {
    meta = "turn on";
    metaColor = "var(--color-accent-amber)";
  } else {
    meta = credit ? "used" : "active";
    metaColor = "var(--color-success)";
  }

  return (
    <Link
      href={`/dashboard/benefit/${row.id}`}
      className="flex min-h-[64px] items-center justify-between gap-3 border-t border-[var(--border-subtle)] py-2 transition-colors hover:bg-[var(--bg-card-hover)]"
    >
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 text-[15px] font-semibold text-[var(--text-primary)]">
          <span className="truncate">{row.name}</span>
          {row.reminder === "off" && credit && (
            <BellOff size={14} strokeWidth={2} className="shrink-0 text-[var(--text-secondary)]" aria-label="Reminder off" />
          )}
        </div>
        <div className="truncate text-[12px] text-[var(--text-secondary)]">{sub}</div>
      </div>
      <div className="shrink-0 text-right">
        <div
          className="text-[16px] font-bold"
          style={{ ...mono, color: open ? "var(--text-primary)" : "var(--text-secondary)" }}
        >
          {amount}
        </div>
        <div className="text-[11px]" style={{ ...mono, color: metaColor }}>
          {meta}
        </div>
      </div>
    </Link>
  );
}

export function BenefitsList({ view, usedThisYear, year }: { view: BenefitsView; usedThisYear: number; year: number }) {
  const [filter, setFilter] = useState<Filter>("toUse");

  const filters: { id: Filter; label: string; rows: BenefitRow[]; empty: string }[] = [
    { id: "toUse", label: "To use", rows: view.toUse, empty: "Nothing left to use right now." },
    { id: "used", label: "Used", rows: view.used, empty: "Nothing used yet this period." },
    { id: "all", label: "All", rows: view.all, empty: "No benefits found for your cards." },
  ];
  const current = filters.find((f) => f.id === filter)!;

  return (
    <div className="flex flex-col">
      <section className="flex flex-col gap-2.5 pb-5 pt-5">
        <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--text-secondary)]" style={mono}>
          To use
        </div>
        <h1 className="text-[48px] font-bold leading-none tracking-[-0.03em] text-[var(--text-primary)]" style={mono}>
          {money(view.toUseTotal)}
        </h1>
        <p className="text-[15px] leading-[22px] text-[var(--text-secondary)]">
          {view.deadlineLine ?? "Every credit is used for now."}
        </p>
        <div className="text-[12px] uppercase text-[var(--text-secondary)]" style={mono}>
          Used in {year} · {money(usedThisYear)}
        </div>
      </section>

      <div className="flex gap-2 pb-3.5">
        {filters.map((f) => {
          const on = f.id === filter;
          return (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              aria-pressed={on}
              className="min-h-[44px] rounded-[10px] border px-4 text-[14px] font-semibold transition-colors"
              style={{
                borderColor: on ? "var(--color-accent-cyan)" : "var(--border-medium)",
                background: on ? "rgba(34,211,238,0.1)" : "transparent",
                color: on ? "var(--color-accent-cyan)" : "var(--text-secondary)",
              }}
            >
              {f.label} · {f.rows.length}
            </button>
          );
        })}
      </div>

      {current.rows.length === 0 ? (
        <p className="border-t border-[var(--border-subtle)] py-6 text-[14px] text-[var(--text-secondary)]">{current.empty}</p>
      ) : (
        <div className="flex flex-col border-b border-[var(--border-subtle)]">
          {current.rows.map((row) => (
            <Row key={`${row.card}:${row.id}`} row={row} />
          ))}
        </div>
      )}
    </div>
  );
}
