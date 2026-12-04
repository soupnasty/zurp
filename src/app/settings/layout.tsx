import { requireAuth } from "@/lib/auth-helpers";
import { PageShell } from "@/components/PageShell";

export const dynamic = "force-dynamic";

export default async function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAuth();
  return <PageShell onSettings>{children}</PageShell>;
}
