import { notFound } from "next/navigation";

import { HomeDashboard } from "@/features/home/components/home-dashboard";
import { fetchHomeData } from "@/features/home/services/home.service";
import { hasReportsAccess } from "@/features/reports/services/reports.service";
import { getActorOrNull } from "@/features/team/services/team.service";

export const metadata = {
  title: "Home",
  description: "Open tickets, SLA risk and your own queue at a glance.",
};

interface HomePageProps {
  params: Promise<{ tenantSlug: string }>;
}

export default async function HomePage({ params }: HomePageProps) {
  // Gated on the server before anything is read. Billing Admins never reach
  // this (the proxy keeps them to billing); the check is the backstop.
  const actor = await getActorOrNull();

  if (
    !actor ||
    (actor.role !== "Workspace Admin" &&
      actor.role !== "Manager" &&
      actor.role !== "Agent")
  ) {
    notFound();
  }

  const [{ tenantSlug }, includeInsights] = await Promise.all([
    params,
    // Free plan: first response and CSAT are Reports figures, so they are
    // left out of the read altogether, not just hidden.
    hasReportsAccess(actor.tenantId),
  ]);

  const data = await fetchHomeData({ includeInsights });

  return (
    <main className="w-full">
      <HomeDashboard
        data={data}
        tenantSlug={tenantSlug}
        includeInsights={includeInsights}
        canSeePlans={actor.role === "Workspace Admin"}
        canAddCustomer={actor.role === "Workspace Admin"}
      />
    </main>
  );
}
