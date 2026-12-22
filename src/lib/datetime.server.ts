import "server-only";

import { cache } from "react";

import { getShellIdentity } from "@/lib/identity";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  createDateFormatter,
  DEFAULT_DATE_SETTINGS,
  toDateSettings,
  type DateFormatter,
  type DateSettings,
} from "@/lib/datetime";

/**
 * A workspace's date settings, read once per request. Through the caller's
 * own client: a member can read their workspace's row (tenants_select). On a
 * failed read the dates still render, in the default format.
 */
export const getWorkspaceDateSettings = cache(async function (
  tenantId: string,
): Promise<DateSettings> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("tenants")
    .select("locale, time_zone")
    .eq("id", tenantId)
    .maybeSingle();

  if (error || !data) {
    if (error) {
      console.error(
        "[datetime] workspace settings lookup failed:",
        error.message,
      );
    }
    return DEFAULT_DATE_SETTINGS;
  }

  return toDateSettings(data.locale, data.time_zone);
});

/** The formatter for server code that writes dates for one workspace. */
export async function getWorkspaceDateFormat(
  tenantId: string,
): Promise<DateFormatter> {
  return createDateFormatter(await getWorkspaceDateSettings(tenantId));
}

/**
 * The formatter for a staff page's server components. From the shell's
 * identity, which the staff layout has already loaded this request.
 */
export async function getStaffDateFormat(
  tenantSlug: string,
): Promise<DateFormatter> {
  const identity = await getShellIdentity(tenantSlug);
  return createDateFormatter(identity?.org.dateSettings);
}
