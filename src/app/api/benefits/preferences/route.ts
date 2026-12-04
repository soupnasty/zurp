import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { getCardDefinition } from "@/lib/cards";
import { findCardProfileForBenefit } from "@/lib/card-profiles";
import { generateAndPersistAlerts } from "@/lib/alerts/orchestrator";
import { parsePreferenceUpdate } from "@/lib/rewards/preferences";
import { createRateLimiter } from "@/lib/rate-limiter";

const preferencesLimiter = createRateLimiter(60_000, 30);

/**
 * Set per-credit preferences: hide a credit ("not for me"), mark an
 * activation-required credit as turned on, and/or choose its reminder
 * (auto / custom lead days / off). A grouped Rewards row
 * sends all of its benefit IDs.
 */
export async function POST(request: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    const { allowed, retryAfterMs } = preferencesLimiter(userId);
    if (!allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please try again later." },
        { status: 429, headers: { "Retry-After": String(Math.ceil((retryAfterMs || 60000) / 1000)) } }
      );
    }

    // A row's benefits all sit on one card: the user's card that carries
    // the first one (they may hold several cards).
    const body = await request.json().catch(() => null);
    const firstId: unknown = Array.isArray(body?.benefitIds) ? body.benefitIds[0] : undefined;
    const cardProfile =
      typeof firstId === "string" ? await findCardProfileForBenefit(userId, firstId) : null;
    const cardDef = cardProfile ? getCardDefinition(cardProfile.cardType) : undefined;

    const parsed = parsePreferenceUpdate(body, new Set(cardDef?.benefits.map((b) => b.id) ?? []));
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    if (!cardProfile) {
      return NextResponse.json({ error: "No card found" }, { status: 404 });
    }
    const { benefitIds, activated, ...rest } = parsed.update;
    const fields = {
      ...rest,
      ...(activated !== undefined && { activatedAt: activated ? new Date() : null }),
    };

    for (const benefitId of benefitIds) {
      await db
        .insert(schema.benefitPreferences)
        .values({ userId, cardProfileId: cardProfile.id, benefitId, ...fields })
        .onConflictDoUpdate({
          target: [
            schema.benefitPreferences.userId,
            schema.benefitPreferences.cardProfileId,
            schema.benefitPreferences.benefitId,
          ],
          set: { ...fields, updatedAt: new Date() },
        });
    }

    // Reminders changed: regenerate so the alert stream reflects them now.
    try {
      await generateAndPersistAlerts(userId);
    } catch (e) {
      console.error("Non-fatal: alert refresh failed after preference change", e);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error saving benefit preferences:", error);
    return NextResponse.json({ error: "Failed to save preferences" }, { status: 500 });
  }
}
