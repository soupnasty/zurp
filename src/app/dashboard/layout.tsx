import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth-helpers";
import { getCardProfiles } from "@/lib/queries";
import { PageShell } from "@/components/PageShell";
import { SyncBanner } from "./_components/SyncBanner";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireAuth();

  const cardProfilesList = await getCardProfiles(user.id!);
  if (cardProfilesList.length === 0) {
    redirect("/onboarding");
  }

  const cardProfiles = cardProfilesList.map((c) => ({
    id: c.id,
    isActive: c.isActive,
    syncStatus: c.syncStatus,
  }));

  return (
    <PageShell>
      <SyncBanner cardProfiles={cardProfiles} />
      {children}
    </PageShell>
  );
}
