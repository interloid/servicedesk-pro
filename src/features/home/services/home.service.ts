import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { parseHomeDashboard } from "../lib/home-data";
import type { HomeData } from "../types/home.types";

/**
 * Everything the staff home screen shows, in one call to home_dashboard,
 * which aggregates in SQL rather than reading every ticket into the app
 * (audit PERF-06). The tenant and the "my tickets" owner come from the
 * caller's session inside the function, so there is nothing here to scope.
 *
 * `includeInsights` is false on the Free plan: first response and CSAT are
 * Reports figures, so they are neither computed nor sent.
 */
export async function fetchHomeData({
  includeInsights,
}: {
  includeInsights: boolean;
}): Promise<HomeData> {
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase.rpc("home_dashboard", {
    p_include_insights: includeInsights,
  });

  // Thrown, not logged: zeros here would read as a quiet day.
  if (error) {
    const hint =
      error.code === "PGRST202"
        ? " Apply migration 20261215120000_home_dashboard."
        : "";
    throw new Error(`[home] home_dashboard failed: ${error.message}.${hint}`);
  }

  return parseHomeDashboard(data);
}
