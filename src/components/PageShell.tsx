import Link from "next/link";

/**
 * The app's chrome: a wordmark and a Settings link over one centered
 * column. zurp is a single screen, so there are no tabs or sidebar.
 */
export function PageShell({ children, onSettings = false }: { children: React.ReactNode; onSettings?: boolean }) {
  return (
    <div className="mx-auto min-h-dvh w-full max-w-[640px] px-5 pb-16">
      <header className="flex items-center justify-between pt-3">
        <Link
          href="/dashboard"
          className="flex min-h-[44px] items-center text-[20px] font-bold tracking-[-0.02em] text-[var(--text-primary)]"
          style={{ fontFamily: "var(--font-mono)" }}
        >
          zurp
        </Link>
        <Link
          href={onSettings ? "/dashboard" : "/settings"}
          className="flex min-h-[44px] items-center text-[14px] font-medium text-[var(--color-accent-cyan)] transition-colors hover:text-[var(--text-primary)]"
        >
          {onSettings ? "Benefits" : "Settings"}
        </Link>
      </header>
      {children}
    </div>
  );
}
