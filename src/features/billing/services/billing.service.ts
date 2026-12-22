import "server-only";

import { DbPlan, FormattedFeature, FormattedPlan } from "../types";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  canManageTenantBilling,
  getTenantIdBySlug,
} from "@/features/tenancy/services/tenant-resolver";
import { userErrorMessage } from "@/lib/user-error";
import { DEMO_DISABLED_MESSAGE, isDemoMode } from "@/lib/demo-mode";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/uuid";

function formatFeatureLabel(key: string): string {
  let label = key.replace(/_/g, " ");
  label = label
    .replace(/\bsla\b/gi, "SLA")
    .replace(/\bai\b/gi, "AI")
    .replace(/\bapi\b/gi, "API")
    .replace(/\bdb\b/gi, "DB");
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function unlimitedOr(value: number | null | undefined): string {
  return value == null || value >= 999999 ? "Unlimited" : `${value}`;
}

export function formatPlan(plan: DbPlan): FormattedPlan {
  const rawFeatures =
    typeof plan.features_json === "string"
      ? JSON.parse(plan.features_json)
      : plan.features_json || {};

  const features: FormattedFeature[] = [];

  Object.entries(rawFeatures).forEach(([key, val]) => {
    if (typeof val === "boolean") {
      if (val) {
        features.push({
          label: formatFeatureLabel(key),
          value: true,
        });
      }
    } else if (typeof val === "number") {
      features.push({
        label: formatFeatureLabel(key),
        value: val === -1 ? "Unlimited" : `${val}`,
      });
    } else if (typeof val === "string") {
      features.push({
        label: formatFeatureLabel(key),
        value: val,
      });
    }
  });

  const interval = plan.billing_interval === "year" ? "year" : "month";
  const chargeNum = parseFloat(plan.price_amount ?? plan.price_month);
  const monthlyNum = parseFloat(plan.price_month);
  const seatLimit = plan.seat_limit;
  const storageMb = plan.storage_limit_mb ?? 0;

  return {
    id: plan.id,
    code: plan.code,
    name: plan.name,
    tier: plan.tier ?? plan.name.toLowerCase(),
    interval,
    price: `$${
      chargeNum === 0
        ? "0"
        : Number.isInteger(chargeNum)
          ? chargeNum.toFixed(0)
          : chargeNum.toFixed(2)
    }`,
    priceValue: Number.isFinite(monthlyNum) ? monthlyNum : 0,
    chargeValue: Number.isFinite(chargeNum) ? chargeNum : 0,
    priceSuffix: interval === "year" ? "/year" : "/month",
    description: describePlan(plan.tier ?? plan.name, plan.description),
    seatLimit,
    seatLimitText: unlimitedOr(seatLimit),
    ticketLimitText: unlimitedOr(plan.ticket_limit),
    storageLimitText: `${(storageMb / 1024).toFixed(storageMb > 0 && storageMb % 1024 !== 0 ? 1 : 0)} GB`,
    features,
  };
}

// A plan's tagline: its own description, or a per-tier default for rows that
// never had one written. Shared by the plans page and the billing dashboard.
export function describePlan(
  name: string,
  description?: string | null,
): string {
  return (
    description ||
    (name.toLowerCase() === "free"
      ? "For small teams getting started with help desk essentials."
      : name.toLowerCase() === "pro"
        ? "For growing teams that need SLA policies, shared views, and reporting."
        : "Advanced governance, AI automation, and scale for larger teams.")
  );
}

export async function getPlans(): Promise<FormattedPlan[]> {
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("plans")
    .select("*")
    .eq("is_active", true)
    // By tier first, then monthly before annual: the cards read cheapest
    // tier first whichever interval is shown.
    .order("sort_order", { ascending: true })
    .order("price_month", { ascending: true })
    .order("billing_interval", { ascending: true });

  if (error || !data) {
    return [];
  }

  return data.map((plan) => formatPlan(plan as DbPlan));
}

export async function getTenantPlan(tenantSlug: string): Promise<string> {
  const supabase = await createSupabaseServerClient();
  const sanitizedSlug = (tenantSlug || "").trim();
  const tenantId = await getTenantIdBySlug(sanitizedSlug);
  const { data: tenant, error: tenantError } = await supabase
    .from("tenants")
    .select("plan_id")
    .eq("id", tenantId)
    .single();
  if (tenantError || !tenant?.plan_id) return "";

  const { data: plan } = await supabase
    .from("plans")
    .select("code, id,name")
    .eq("id", tenant.plan_id)
    .single();
  return plan?.code || tenant.plan_id;
}

export type PlanChangeResult = {
  success: boolean;
  error?: string;
  subscriptionId?: string | null;
  approvalUrl?: string | null;
  // Set when the change was recorded but does not take effect until the paid
  // period ends, so the UI can say so instead of implying it already applied.
  scheduled?: boolean;
  effectiveAt?: string | null;
  // For upgrades: use PayPal Invoice instead of subscription
  invoice?: boolean;
  /** Charged once, today: the difference between the plans. */
  amountDue?: number | null;
};

export async function changeTenantPlan(
  tenantSlug: string,
  newPlanCode: string,
  newPlanId?: string,
): Promise<PlanChangeResult> {
  try {
    const supabase = await createSupabaseServerClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error: "Unauthorized",
      };
    }

    const tenantId = await getTenantIdBySlug(tenantSlug);

    if (!tenantId) {
      return { success: false, error: "Workspace not found" };
    }

    const canManage = await canManageTenantBilling(user.id, tenantId);

    if (!canManage) {
      return {
        success: false,
        error: "You don't have billing permissions for this workspace.",
      };
    }

    // A demo site takes no payment: the plan changes at once and the buyer
    // is sent straight to the success page, as if PayPal had approved it.
    if (isDemoMode()) {
      return await applyDemoPlanChange(
        tenantSlug,
        tenantId,
        newPlanId ?? newPlanCode,
      );
    }

    const { data, error } = await supabase.functions.invoke("subscription", {
      body: {
        tenantSlug,
        planId: newPlanId ?? newPlanCode,
      },
    });

    if (error) {
      console.error("Create subscription error:", error);

      let errorBody: { message?: string; error?: string } | null = null;

      try {
        errorBody = (await error.context?.json()) as {
          message?: string;
          error?: string;
        } | null;
      } catch {
        // Ignore response parsing error
      }

      console.error("Edge Function response:", errorBody);

      return {
        success: false,
        error:
          errorBody?.message ??
          errorBody?.error ??
          "Failed to create subscription.",
      };
    }

    if (!data?.success) {
      return {
        success: false,
        error: data?.message ?? "Failed to create subscription.",
      };
    }

    return {
      success: true,
      subscriptionId: data.subscriptionId ?? null,
      approvalUrl: data.approvalUrl ?? null,
      scheduled: data.scheduled ?? false,
      effectiveAt: data.effectiveAt ?? null,
      invoice: data.invoice ?? false,
      amountDue: data.amountDue ?? null,
    };
  } catch (error) {
    console.error("changeTenantPlan error:", error);

    return {
      success: false,
      error: userErrorMessage(error, "Something went wrong."),
    };
  }
}

