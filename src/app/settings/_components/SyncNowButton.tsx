"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** Pull the latest transactions for one bank link. The route enforces a 24-hour cooldown. */
export function SyncNowButton({ connectionId }: { connectionId: string }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "syncing" | "done" | "wait">("idle");

  const sync = async () => {
    setState("syncing");
    try {
      const res = await fetch("/api/plaid/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ connectionId }),
      });
      setState(res.ok ? "done" : "wait");
      if (res.ok) router.refresh();
    } catch {
      setState("wait");
    }
  };

  return (
    <button
      onClick={sync}
      disabled={state !== "idle"}
      className="shrink-0 rounded-md px-2.5 py-1 text-[10px] font-bold text-[var(--color-accent-cyan)] transition-colors hover:bg-[rgba(34,211,238,0.08)] disabled:opacity-60"
      style={{ fontFamily: "var(--font-mono)" }}
    >
      {state === "syncing" ? "SYNCING" : state === "done" ? "SYNCED" : state === "wait" ? "TRY LATER" : "SYNC"}
    </button>
  );
}
