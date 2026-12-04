export const dynamic = "force-dynamic";

import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth-helpers";
import { getCardProfiles } from "@/lib/queries";
import { resolveActiveCard } from "@/lib/resolve-card";
import { CardYearStep } from "./_components/CardYearStep";

/**
 * Last onboarding step: confirm the card anniversary we detected from the
 * annual-fee charge, or ask for it when we couldn't find one. Skipped for
 * no-fee cards and when the user already set it.
 */
export default async function CardYearPage({
  searchParams,
}: {
  searchParams: Promise<{ card?: string }>;
}) {
  const user = await requireAuth();
  const profiles = await getCardProfiles(user.id!);
  if (profiles.length === 0) redirect("/onboarding");
  // ?card= names the card just added; a user may already have others.
  const card = resolveActiveCard(profiles, (await searchParams).card);

  if (card.annualFee === 0 || card.anniversarySource === "user_provided") {
    redirect(`/dashboard?card=${card.id}`);
  }

  const detected = card.anniversarySource === "auto_detected" && card.anniversaryDate ? card.anniversaryDate.toISOString() : null;

  return (
    <div className="flex min-h-dvh items-center justify-center overflow-y-auto px-4 py-6">
      <div className="w-full max-w-lg">
        <CardYearStep cardProfileId={card.id} cardName={card.name} annualFee={card.annualFee} detectedAt={detected} linked={card.connectionId !== null} />
      </div>
    </div>
  );
}