/**
 * The demo's stand-in for checkout (DEMO_MODE=true): writes the plan through
 * apply_subscription_plan, the same call a real activation ends with, so
 * subscriptions and tenants change together. Applied now in either direction,
 * with a fresh period from today (none on a free plan), and the PayPal
 * agreement id cleared, since there is none behind it. The seeded data is
 * rebuilt on the demo reset schedule, which puts the plan back.
 */
async function applyDemoPlanChange(
  tenantSlug: string,
  tenantId: string,
  planRef: string,
): Promise<PlanChangeResult> {
  const admin = createSupabaseAdminClient();

  const { data: plan, error: planError } = await admin
    .from("plans")
    .select("id, name, price_amount, billing_interval, seat_limit, is_active")
    .eq(isUuid(planRef) ? "id" : "code", planRef)
    .maybeSingle();

  if (planError) {
    console.error("[billing] demo plan lookup failed:", planError.message);
    return { success: false, error: "We couldn't change the plan right now." };
  }

  if (!plan || !plan.is_active) {
    return { success: false, error: "That plan isn't available." };
  }

  const { data: current } = await admin
    .from("subscriptions")
    .select("plan_id")
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (current?.plan_id === plan.id) {
    return { success: false, error: `You're already on ${plan.name}.` };
  }

  const free = Number(plan.price_amount) === 0;
  const start = new Date();
  const end = new Date(start);
  if (plan.billing_interval === "year") end.setFullYear(end.getFullYear() + 1);
  else end.setMonth(end.getMonth() + 1);

  const { data: applied, error } = await admin.rpc("apply_subscription_plan", {
    p_tenant_id: tenantId,
    p_plan_id: plan.id,
    p_status: "active",
    p_seats: plan.seat_limit,
    p_current_period_start: start.toISOString(),
    p_current_period_end: free ? undefined : end.toISOString(),
    p_clear_period_end: free,
    p_clear_paypal_subscription_id: true,
  });

  if (error || !applied) {
    console.error(
      "[billing] demo plan change failed:",
      error?.message ?? "no subscription row",
    );
    return { success: false, error: "We couldn't change the plan right now." };
  }

  return {
    success: true,
    approvalUrl: `/${encodeURIComponent(tenantSlug)}/payment/success?demo=1`,
  };
}

