import "server-only";

import { getActorOrNull } from "@/features/team/services/team.service";
import { toDateSettings } from "@/lib/datetime";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import type {
  TimeZoneOption,
  UpdateWorkspaceGeneralValues,
  WorkspaceGeneral,
} from "../workspace-settings";

export class WorkspaceSettingsError extends Error {}

/** Only a Workspace Admin changes how the whole workspace writes dates. */
export async function canEditWorkspaceGeneral(): Promise<boolean> {
  const actor = await getActorOrNull();
  return actor?.role === "Workspace Admin";
}

export async function getWorkspaceGeneral(): Promise<WorkspaceGeneral | null> {
  const actor = await getActorOrNull();
  if (!actor) return null;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("tenants")
    .select("name, locale, time_zone")
    .eq("id", actor.tenantId)
    .maybeSingle();

  if (error) {
    console.error("[workspace-settings] load failed:", error.message);
    throw new WorkspaceSettingsError("Couldn't load your workspace settings.");
  }
  if (!data) return null;

  const settings = toDateSettings(data.locale, data.time_zone);
  return { name: data.name, ...settings };
}

export async function listTimeZones(): Promise<TimeZoneOption[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("timezones")
    .select("code, display_name")
    .order("display_name", { ascending: true });

  if (error) {
    console.error("[workspace-settings] time zones failed:", error.message);
    throw new WorkspaceSettingsError("Couldn't load the time zones.");
  }
  return (data ?? []).map((z) => ({ code: z.code, name: z.display_name }));
}

/**
 * Saves the workspace's date format and time zone. Through the admin's own
 * client: tenants_update lets a Workspace Admin write their workspace's row,
 * and nobody else's.
 */
export async function updateWorkspaceGeneral(
  values: UpdateWorkspaceGeneralValues,
): Promise<WorkspaceGeneral> {
  const actor = await getActorOrNull();
  if (!actor) throw new WorkspaceSettingsError("Sign in to do that.");
  if (actor.role !== "Workspace Admin") {
    throw new WorkspaceSettingsError(
      "Only a Workspace Admin can change these settings.",
    );
  }

  const zones = await listTimeZones();
  if (!zones.some((z) => z.code === values.timeZone)) {
    throw new WorkspaceSettingsError("Choose a time zone from the list.");
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("tenants")
    .update({ locale: values.locale, time_zone: values.timeZone })
    .eq("id", actor.tenantId)
    .select("name, locale, time_zone")
    .maybeSingle();

  if (error || !data) {
    if (error) {
      console.error("[workspace-settings] save failed:", error.message);
    }
    throw new WorkspaceSettingsError("Couldn't save your settings. Try again.");
  }

  return { name: data.name, ...toDateSettings(data.locale, data.time_zone) };
}
