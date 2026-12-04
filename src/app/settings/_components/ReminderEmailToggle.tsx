"use client";

import { useState, useTransition } from "react";
import { setReminderEmails } from "../actions";

export function ReminderEmailToggle({ enabled }: { enabled: boolean }) {
  const [on, setOn] = useState(enabled);
  const [pending, startTransition] = useTransition();

  const toggle = () => {
    const next = !on;
    setOn(next);
    startTransition(async () => {
      try {
        await setReminderEmails(next);
      } catch {
        setOn(!next);
      }
    });
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label="Weekly reminder email"
      onClick={toggle}
      disabled={pending}
      className="relative h-6 w-11 shrink-0 rounded-full border transition-colors disabled:opacity-60"
      style={{
        background: on ? "rgba(34,211,238,0.25)" : "var(--bg-tertiary)",
        borderColor: on ? "rgba(34,211,238,0.4)" : "var(--border-subtle)",
      }}
    >
      <span
        className="absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full transition-all"
        style={{
          left: on ? 22 : 3,
          background: on ? "var(--color-accent-cyan)" : "var(--text-dim)",
        }}
      />
    </button>
  );
}
