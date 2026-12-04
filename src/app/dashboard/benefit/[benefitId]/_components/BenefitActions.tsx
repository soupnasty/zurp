"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

const mono = { fontFamily: "var(--font-mono)" } as const;
const primary =
  "min-h-[48px] rounded-[12px] bg-[var(--color-accent-cyan)] px-4 text-[15px] font-bold text-[#06202a] transition-opacity disabled:opacity-60";
const ghost =
  "min-h-[48px] rounded-[12px] border border-[var(--border-medium)] px-4 text-[15px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-card-hover)] disabled:opacity-60";
const small =
  "min-h-[44px] self-start rounded-[10px] border border-[var(--color-accent-cyan)] bg-[rgba(34,211,238,0.1)] px-4 text-[14px] font-semibold text-[var(--color-accent-cyan)] disabled:opacity-60";

/** Call a benefit route, then re-read the page. Shows the route's error. */
function useBenefitAction() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const call = (url: string, method: "POST" | "DELETE", body: unknown) =>
    startTransition(async () => {
      setError(null);
      try {
        const res = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => null);
          setError(data?.error ?? "That didn't save. Try again.");
          return;
        }
        router.refresh();
      } catch {
        setError("That didn't save. Try again.");
      }
    });

  return { pending, error, call };
}

interface BenefitActionsProps {
  benefitId: string;
  kind: "credit" | "membership";
  /** The credit has money left this period. */
  open: boolean;
  markedByUser: boolean;
  notForMe: boolean;
  reminderOn: boolean;
}

export function BenefitActions({ benefitId, kind, open, markedByUser, notForMe, reminderOn }: BenefitActionsProps) {
  const { pending, error, call } = useBenefitAction();
  const prefs = (fields: Record<string, unknown>) =>
    call("/api/benefits/preferences", "POST", { benefitIds: [benefitId], ...fields });
  const credit = kind === "credit";

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2.5">
        {credit && open && !notForMe && (
          <button className={primary} disabled={pending} onClick={() => call("/api/benefits/redeem", "POST", { benefitId })}>
            I used it
          </button>
        )}
        {credit && markedByUser && (
          <button className={ghost} disabled={pending} onClick={() => call("/api/benefits/redeem", "DELETE", { benefitId })}>
            Undo &ldquo;used&rdquo;
          </button>
        )}
        <button className={ghost} disabled={pending} onClick={() => prefs({ hidden: !notForMe })}>
          {notForMe ? "Bring it back" : "Not for me"}
        </button>
      </div>

      {credit && !notForMe && (
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-4 py-3.5">
          <div>
            <div className="text-[15px] font-semibold text-[var(--text-primary)]">Remind me before it ends</div>
            <div className="text-[13px] text-[var(--text-secondary)]">
              {reminderOn ? "In your Monday email, when it is close to ending." : "Off. This credit stays out of your email."}
            </div>
          </div>
          <button
            role="switch"
            aria-checked={reminderOn}
            aria-label="Remind me before it ends"
            disabled={pending}
            onClick={() => prefs({ reminderMode: reminderOn ? "off" : "auto" })}
            className="relative h-11 w-[52px] shrink-0 disabled:opacity-60"
          >
            <span
              className="absolute left-0 top-2 block h-7 w-[52px] rounded-full transition-colors"
              style={{ background: reminderOn ? "#0e7490" : "#334155" }}
            />
            <span
              className="absolute top-[11px] block h-[22px] w-[22px] rounded-full bg-[var(--text-primary)] transition-all"
              style={{ left: reminderOn ? 27 : 3 }}
            />
          </button>
        </div>
      )}

      {error && (
        <p className="text-[13px] text-[var(--color-danger)]" style={mono}>
          {error}
        </p>
      )}
    </div>
  );
}

/** "I have enrolled" for credits; turn a membership on or off. */
export function EnrollButton({ benefitId, kind, enrolled }: { benefitId: string; kind: "credit" | "membership"; enrolled: boolean }) {
  const { pending, error, call } = useBenefitAction();

  const toggle = () => {
    if (kind === "credit") {
      call("/api/benefits/preferences", "POST", { benefitIds: [benefitId], activated: !enrolled });
    } else if (enrolled) {
      call("/api/benefits/activate", "DELETE", { benefitId });
    } else {
      const now = new Date();
      const activatedMonth = `${String(now.getMonth() + 1).padStart(2, "0")}-${now.getFullYear()}`;
      call("/api/benefits/activate", "POST", { benefitId, activatedMonth });
    }
  };

  return (
    <>
      <button className={small} disabled={pending} onClick={toggle}>
        {enrolled ? "Undo" : kind === "credit" ? "I have enrolled" : "I turned it on"}
      </button>
      {error && (
        <p className="text-[13px] text-[var(--color-danger)]" style={mono}>
          {error}
        </p>
      )}
    </>
  );
}
