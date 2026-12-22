import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const mocks = vi.hoisted(() => ({
  env: { DEMO_MODE: false },
  invoke: vi.fn(),
  adminRpc: vi.fn(),
}));

vi.mock("@/config/server-env", () => ({ serverEnv: mocks.env }));

/** A query that answers every lookup with one row good enough for each. */
const row = {
  id: "plan-pro",
  name: "Pro",
  role: "tenant_admin",
  status: "active",
  price_amount: 49,
  billing_interval: "month",
  seat_limit: 10,
  is_active: true,
};
function query() {
  const result = { data: row, error: null };
  const chain: Record<string, unknown> = {};
  for (const name of ["select", "eq", "in", "is", "limit", "order"]) {
    chain[name] = () => chain;
  }
  chain.maybeSingle = async () =>
    // The current subscription has no plan_id, so any plan is a change.
    result;
  chain.single = chain.maybeSingle;
  return chain;
}

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: "user-1" } }, error: null }),
    },
    from: query,
    rpc: async () => ({ data: true, error: null }),
    functions: { invoke: mocks.invoke },
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({ from: query, rpc: mocks.adminRpc }),
}));

import { DEMO_DISABLED_MESSAGE } from "@/lib/demo-mode";

import { updatePaymentMethodAction } from "../billing-actions";
import {
  cancelSubscription,
  changeTenantPlan,
  getDemoPlanChangeResult,
} from "./billing.service";

const APPROVE_URL =
  "https://www.sandbox.paypal.com/webapps/billing/subscriptions?ba_token=BA-1";

describe("plan changes and demo mode", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.invoke.mockResolvedValue({
      data: {
        success: true,
        subscriptionId: "I-REAL",
        approvalUrl: APPROVE_URL,
      },
      error: null,
    });
    mocks.adminRpc.mockResolvedValue({ data: true, error: null });
  });

  it("goes to PayPal when demo mode is off", async () => {
    mocks.env.DEMO_MODE = false;

    const result = await changeTenantPlan("acme", "pro", "plan-pro");

    expect(mocks.invoke).toHaveBeenCalledExactlyOnceWith("subscription", {
      body: { tenantSlug: "acme", planId: "plan-pro" },
    });
    expect(mocks.adminRpc).not.toHaveBeenCalled();
    expect(result).toMatchObject({ success: true, approvalUrl: APPROVE_URL });
  });

  it("never confirms a demo plan change when demo mode is off", async () => {
    mocks.env.DEMO_MODE = false;
    expect((await getDemoPlanChangeResult("acme")).success).toBe(false);
  });

  it("changes the plan without PayPal when demo mode is on", async () => {
    mocks.env.DEMO_MODE = true;

    const result = await changeTenantPlan("acme", "pro", "plan-pro");

    expect(mocks.invoke).not.toHaveBeenCalled();
    expect(mocks.adminRpc).toHaveBeenCalledWith(
      "apply_subscription_plan",
      expect.objectContaining({ p_plan_id: "plan-pro" }),
    );
    expect(result.approvalUrl).toBe("/acme/payment/success?demo=1");
  });

  it("cancels and updates the payment method at PayPal only outside demo mode", async () => {
    mocks.env.DEMO_MODE = true;
    const refused = { success: false, error: DEMO_DISABLED_MESSAGE };
    expect(await cancelSubscription("acme")).toEqual(refused);
    expect(await updatePaymentMethodAction("acme")).toEqual(refused);
    expect(mocks.invoke).not.toHaveBeenCalled();

    mocks.env.DEMO_MODE = false;
    expect((await cancelSubscription("acme")).success).toBe(true);
    expect((await updatePaymentMethodAction("acme")).success).toBe(true);
    expect(mocks.invoke.mock.calls.map(([name]) => name)).toEqual([
      "subscription",
      "update-payment-method",
    ]);
  });
});
