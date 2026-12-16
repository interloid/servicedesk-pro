import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { GeneralSettingsForm } from "@/features/workspace-settings/components/general-settings-form";
import {
  canEditWorkspaceGeneral,
  getWorkspaceGeneral,
  listTimeZones,
} from "@/features/workspace-settings/services/workspace-settings.service";

export const metadata: Metadata = {
  title: "General settings",
};

export default async function GeneralSettingsPage({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const [{ tenantSlug }, general, timeZones, canEdit] = await Promise.all([
    params,
    getWorkspaceGeneral(),
    listTimeZones(),
    canEditWorkspaceGeneral(),
  ]);

  if (!general) notFound();

  return (
    <GeneralSettingsForm
      tenantSlug={tenantSlug}
      initial={general}
      timeZones={timeZones}
      canEdit={canEdit}
    />
  );
}
