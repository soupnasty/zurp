/**
 * Pure digest builder — decides whether a user gets a reminder email
 * today and what it says. No DB access, no sending.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const SHORT_MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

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
  /** e.g. "Resy Credit — $100 unused" */
  title: string;
  /** e.g. "Dec 31" */
  endsOn: string;
  daysLeft: number;
}

export interface AlertDigest {
  subject: string;
  /** Unused credits per card, soonest deadline first. */
  cards: { cardName: string; credits: DigestCredit[] }[];
  /** Broken bank connections — reminders go stale until these are fixed. */
  connections: { title: string; body: string }[];
  /** Every alert the email covers; stamp these as emailed once sent. */
  alertIds: string[];
}

function fmtDate(d: Date): string {
  return `${SHORT_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/**
 * Build one email from a user's ACTIVE alerts. Returns null when nothing
 * new has happened since the last email. When something has, the email
 * lists every unused credit currently in its reminder window, so each
 * one stands on its own as the full picture.
 */
export function buildAlertDigest(
  activeAlerts: DigestAlert[],
  cardNames: Map<string, string>,
  now: Date
): AlertDigest | null {
  const credits = activeAlerts
    .filter((a) => a.type === "credit_expiring" && a.expiresAt !== null)
    .sort((a, b) => a.expiresAt!.getTime() - b.expiresAt!.getTime());
  const connections = activeAlerts.filter((a) => a.type === "connection_broken");

  const covered = [...credits, ...connections];
  if (!covered.some((a) => a.emailedAt === null)) return null;

  const byCard = new Map<string, DigestCredit[]>();
  let total = 0;
  for (const a of credits) {
    const cardName = (a.cardProfileId && cardNames.get(a.cardProfileId)) || "Your card";
    const rows = byCard.get(cardName) ?? [];
    rows.push({
      title: a.title,
      endsOn: fmtDate(a.expiresAt!),
      daysLeft: Math.max(0, Math.ceil((a.expiresAt!.getTime() - now.getTime()) / DAY_MS)),
    });
    byCard.set(cardName, rows);
    total += typeof a.payload.remaining === "number" ? a.payload.remaining : 0;
  }

  const subject =
    credits.length > 0
      ? `$${Math.round(total).toLocaleString("en-US")} in unused card credits, first resets ${fmtDate(credits[0].expiresAt!)}`
      : connections[0].title;

  return {
    subject,
    cards: Array.from(byCard, ([cardName, rows]) => ({ cardName, credits: rows })),
    connections: connections.map((a) => ({ title: a.title, body: a.body })),
    alertIds: covered.map((a) => a.id),
  };
}
