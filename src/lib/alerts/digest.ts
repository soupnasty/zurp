/**
 * Pure digest builder — decides whether a user gets a reminder email
 * today and what it says. No DB access, no sending.
 *
 * The email is a deadline list: the largest unused credits about to end,
 * a count of the rest, and one button.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const SHORT_MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
/** Credits listed by name; the rest are counted. */
const LISTED = 5;

/** The alert-row fields the digest needs. */
export interface DigestAlert {
  id: string;
  type: string;
  cardProfileId: string | null;
  title: string;
  body: string;
  payload: Record<string, unknown>;
  expiresAt: Date | null;
  emailedAt: Date | null;
}

export interface DigestCredit {
  /** e.g. "Resy Credit" */
  name: string;
  cardName: string;
  /** Dollars unused. */
  amount: number;
  /** e.g. "Dec 31" */
  endsOn: string;
  daysLeft: number;
  /** The benefit's page, where one tap marks it used; null when unknown. */
  url: string | null;
}

export interface AlertDigest {
  subject: string;
  /** e.g. "9 credits end in 24 days" */
  headline: string;
  /** e.g. "You have $1,155 unused across 2 cards. The five largest:" */
  summary: string;
  /** The largest credits, biggest first (at most five). */
  credits: DigestCredit[];
  /** Credits not listed by name. */
  more: { count: number; amount: number } | null;
  /** Every credit in its reminder window. */
  count: number;
  total: number;
  /** Broken bank connections — reminders go stale until these are fixed. */
  connections: { title: string; body: string }[];
  /** Every alert the email covers; stamp these as emailed once sent. */
  alertIds: string[];
}

function fmtDate(d: Date): string {
  return `${SHORT_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const credits = (n: number) => `${n} credit${n === 1 ? "" : "s"}`;

/**
 * Build one email from a user's ACTIVE alerts. Returns null when nothing
 * new has happened since the last email. When something has, the email
 * covers every unused credit currently in its reminder window, so each
 * one stands on its own as the full picture.
 *
 * `urlFor` gives the benefit page for a card profile and alert key.
 */
export function buildAlertDigest(
  activeAlerts: DigestAlert[],
  cardNames: Map<string, string>,
  now: Date,
  urlFor: (cardProfileId: string, benefitKey: string) => string | null = () => null
): AlertDigest | null {
  const creditAlerts = activeAlerts.filter((a) => a.type === "credit_expiring" && a.expiresAt !== null);
  const connections = activeAlerts.filter((a) => a.type === "connection_broken");

  const covered = [...creditAlerts, ...connections];
  if (!covered.some((a) => a.emailedAt === null)) return null;

  const all: DigestCredit[] = creditAlerts
    .map((a) => ({
      // Alert titles read "Resy Credit — $100 unused".
      name: a.title.split(" — ")[0],
      cardName: (a.cardProfileId && cardNames.get(a.cardProfileId)) || "Your card",
      amount: typeof a.payload.remaining === "number" ? a.payload.remaining : 0,
      endsOn: fmtDate(a.expiresAt!),
      daysLeft: Math.max(0, Math.ceil((a.expiresAt!.getTime() - now.getTime()) / DAY_MS)),
      url:
        a.cardProfileId && typeof a.payload.benefitKey === "string"
          ? urlFor(a.cardProfileId, a.payload.benefitKey)
          : null,
    }))
    .sort((a, b) => b.amount - a.amount || a.daysLeft - b.daysLeft);

  const total = all.reduce((sum, c) => sum + c.amount, 0);
  const listed = all.slice(0, LISTED);
  const rest = all.slice(LISTED);

  let subject = connections[0]?.title ?? "";
  let headline = "";
  let summary = "";
  if (all.length > 0) {
    const first = all.reduce((a, b) => (b.daysLeft < a.daysLeft ? b : a));
    const sameDay = all.filter((c) => c.endsOn === first.endsOn).length;
    const when = first.daysLeft === 0 ? "today" : first.daysLeft === 1 ? "tomorrow" : `in ${first.daysLeft} days`;
    const verb = sameDay === 1 ? "ends" : "end";
    const cardCount = new Set(all.map((c) => c.cardName)).size;

    if (sameDay === all.length) {
      subject =
        all.length === 1
          ? `A ${usd(total)} card credit ends ${first.endsOn}`
          : `${usd(total)} in card credits end ${first.endsOn}`;
      headline = `${credits(all.length)} ${verb} ${when}`;
    } else {
      subject = `${usd(total)} in card credits to use, first ends ${first.endsOn}`;
      headline = `${sameDay} of ${credits(all.length)} ${verb} ${when}`;
    }
    summary =
      `You have ${usd(total)} unused across ${cardCount === 1 ? "one card" : `${cardCount} cards`}.` +
      (rest.length > 0 ? " The five largest:" : "");
  }

  return {
    subject,
    headline,
    summary,
    credits: listed,
    more: rest.length > 0 ? { count: rest.length, amount: rest.reduce((sum, c) => sum + c.amount, 0) } : null,
    count: all.length,
    total,
    connections: connections.map((a) => ({ title: a.title, body: a.body })),
    alertIds: covered.map((a) => a.id),
  };
}
