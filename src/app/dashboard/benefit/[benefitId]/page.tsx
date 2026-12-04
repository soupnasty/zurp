import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAuth } from "@/lib/auth-helpers";
import { getCardDefinition } from "@/lib/cards";
import { loadCards } from "@/lib/mcp/data";
import { benefitSetKey, money, shortDate } from "@/lib/benefits-view";
import { BenefitActions, EnrollButton } from "./_components/BenefitActions";

export const dynamic = "force-dynamic";

const mono = { fontFamily: "var(--font-mono)" } as const;

function Section({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--text-secondary)]" style={mono}>
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

const body = "text-[15px] leading-[23px] text-[var(--text-primary)]";

/** One benefit: what is left, how to turn it on and use it, and its reminder. */
export default async function BenefitPage({ params }: { params: Promise<{ benefitId: string }> }) {
  const { benefitId } = await params;
  const user = await requireAuth();

  const cards = await loadCards(user.id!);
  const card = cards.find((c) => c.benefits.some((b) => b.id === benefitId));
  const status = card?.benefits.find((b) => b.id === benefitId);
  const def = card ? getCardDefinition(card.cardType)?.benefits.find((b) => b.id === benefitId) : undefined;
  if (!card || !status || !def) notFound();

  const credit = status.kind === "credit";
  const used = status.used ?? 0;
  const remaining = status.remaining ?? 0;
  const total = used + remaining;
  const open = credit && remaining > 0.005;
  const enrolled = status.enrollment === "confirmed";
  // Other credits shown in the same row on the benefits screen.
  const siblings = credit
    ? card.benefits.filter((b) => b.kind === "credit" && b.id !== benefitId && benefitSetKey(b) === benefitSetKey(status))
    : [];
  const links = def.details?.links ?? [];
  const steps = def.details?.howToUse ?? [];

  return (
    <div className="flex flex-col gap-6 pb-8">
      <Link
        href="/dashboard"
        className="flex min-h-[44px] items-center self-start text-[15px] font-medium text-[var(--color-accent-cyan)] transition-colors hover:text-[var(--text-primary)]"
      >
        &#8249; Benefits
      </Link>

      <div className="flex flex-col gap-2">
        <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--text-secondary)]" style={mono}>
          {card.name} · {status.category}
        </div>
        <h1 className="text-[30px] font-bold leading-tight tracking-[-0.02em] text-[var(--text-primary)]">{status.name}</h1>
      </div>

      <div className="flex flex-col gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4">
        {credit ? (
          <>
            <div className="flex items-baseline justify-between">
              <div className="text-[30px] font-bold tracking-[-0.03em] text-[var(--text-primary)]" style={mono}>
                {open ? `${money(remaining)} left` : "Used"}
              </div>
              {open && (
                <div className="text-[13px] font-bold text-[var(--color-accent-amber)]" style={mono}>
                  {status.daysLeft} {status.daysLeft === 1 ? "day" : "days"}
                </div>
              )}
            </div>
            <div
              className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-tertiary)]"
              role="img"
              aria-label={`${money(used)} of ${money(total)} used`}
            >
              <div className="h-full bg-[var(--color-accent-cyan)]" style={{ width: `${total > 0 ? Math.min(100, (used / total) * 100) : 0}%` }} />
            </div>
            <div className="text-[13px] text-[var(--text-secondary)]">
              {money(used)} of {money(total)} used this {status.per}.
              {status.deadline ? ` Ends ${shortDate(status.deadline)}.` : ""}
            </div>
          </>
        ) : (
          <>
            <div className="text-[30px] font-bold tracking-[-0.03em] text-[var(--text-primary)]" style={mono}>
              {status.state === "active" ? "Active" : "Not turned on"}
            </div>
            <div className="text-[13px] text-[var(--text-secondary)]">
              A membership worth {money(status.value)} a {status.per}.
              {status.benefitEnds ? ` Offer date: ${shortDate(status.benefitEnds)}.` : ""}
            </div>
          </>
        )}
      </div>

      <BenefitActions
        benefitId={benefitId}
        kind={status.kind}
        open={open}
        markedByUser={status.markedByUser}
        notForMe={status.notForMe}
        reminderOn={status.reminder === "on"}
      />

      {siblings.length > 0 && (
        <Section title={`One of ${siblings.length + 1} credits`}>
          <div className="flex flex-col">
            {siblings.map((s) => (
              <Link
                key={s.id}
                href={`/dashboard/benefit/${s.id}`}
                className="flex min-h-[48px] items-center justify-between gap-3 border-t border-[var(--border-subtle)] text-[15px] transition-colors hover:bg-[var(--bg-card-hover)]"
              >
                <span className="font-medium text-[var(--color-accent-cyan)]">{s.name}</span>
                <span className="text-[13px] text-[var(--text-secondary)]" style={mono}>
                  {(s.remaining ?? 0) > 0.005 ? `${money(s.remaining ?? 0)} left` : "used"}
                </span>
              </Link>
            ))}
          </div>
        </Section>
      )}

      <Section title="What it is">
        <p className={body}>{def.details?.description ?? def.description}</p>
      </Section>

      {status.enrollment !== "not_needed" && (
        <Section
          title="Activate"
          aside={
            <span
              className="rounded-full border px-2.5 py-0.5 text-[12px] font-semibold"
              style={{
                color: enrolled ? "var(--color-success)" : "var(--color-accent-amber)",
                borderColor: enrolled ? "var(--color-success)" : "var(--color-accent-amber)",
              }}
            >
              {enrolled ? "Done" : "Not confirmed"}
            </span>
          }
        >
          <p className={body}>
            {credit
              ? "The issuer requires you to enroll or activate this benefit before it pays out. The steps are under How to use."
              : "This membership has to be turned on with the issuer. The steps are under How to use."}
          </p>
          <EnrollButton benefitId={benefitId} kind={status.kind} enrolled={enrolled} />
        </Section>
      )}

      {steps.length > 0 && (
        <Section title="How to use">
          <ol className={`${body} flex list-decimal flex-col gap-2 pl-5`}>
            {steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </Section>
      )}

      <Section title="Need to know">
        <ul className={`${body} flex list-disc flex-col gap-2 pl-5`}>
          {(def.details?.needToKnow ?? (def.notes ? [def.notes] : [])).map((point) => (
            <li key={point}>{point}</li>
          ))}
          {credit && (
            <li>
              {status.tracking === "automatic"
                ? "zurp marks this used when it sees the purchase on your linked card."
                : "zurp cannot see this credit in your transactions. Mark it used yourself."}
            </li>
          )}
          {status.benefitEnds && credit && <li>The issuer offers this benefit through {shortDate(status.benefitEnds)}, {status.benefitEnds.slice(0, 4)}.</li>}
        </ul>
      </Section>

      {def.details?.finePrint && (
        <Section title="Fine print">
          <p className="text-[14px] leading-[22px] text-[var(--text-secondary)]">{def.details.finePrint}</p>
        </Section>
      )}

      {links.length > 0 && (
        <Section title="Links">
          <div className="flex flex-col">
            {links.map((link) => (
              <a
                key={link.url}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[48px] items-center border-t border-[var(--border-subtle)] text-[15px] font-medium text-[var(--color-accent-cyan)] transition-colors hover:text-[var(--text-primary)]"
              >
                {link.label}
              </a>
            ))}
          </div>
        </Section>
      )}

      {card.termsVerified && (
        <p className="text-[13px] text-[var(--text-secondary)]">
          Terms checked {shortDate(card.termsVerified)}, {card.termsVerified.slice(0, 4)}.
        </p>
      )}
    </div>
  );
}
