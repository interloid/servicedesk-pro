"use server";

import { revalidatePath } from "next/cache";

import { TENANT_ROUTES, tenantPath } from "@/lib/tenancy";

import {
  updateWorkspaceGeneral,
  WorkspaceSettingsError,
} from "./services/workspace-settings.service";
import {
  updateWorkspaceGeneralSchema,
  type WorkspaceGeneralResult,
} from "./workspace-settings";

export async function updateWorkspaceGeneralAction(
  slug: string,
  values: unknown,
): Promise<WorkspaceGeneralResult> {
  const parsed = updateWorkspaceGeneralSchema.safeParse(values);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Check the form.",
    };
  }

  try {
    const data = await updateWorkspaceGeneral(parsed.data);
    // Every staff and portal page writes dates with these settings.
    revalidatePath(tenantPath(slug, "/"), "layout");
    revalidatePath(tenantPath(slug, TENANT_ROUTES.SETTINGS.GENERAL));
    return { ok: true, data };
  } catch (error) {
    if (error instanceof WorkspaceSettingsError) {
      return { ok: false, message: error.message };
    }
    console.error("[workspace-settings] save failed", error);
    return { ok: false, message: "Couldn't save your settings. Try again." };
  }
}
