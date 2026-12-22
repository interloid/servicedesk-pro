import "server-only";

import { cache } from "react";

import { getSessionUser } from "@/lib/session-user";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getTenantContext } from "@/features/tenancy/services/tenant-resolver";
import { ShellIdentity } from "@/types/shell-identity";
import { getTenantClaims } from "@/features/auth/claims";
import { STAFF_ROLES } from "@/features/team/types/team";
import { toDateSettings } from "@/lib/datetime";

// Cached per request: the layout and the pages under it can all ask.
export const getShellIdentity = cache(async function getShellIdentity(
  tenantSlug: string,
): Promise<ShellIdentity | null> {
  const supabase = await createSupabaseServerClient();

  const { user, error: userError } = await getSessionUser();

  if (userError || !user) {
    return null;
  }

  const claims = await getTenantClaims(supabase);

  if (!claims) {
    return null;
  }

  const { tenantId, tenantSlug: sessionTenantSlug } = claims;

  if (!tenantId || !sessionTenantSlug) {
    return null;
  }

  if (sessionTenantSlug !== tenantSlug) {
    return null;
  }

  // None of these reads depends on another, so they go out together rather
  // than as a chain of round-trips before the first byte.
  const [
    tenant,
    { data: liveMembership, error: liveMembershipError },
    { data: tenantData, error: tenantError },
    { data: subscription, error: subscriptionError },
    { count: memberCount, error: memberError },
    { data: profile },
  ] = await Promise.all([
    getTenantContext(),
    // The claims above live until the access token refreshes (up to an hour),
    // so on their own they let a removed or disabled member keep using the
    // app, and a demoted one keep their old role, until then. The live row
    // decides.
    supabase
      .from("memberships")
      .select("role")
      .eq("user_id", user.id)
      .eq("tenant_id", tenantId)
      .eq("status", "active")
      .maybeSingle<{ role: string }>(),
    supabase
      .from("tenants")
      .select("id, name, plan_id, locale, time_zone")
      .eq("id", tenantId)
      .single(),
    supabase
      .from("subscriptions")
      .select(
        `
          id,
          status,
          plan_id,
          seats
        `,
      )
      .eq("tenant_id", tenantId)
      .eq("status", "active")
      .maybeSingle(),
    supabase
      .from("memberships")
      .select("id", {
        count: "exact",
        head: true,
      })
      .eq("tenant_id", tenantId)
      // Seats are staff only, as on the Team page and in the seat trigger:
      // portal customers hold a membership too, but never a seat.
      .in("role", [...STAFF_ROLES])
      .eq("status", "active"),
    supabase
      .from("users")
      .select("full_name, avatar_url")
      .eq("id", user.id)
      .maybeSingle(),
  ]);

  if (tenant && tenant.id !== tenantId) {
    return null;
  }

  if (liveMembershipError) {
    console.error(
      "[identity] membership lookup failed:",
      liveMembershipError.message,
    );
    return null;
  }

  if (!liveMembership) {
    return null;
  }

  if (tenantError || !tenantData) {
    console.error(
      `[identity] tenant ${tenantId} lookup failed:`,
      tenantError?.message ?? "not found",
    );
    return null;
  }

  if (subscriptionError) {
    console.error(
      "[identity] subscription lookup failed:",
      subscriptionError.message,
    );
    return null;
  }

  let plan = null;

  if (subscription?.plan_id) {
    const { data: planData, error: planError } = await supabase
      .from("plans")
      .select("id, name, seat_limit, features_json")
      .eq("id", subscription.plan_id)
      .single();

    if (planError) {
      console.error("[identity] plan lookup failed:", planError.message);
    }

    plan = planData ?? null;
  }

  // No active subscription row yet (upgrade awaiting approval, agreement
  // between cancel and replacement, trialing tenant): fall back to the plan
  // assigned on the tenant row so the shell never advertises "Free plan" for
  // a tenant that actually owns a paid plan.
  if (!plan && tenantData?.plan_id) {
    const { data: tenantPlan, error: tenantPlanError } = await supabase
      .from("plans")
      .select("id, name, seat_limit, features_json")
      .eq("id", tenantData.plan_id)
      .single();

    if (tenantPlanError) {
      console.error(
        "[identity] tenant plan lookup failed:",
        tenantPlanError.message,
      );
    } else if (tenantPlan) {
      plan = tenantPlan;
    }
  }

  if (memberError) {
    console.error("[identity] member count failed:", memberError.message);
  }

  const planName = plan?.name ?? "Free";
  const seatLimit = subscription?.seats ?? plan?.seat_limit ?? 0;
  const seatsUsed = memberCount ?? 0;

  const planSummary =
    seatLimit > 0
      ? `${planName} plan · ${seatsUsed} of ${seatLimit} agent seats`
      : `${planName} plan · ${seatsUsed} agent seats`;

  const fullName =
    profile?.full_name?.trim() || user.user_metadata?.full_name?.trim() || "";

  const name = fullName || user.email?.trim() || "Unknown user";

  const initials = fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part: string) => part.charAt(0).toUpperCase())
    .join("");

  // The token's role can lag the live one; see TokenRoleSync.
  const tokenRoleStale = Boolean(
    liveMembership?.role && claims.tenantRole !== liveMembership.role,
  );

  return {
    org: {
      id: tenantData.id,
      name: tenantData.name,
      initial: tenantData.name.charAt(0).toUpperCase(),
      planSummary,
      planName,
      auditLogs:
        (plan?.features_json as Record<string, unknown> | null)?.audit_logs ===
        true,
      dateSettings: toDateSettings(tenantData.locale, tenantData.time_zone),
    },

    user: {
      tokenRoleStale,
      id: user.id,
      name,
      email: user.email ?? "",
      initials,
      avatarUrl: profile?.avatar_url ?? "",
      role: liveMembership.role,
      impersonatedBy: claims.impersonatedBy,
    },
  };
});
