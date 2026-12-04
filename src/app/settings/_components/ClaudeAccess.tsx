"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import { createClaudeToken, revokeClaudeToken } from "../actions";

interface ClaudeAccessProps {
  /** e.g. "Created Dec 4 · never used"; null when there is no token. */
  tokenStatus: string | null;
  endpoint: string;
}

const mono = { fontFamily: "var(--font-mono)" };
const accentButton =
  "rounded-[var(--radius-md)] border border-[rgba(34,211,238,0.2)] bg-[rgba(34,211,238,0.08)] px-3 py-1.5 text-xs font-semibold text-[var(--color-accent-cyan)] transition-colors hover:bg-[rgba(34,211,238,0.14)] disabled:opacity-50";
const quietButton =
  "text-[11px] text-[var(--text-dim)] transition-colors hover:text-[var(--text-secondary)] disabled:opacity-50";

export function ClaudeAccess({ tokenStatus, endpoint }: ClaudeAccessProps) {
  // The plaintext token exists only here, until the page is left.
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<"replace" | "revoke" | null>(null);
  const [copied, setCopied] = useState(false);

  const command = token
    ? `claude mcp add --transport http zurp ${endpoint} --header "Authorization: Bearer ${token}"`
    : null;

  const run = async (action: "create" | "revoke") => {
    setBusy(true);
    try {
      if (action === "create") {
        setToken(await createClaudeToken());
      } else {
        await revokeClaudeToken();
        setToken(null);
      }
      setCopied(false);
    } finally {
      setBusy(false);
      setConfirming(null);
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
      <div className="flex items-center justify-between gap-3 px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className="flex shrink-0 items-center justify-center rounded-[10px]"
            style={{
              width: 36,
              height: 36,
              background: "rgba(34,211,238,0.06)",
              border: "1px solid rgba(34,211,238,0.12)",
            }}
          >
            <KeyRound size={18} strokeWidth={1.75} style={{ color: "var(--color-accent-cyan)" }} />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[var(--text-primary)]">Access token</div>
            <div className="text-[11px] text-[var(--text-secondary)]">
              {tokenStatus ?? "Lets Claude read your cards, benefits and transactions. It cannot change anything."}
            </div>
          </div>
        </div>

        {confirming ? (
          <div className="flex shrink-0 items-center gap-2">
            <button
              onClick={() => run(confirming === "replace" ? "create" : "revoke")}
              disabled={busy}
              className="rounded-[var(--radius-md)] border px-2.5 py-1 text-[11px] font-bold transition-colors disabled:opacity-50"
              style={{
                ...mono,
                color: "var(--color-danger)",
                background: "rgba(248,113,113,0.1)",
                borderColor: "rgba(248,113,113,0.2)",
              }}
            >
              {busy ? "..." : confirming === "replace" ? "Replace" : "Revoke"}
            </button>
            <button onClick={() => setConfirming(null)} disabled={busy} className={quietButton} style={mono}>
              Cancel
            </button>
          </div>
        ) : tokenStatus ? (
          <div className="flex shrink-0 items-center gap-3">
            <button onClick={() => setConfirming("replace")} className={quietButton} style={mono}>
              Replace
            </button>
            <button onClick={() => setConfirming("revoke")} className={quietButton} style={mono}>
              Revoke
            </button>
          </div>
        ) : (
          <button onClick={() => run("create")} disabled={busy} className={`shrink-0 ${accentButton}`} style={mono}>
            {busy ? "..." : "Create token"}
          </button>
        )}
      </div>

      {confirming && (
        <p className="border-t border-[var(--border-subtle)] px-5 py-3 text-[11px] text-[var(--text-secondary)]">
          {confirming === "replace"
            ? "Replacing the token disconnects Claude until you add the new one."
            : "Revoking the token disconnects Claude."}
        </p>
      )}

      {command && (
        <div className="border-t border-[var(--border-subtle)] px-5 py-4">
          <p className="text-xs text-[var(--text-secondary)]">
            Run this in a terminal to connect Claude Code. Copy it now: the token is not shown again.
          </p>
          <pre
            className="mt-3 overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-primary)] p-3 text-[11px] leading-5 text-[var(--text-primary)]"
            style={mono}
          >
            {command}
          </pre>
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(command);
              setCopied(true);
            }}
            className={`mt-3 ${accentButton}`}
            style={mono}
          >
            {copied ? "Copied" : "Copy command"}
          </button>
        </div>
      )}
    </div>
  );
}
