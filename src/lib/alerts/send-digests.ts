import "server-only";
import { db } from "@/db";
import { eq, and, inArray } from "drizzle-orm";
import * as schema from "@/db/schema";
import { Resend } from "resend";
import { render } from "@react-email/components";
import { ZurpAlertDigestEmail } from "@/emails/zurp-alert-digest";
import { getCardDefinition } from "@/lib/cards";
import { initializeBenefitUsage } from "@/lib/engine/orchestrator";
import { getAppUrl } from "@/lib/url";
import { isLiveOn } from "@/lib/rewards/types";
import { generateAndPersistAlerts } from "./orchestrator";
import { buildAlertDigest } from "./digest";

export interface DigestRunResult {
  users: number;
  sent: number;
  failed: number;
}

/**
 * The weekly reminder run. For every user who opted in (Settings) and
 * has a card: make sure the
 * current period's credit rows exist (a new month can start without a
 * sync), refresh the alert stream, and email a digest when an alert has
 * not been emailed at its current stage.
 *
 * Safe to run more than once a week: an emailed alert is stamped
 * `emailedAt` and stays quiet until it escalates. A failed send leaves
 * the stamp empty, so the next run retries it.
 */
export async function sendAlertDigests(): Promise<DigestRunResult> {
  if (!process.env.AUTH_RESEND_KEY) {
    throw new Error("AUTH_RESEND_KEY is not set");
  }
  const resend = new Resend(process.env.AUTH_RESEND_KEY);

  // Opt-in only: nobody is emailed, or has alerts refreshed here, unasked.
  const optedIn = await db.query.users.findMany({
    where: eq(schema.users.reminderEmails, true),
    columns: { id: true, email: true },
  });
  const emailByUser = new Map(optedIn.map((u) => [u.id, u.email]));

  const profiles =
    optedIn.length > 0
      ? await db.query.cardProfiles.findMany({
          where: and(
            eq(schema.cardProfiles.isActive, true),
            inArray(schema.cardProfiles.userId, [...emailByUser.keys()])
          ),
        })
      : [];
  const profilesByUser = new Map<string, typeof profiles>();
  for (const p of profiles) {
    profilesByUser.set(p.userId, [...(profilesByUser.get(p.userId) ?? []), p]);
  }

  const result: DigestRunResult = { users: profilesByUser.size, sent: 0, failed: 0 };

  for (const [userId, userProfiles] of profilesByUser) {
    try {
      for (const p of userProfiles) {
        await initializeBenefitUsage(userId, p.cardType, p.id, p.anniversaryDate);
      }
      await generateAndPersistAlerts(userId);

      const now = new Date();
      const activeAlerts = await db.query.alerts.findMany({
        where: and(
          eq(schema.alerts.userId, userId),
          eq(schema.alerts.state, "active")
        ),
      });
      const cardNames = new Map(
        userProfiles.map((p) => [
          p.id,
          p.cardLabel ?? getCardDefinition(p.cardType)?.name ?? "Your card",
        ])
      );
      // An alert is keyed by display group or benefit id; link it to the
      // first live benefit under that key, where one tap marks it used.
      const benefitPage = new Map<string, string>();
      for (const p of userProfiles) {
        for (const b of getCardDefinition(p.cardType)?.benefits ?? []) {
          const key = `${p.id}|${b.displayGroup ?? b.id}`;
          if (!benefitPage.has(key) && isLiveOn(b, now)) {
            benefitPage.set(key, `${getAppUrl()}/dashboard/benefit/${b.id}`);
          }
        }
      }
      const digest = buildAlertDigest(
        activeAlerts,
        cardNames,
        now,
        (cardProfileId, benefitKey) => benefitPage.get(`${cardProfileId}|${benefitKey}`) ?? null
      );
      if (!digest) continue;

      const html = await render(
        ZurpAlertDigestEmail({
          digest,
          dashboardUrl: `${getAppUrl()}/dashboard`,
          settingsUrl: `${getAppUrl()}/settings`,
        })
      );
      const { error } = await resend.emails.send({
        from: "zurp <noreply@zurp.io>",
        to: emailByUser.get(userId)!,
        subject: digest.subject,
        html,
      });
      if (error) throw new Error(`Resend: ${error.message}`);

      await db
        .update(schema.alerts)
        .set({ emailedAt: now })
        .where(inArray(schema.alerts.id, digest.alertIds));
      result.sent++;
    } catch (err) {
      result.failed++;
      console.error(`Alert digest failed for user ${userId}:`, err);
    }
  }

  return result;
}
