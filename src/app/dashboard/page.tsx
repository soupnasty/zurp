import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth-helpers";
import { generateAndPersistAlerts } from "@/lib/alerts/orchestrator";
import { markAllAlertsRead } from "@/lib/alerts/queries";
import { loadCards } from "@/lib/mcp/data";
import { buildBenefitsView } from "@/lib/benefits-view";
import { BenefitsList } from "./_components/BenefitsList";

export const dynamic = "force-dynamic";

/**
 * The app's one screen: every benefit on every card, with what is left
 * and when it ends. Reads the same data the MCP tools serve.
 */
export default async function BenefitsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;

  // Legacy links: /dashboard?tab=compare goes to Verdict.
  if (params.tab === "compare") {
    const card = typeof params.card === "string" ? `?card=${params.card}` : "";
    redirect(`/dashboard/verdict${card}`);
  }

  const user = await requireAuth();

  // Refresh reminders on view: the calendar may have moved since the last
  // sync even if no new transactions arrived.
  try {
    await generateAndPersistAlerts(user.id!);
    await markAllAlertsRead(user.id!);
  } catch (err) {
    console.error("Alert generation failed:", err);
  }

  const cards = await loadCards(user.id!);
  const view = buildBenefitsView(
    cards.flatMap((c) => c.benefits.map((b) => ({ ...b, card: c.name })))
  );

  return (
    <BenefitsList
      view={view}
      usedThisYear={cards.reduce((sum, c) => sum + c.usedThisYear, 0)}
      year={new Date().getUTCFullYear()}
    />
  );
}