/**
 * What the success page shows after a demo plan change: the plan the
 * workspace is on now. Refuses outside demo mode, so the page can't be made
 * to claim a payment on a real site.
 */
export async function getDemoPlanChangeResult(
  tenantSlug: string,
): Promise<{ success: boolean; planName?: string; error?: string }> {
  if (!isDemoMode()) {
    return { success: false, error: "Could not verify your payment." };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const tenantId = await getTenantIdBySlug(tenantSlug);

  if (
    !user ||
    !tenantId ||
    !(await canManageTenantBilling(user.id, tenantId))
  ) {
    return { success: false, error: "Could not verify your payment." };
  }

  const { data } = await createSupabaseAdminClient()
    .from("tenants")
    .select("plans!tenants_plan_id_fkey(name)")
    .eq("id", tenantId)
    .maybeSingle();

  const planName = (data?.plans as { name?: string } | null)?.name;

  return { success: true, planName: planName ?? "your new plan" };
}

/**
 * What /payment/cancel passes: the ids PayPal appended to the cancel URL. With
 * `checkoutOnly`, only the pending checkout those ids identify is dropped and
 * a scheduled cancellation or downgrade is never touched.
 */
export type AbortPlanSwitchOptions = {
  checkoutOnly: true;
  token?: string | null;
  baToken?: string | null;
  paypalSubscriptionId?: string | null;
};

export async function abortPlanSwitch(
  tenantSlug: string,
  options?: AbortPlanSwitchOptions,
): Promise<{
  success: boolean;
  restored?: boolean;
  planName?: string;
  /** Set when PayPal wants the buyer to confirm putting the plan back. */
  approvalUrl?: string | null;
  error?: string;
}> {
  try {
    const supabase = await createSupabaseServerClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Unauthorized" };
    }

    const tenantId = await getTenantIdBySlug(tenantSlug);

    if (!tenantId) {
      return { success: false, error: "Workspace not found" };
    }

    const canManage = await canManageTenantBilling(user.id, tenantId);

    if (!canManage) {
      return {
        success: false,
        error: "You don't have billing permissions for this workspace.",
      };
    }

    const { data, error } = await supabase.functions.invoke("subscription", {
      body: {
        action: "abort",
        tenantSlug,
        ...(options?.checkoutOnly === true
          ? {
              checkoutOnly: true,
              token: options.token ?? null,
              baToken: options.baToken ?? null,
              paypalSubscriptionId: options.paypalSubscriptionId ?? null,
            }
          : {}),
      },
    });

    if (error) {
      console.error("Abort subscription error:", error);

      let errorBody: { message?: string; error?: string } | null = null;

      try {
        errorBody = (await error.context?.json()) as {
          message?: string;
          error?: string;
        } | null;
      } catch {
        // Ignore response parsing error
      }

      return {
        success: false,
        error:
          errorBody?.message ??
          errorBody?.error ??
          "Failed to restore your plan.",
      };
    }

    if (!data?.success) {
      return {
        success: false,
        error: data?.message ?? "Failed to restore your plan.",
      };
    }

    return {
      success: true,
      restored: data?.restored ?? false,
      planName: data?.planName ?? undefined,
      approvalUrl: data?.approvalUrl ?? null,
    };
  } catch (error) {
    console.error("abortPlanSwitch error:", error);

    return {
      success: false,
      error: userErrorMessage(error, "Something went wrong."),
    };
  }
}

