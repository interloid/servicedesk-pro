import type { Metadata } from "next";

import { DateFormatProvider } from "@/components/shared/date-format-provider";
import { getPortalTenant } from "@/features/portal/services/portal.service";
import { DEFAULT_DATE_SETTINGS } from "@/lib/datetime";

export const metadata: Metadata = {
  title: "Payment confirmed",
  robots: { index: false, follow: false },
};

export default async function Layout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await params;
  // Outside the staff layout, so the workspace's date settings come from here.
  const tenant = await getPortalTenant(tenantSlug);

  return (
    <DateFormatProvider
      settings={tenant?.dateSettings ?? DEFAULT_DATE_SETTINGS}
    >
      {children}
    </DateFormatProvider>
  );
}
