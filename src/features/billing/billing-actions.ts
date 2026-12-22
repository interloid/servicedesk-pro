"use server";

import { revalidatePath } from "next/cache";
import {
  abortPlanSwitch,
  activateTenantSubscription,
  cancelSubscription,
  captureOrderPayment,
  changeTenantPlan,
  getDemoPlanChangeResult,
  resumeUpgradeApproval,
  type AbortPlanSwitchOptions,
} from "./services/billing.service";
import {
  canManageTenantBilling,
  getTenantIdBySlug,
} from "@/features/tenancy/services/tenant-resolver";
import { DEMO_DISABLED_MESSAGE, isDemoMode } from "@/lib/demo-mode";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { userErrorMessage } from "@/lib/user-error";

export async function changeTenantPlanAction(
  tenantSlug: string,
  newPlan: string,
) {
  try {
    const result = await changeTenantPlan(tenantSlug, newPlan);

    if (!result.success) {
      return {
        success: false,
        error: result.error ?? "Failed to change plan",
      };
    }

    revalidatePath(`/${tenantSlug}/account/billing`);
    revalidatePath(`/${tenantSlug}/account/plans`);
    return {
      success: true,
      error: null,
      subscriptionId: result.subscriptionId,
      approvalUrl: result.approvalUrl,
      scheduled: result.scheduled ?? false,
      effectiveAt: result.effectiveAt ?? null,
      invoice: result.invoice ?? false,
      amountDue: result.amountDue ?? null,
    };
  } catch (error) {
    const message = userErrorMessage(error, "Failed to change plan");
    return { success: false, error: message };
  }
}

export async function abortPlanSwitchAction(
  tenantSlug: string,
  options?: AbortPlanSwitchOptions,
) {
  try {
    const result = await abortPlanSwitch(tenantSlug, options);
    revalidatePath(`/${tenantSlug}/account/plans`);
    revalidatePath(`/${tenantSlug}/account/billing`);
    return result;
  } catch (error) {
    console.error("abortPlanSwitchAction error:", error);
    return {
      success: false,
      error: userErrorMessage(error, "Failed to restore your plan."),
    };
  }
}

export async function cancelSubscriptionAction(
  tenantSlug: string,
  reason?: string,
) {
  try {
    const result = await cancelSubscription(tenantSlug, reason);
    revalidatePath(`/${tenantSlug}/account/billing`);
    revalidatePath(`/${tenantSlug}/account/plans`);
    return result;
  } catch (error) {
    console.error("cancelSubscriptionAction error:", error);
    return {
      success: false,
      error: userErrorMessage(error, "Failed to cancel subscription."),
    };
  }
}

export async function confirmOrderPaymentAction(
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
  if (!orderId) {
    return {
      success: false,
      error: "Order ID is required.",
    };
  }

  try {
    const result = await captureOrderPayment(tenantSlug, orderId);
    revalidatePath(`/${tenantSlug}/account/billing`);
    revalidatePath(`/${tenantSlug}/account/plans`);
    return result;
  } catch (error) {
    return {
      success: false,
      error: userErrorMessage(error, "Failed to activate plan"),
    };
  }
}

export async function resumeUpgradeApprovalAction(tenantSlug: string): Promise<{
  success: boolean;
  error?: string;
  planName?: string;
  approvalUrl?: string | null;
}> {
  try {
    const result = await resumeUpgradeApproval(tenantSlug);
    revalidatePath(`/${tenantSlug}/account/billing`);
    return result;
  } catch (error) {
    return {
      success: false,
      error: userErrorMessage(
        error,
        "Failed to resume the upgrade confirmation",
      ),
    };
  }
}

export async function confirmSubscriptionActivationAction(
  tenantSlug: string,
  subscriptionId: string,
): Promise<{
  success: boolean;
  error?: string;
  planName?: string;
  scheduled?: boolean;
  effectiveAt?: string | null;
}> {
  try {
    const result = await activateTenantSubscription(tenantSlug, subscriptionId);
    revalidatePath(`/${tenantSlug}/account/billing`);
    revalidatePath(`/${tenantSlug}/account/plans`);
    return result;
  } catch (error) {
    return {
      success: false,
      error: userErrorMessage(error, "Failed to activate plan"),
    };
  }
}

export async function updatePaymentMethodAction(tenantSlug: string): Promise<{
  success: boolean;
  error?: string;
  manageUrl?: string | null;
  paymentMethod?: {
    type: "card" | "paypal";
    brand: string | null;
    last4: string | null;
    expiryMonth: number | null;
    expiryYear: number | null;
    email: string | null;
  } | null;
}> {
  try {
    const supabase = await createSupabaseServerClient();

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return { success: false, error: "Unauthorized" };
    }
    const tenantId = await getTenantIdBySlug(tenantSlug);

    if (!tenantId) {
      return { success: false, error: "Workspace not found." };
    }

    if (!(await canManageTenantBilling(user.id, tenantId))) {
      return {
        success: false,
        error:
          "You don't have permission to manage billing for this workspace.",
      };
    }

    // A demo workspace has no real PayPal agreement behind it.
    if (isDemoMode()) {
      return { success: false, error: DEMO_DISABLED_MESSAGE };
    }

    const { data, error } = await supabase.functions.invoke(
      "update-payment-method",
      { body: { tenantSlug } },
    );

    if (error) {
      let message: string | undefined;

      try {
        const body = (await error.context?.json()) as
          { message?: string } | undefined;
        message = body?.message;
      } catch {
        message = undefined;
      }

      console.error("updatePaymentMethodAction failed:", message ?? error);
      return {
        success: false,
        error: message ?? "Failed to update payment method",
      };
    }

    if (!data?.success) {
      return {
        success: false,
        error: data?.message ?? "Failed to update payment method",
      };
    }

    revalidatePath(`/${tenantSlug}/account/billing`);

    return {
      success: true,
      manageUrl: data.manageUrl ?? null,
      paymentMethod: data.paymentMethod ?? null,
    };
  } catch (error) {
    console.error("updatePaymentMethodAction error:", error);
    return {
      success: false,
      error: userErrorMessage(error, "Failed to update payment method"),
    };
  }
}

/** The success page's confirmation for a demo plan change (no PayPal). */
export async function confirmDemoPlanChangeAction(tenantSlug: string): Promise<{
  success: boolean;
  error?: string;
  planName?: string;
  // Same shape as the real confirmations, which the success page reads.
  scheduled?: boolean;
  effectiveAt?: string | null;
}> {
  const result = await getDemoPlanChangeResult(tenantSlug);
  revalidatePath(`/${tenantSlug}/account/billing`);
  revalidatePath(`/${tenantSlug}/account/plans`);
  return result;
}