/**
 * Fetches a fresh PayPal approve link for an upgrade whose difference is paid
 * but whose new monthly rate the buyer never confirmed. Charges nothing.
 */
export async function resumeUpgradeApproval(tenantSlug: string): Promise<{
  success: boolean;
  error?: string;
  planName?: string;
  approvalUrl?: string | null;
}> {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized" };
  }

  const tenantId = await getTenantIdBySlug(tenantSlug);

  if (!tenantId) {
    return { success: false, error: "Workspace not found." };
  }

  if (!(await canManageTenantBilling(user.id, tenantId))) {
    return {
      success: false,
      error: "You don't have permission to manage billing for this workspace.",
    };
  }

  try {
    const { data, error } = await supabase.functions.invoke("subscription", {
      body: {
        action: "resume-approval",
        tenantSlug,
      },
    });

    if (error) {
      console.error("Resume upgrade approval error:", error);

      let errorBody: { message?: string; error?: string } | null = null;

      try {
        errorBody = (await error.context?.json()) as {
          message?: string;
          error?: string;
        } | null;
      } catch {
        // Ignore response parsing error
      }

      return {
        success: false,
        error:
          errorBody?.message ?? errorBody?.error ?? "Could not reach PayPal.",
      };
    }

    if (!data?.success) {
      return {
        success: false,
        error: data?.message ?? "Could not reach PayPal.",
      };
    }

    return {
      success: true,
      planName: data?.planName ?? undefined,
      approvalUrl: data?.approvalUrl ?? null,
    };
  } catch (error) {
    console.error("resumeUpgradeApproval error:", error);

    return {
      success: false,
      error: userErrorMessage(error, "Something went wrong."),
    };
  }
}

export async function captureOrderPayment(
  tenantSlug: string,
  orderId: string,
): Promise<{
  success: boolean;
  error?: string;
  planName?: string;
  subscriptionId?: string | null;
  approvalUrl?: string | null;
  nextBilling?: number;
}> {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized" };
  }

  const tenantId = await getTenantIdBySlug(tenantSlug);

  if (!tenantId) {
    return { success: false, error: "Workspace not found." };
  }

  if (!(await canManageTenantBilling(user.id, tenantId))) {
    return {
      success: false,
      error: "You don't have permission to manage billing for this workspace.",
    };
  }

  if (!orderId) {
    return { success: false, error: "Order ID is required." };
  }

  try {
    const { data, error } = await supabase.functions.invoke("subscription", {
      body: {
        action: "capture-order",
        tenantSlug,
        subscriptionId: orderId,
      },
    });

    if (error) {
      console.error("Order capture error:", error);

      let errorBody: { message?: string; error?: string } | null = null;

      try {
        errorBody = (await error.context?.json()) as {
          message?: string;
          error?: string;
        } | null;
      } catch {
        // Ignore response parsing error
      }

      return {
        success: false,
        error:
          errorBody?.message ??
          errorBody?.error ??
          "Failed to capture payment.",
      };
    }

    if (!data?.success) {
      return {
        success: false,
        error: data?.message ?? "Failed to capture payment.",
      };
    }

    return {
      success: true,
      planName: data?.planName ?? undefined,
      subscriptionId: data?.subscriptionId ?? null,
      approvalUrl: data?.approvalUrl ?? null,
      nextBilling:
        typeof data?.nextBilling === "number" ? data.nextBilling : undefined,
    };
  } catch (error) {
    console.error("captureOrderPayment error:", error);

    return {
      success: false,
      error: userErrorMessage(error, "Something went wrong."),
    };
  }
}

export async function activateTenantSubscription(
  tenantSlug: string,
  subscriptionId: string,
): Promise<{
  success: boolean;
  error?: string;
  planName?: string;
  scheduled?: boolean;
  effectiveAt?: string | null;
}> {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized" };
  }

  const tenantId = await getTenantIdBySlug(tenantSlug);

  if (!tenantId) {
    return { success: false, error: "Workspace not found." };
  }

  if (!(await canManageTenantBilling(user.id, tenantId))) {
    return {
      success: false,
      error: "You don't have permission to manage billing for this workspace.",
    };
  }

  try {
    const { data, error } = await supabase.functions.invoke("subscription", {
      body: {
        action: "activate",
        tenantSlug,
        subscriptionId,
      },
    });

    if (error) {
      console.error("Subscription activation error:", error);

      let errorBody: { message?: string; error?: string } | null = null;

      try {
        errorBody = (await error.context?.json()) as {
          message?: string;
          error?: string;
        } | null;
      } catch {
        // Ignore response parsing error
      }

      return {
        success: false,
        error:
          errorBody?.message ??
          errorBody?.error ??
          "Failed to activate subscription.",
      };
    }

    if (!data?.success) {
      return {
        success: false,
        error: data?.message ?? "Failed to activate subscription.",
      };
    }

    return {
      success: true,
      planName: data?.planName ?? undefined,
      scheduled: data?.scheduled ?? false,
      effectiveAt: data?.effectiveAt ?? null,
    };
  } catch (error) {
    console.error("activateTenantSubscription error:", error);

    return {
      success: false,
      error: userErrorMessage(error, "Something went wrong."),
    };
  }
}

export type CancelResult = {
  success: boolean;
  error?: string;
  scheduled?: boolean;
  effectiveAt?: string | null;
};

export async function cancelSubscription(
  tenantSlug: string,
  reason?: string,
): Promise<CancelResult> {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized" };
  }

  const tenantId = await getTenantIdBySlug(tenantSlug);

  if (!tenantId) {
    return { success: false, error: "Workspace not found" };
  }

  const canManage = await canManageTenantBilling(user.id, tenantId);

  if (!canManage) {
    return {
      success: false,
      error: "You don't have billing permissions for this workspace.",
    };
  }

  // A demo workspace has no real PayPal agreement to cancel.
  if (isDemoMode()) {
    return { success: false, error: DEMO_DISABLED_MESSAGE };
  }

  try {
    const { data, error } = await supabase.functions.invoke("subscription", {
      body: {
        action: "cancel",
        tenantSlug,
        reason,
      },
    });

    if (error) {
      console.error("Cancel subscription error:", error);

      let errorBody: { message?: string; error?: string } | null = null;

      try {
        errorBody = (await error.context?.json()) as {
          message?: string;
          error?: string;
        } | null;
      } catch {
        // Ignore response parsing error
      }

      return {
        success: false,
        error:
          errorBody?.message ??
          errorBody?.error ??
          "Failed to cancel subscription.",
      };
    }

    if (!data?.success) {
      return {
        success: false,
        error: data?.message ?? "Failed to cancel subscription.",
      };
    }

    return {
      success: true,
      scheduled: data.scheduled ?? false,
      effectiveAt: data.effectiveAt ?? null,
    };
  } catch (error) {
    console.error("cancelSubscription error:", error);

    return {
      success: false,
      error: userErrorMessage(error, "Something went wrong."),
    };
  }
}
