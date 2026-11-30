// Platform console refunds: a platform admin gives money back for one paid
// invoice, in full or in part, and optionally ends the workspace's access.
//
// Called with the service role only (the console's server action), as
// `action: "platform-refund"`. The refund policy -- annual plans are not
// refunded on cancel -- is a customer-facing rule; this is the exception path
// support uses when a refund IS owed.
//
// Money safety:
//   * the amount is checked against what is left on the invoice, counting
//     refunds still in flight;
//   * the refunds row is written BEFORE PayPal is called, and its id is the
//     PayPal-Request-Id, so a retry of the same request can never refund twice;
//   * invoices.amount_refunded and the invoice status are kept by the
//     refunds_sync_invoice trigger, from the refunds rows, never incremented.

import { sendBillingNotice } from "../_shared/billing-notices.ts";
import { logBilling } from "../_shared/paypal-subscriptions.ts";
import {
  refundProblem,
  refundStateOf,
  type PayPalRefundState,
} from "../_shared/refund-rules.ts";

// deno-lint-ignore no-explicit-any
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the function's untyped admin client
type Admin = any;

export type RefundRequest = {
  tenantSlug: string;
  invoiceId: string;
  /** Null: everything that is left on the invoice. */
  amount: number | null;
  reason: string;
  endAccess: boolean;
  /** The platform admin issuing it, for the audit log. */
  actorId: string | null;
};

type Deps = {
  admin: Admin;
  baseUrl: string;
  getAccessToken: () => Promise<string>;
  /** Cancels the agreement now and drops the workspace to Free. */
  endAccess: (tenantSlug: string) => Promise<Response>;
};

type PayPalRefundResult = {
  ok: boolean;
  refundId: string | null;
  state: PayPalRefundState;
  issue: string | null;
  httpStatus: number;
};

async function paypalRefund(
  deps: Deps,
  params: {
    txnId: string;
    amount: number;
    currency: string;
    requestId: string;
    note: string;
    recurring: boolean;
  },
): Promise<PayPalRefundResult> {
  const headers = {
    Authorization: `Bearer ${await deps.getAccessToken()}`,
    "Content-Type": "application/json",
    Accept: "application/json",
    Prefer: "return=representation",
    "PayPal-Request-Id": params.requestId,
  };
  const value = params.amount.toFixed(2);

  // Orders API captures (one-time upgrades) and, for most accounts, the
  // transaction ids of subscription payments too.
  const v2 = await fetch(
    `${deps.baseUrl}/v2/payments/captures/${encodeURIComponent(params.txnId)}/refund`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        amount: { value, currency_code: params.currency },
        note_to_payer: params.note.slice(0, 255),
      }),
    },
  );
  const v2Data = (await v2.json().catch(() => ({}))) as Record<string, unknown>;

  if (v2.ok) {
    return {
      ok: true,
      refundId: (v2Data.id as string) ?? null,
      state: refundStateOf(v2Data.status),
      issue: null,
      httpStatus: v2.status,
    };
  }

  const v2Issue =
    ((v2Data.details as Array<{ issue?: string }> | undefined)?.[0]?.issue ??
      (v2Data.name as string | undefined)) ||
    null;

  // A subscription payment is a SALE: when the capture endpoint doesn't know
  // the id, the v1 sale refund does.
  if (
    params.recurring &&
    (v2.status === 404 || v2Issue === "INVALID_RESOURCE_ID")
  ) {
    const v1 = await fetch(
      `${deps.baseUrl}/v1/payments/sale/${encodeURIComponent(params.txnId)}/refund`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          amount: { total: value, currency: params.currency },
          description: params.note.slice(0, 255),
        }),
      },
    );
    const v1Data = (await v1.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;

    if (v1.ok) {
      return {
        ok: true,
        refundId: (v1Data.id as string) ?? null,
        state: refundStateOf(v1Data.state),
        issue: null,
        httpStatus: v1.status,
      };
    }

    return {
      ok: false,
      refundId: null,
      state: "failed",
      issue: (v1Data.name as string) ?? `HTTP ${v1.status}`,
      httpStatus: v1.status,
    };
  }

  return {
    ok: false,
    refundId: null,
    state: "failed",
    issue: v2Issue ?? `HTTP ${v2.status}`,
    httpStatus: v2.status,
  };
}

/** Plain-language text for the PayPal issues an admin can act on. */
function issueMessage(issue: string | null): string {
  switch (issue) {
    case "CAPTURE_FULLY_REFUNDED":
    case "TRANSACTION_REFUSED":
      return "PayPal says this payment has already been refunded.";
    case "REFUND_AMOUNT_EXCEEDED":
    case "REFUND_EXCEEDED_TRANSACTION_AMOUNT":
      return "PayPal refused: that is more than is left on the payment.";
    case "REFUND_TIME_LIMIT_EXCEEDED":
    case "REFUND_TIME_LIMIT_EXCEEDED_ERROR":
      return "PayPal refused: the payment is too old to refund.";
    case "INSUFFICIENT_FUNDS":
      return "PayPal refused: the merchant balance can't cover the refund.";
    case "PERMISSION_DENIED":
    case "NOT_AUTHORIZED":
      return "PayPal refused: these API credentials can't refund this payment.";
    default:
      return `PayPal couldn't refund the payment${issue ? ` (${issue})` : ""}. Nothing was refunded.`;
  }
}

function money(value: number, currency: string): string {
  return currency === "USD"
    ? `$${value.toFixed(2)}`
    : `${currency} ${value.toFixed(2)}`;
}

export async function refundForPlatform(
  deps: Deps,
  request: RefundRequest,
): Promise<Response> {
  const { admin } = deps;

  const { data: tenant } = await admin
    .from("tenants")
    .select("id, slug")
    .eq("slug", request.tenantSlug)
    .maybeSingle();

  if (!tenant) {
    return Response.json(
      { success: false, message: "Workspace not found." },
      { status: 404 },
    );
  }

  const { data: invoice } = await admin
    .from("invoices")
    .select(
      "id, tenant_id, status, amount, amount_paid, amount_refunded, paid_at, paypal_txn_id, currency, invoice_number, invoice_type",
    )
    .eq("id", request.invoiceId)
    .eq("tenant_id", tenant.id)
    .maybeSingle();

  if (!invoice) {
    return Response.json(
      { success: false, message: "Invoice not found in this workspace." },
      { status: 404 },
    );
  }

  const { data: inFlight } = await admin
    .from("refunds")
    .select("amount")
    .eq("invoice_id", invoice.id)
    .eq("status", "pending");

  const pendingRefunds = ((inFlight ?? []) as Array<{ amount: number }>)
    .map((row) => Number(row.amount))
    .reduce((sum, value) => sum + value, 0);

  const problem = refundProblem(invoice, request.amount, { pendingRefunds });

  if (problem) {
    return Response.json({ success: false, message: problem }, { status: 400 });
  }

  const paid = Number(invoice.amount_paid ?? invoice.amount);
  const amount =
    request.amount ??
    Math.round(
      (paid - Number(invoice.amount_refunded ?? 0) - pendingRefunds) * 100,
    ) / 100;
  const currency = String(invoice.currency || "USD");

  // Recorded first: its id is the idempotency key PayPal sees.
  const { data: refund, error: insertError } = await admin
    .from("refunds")
    .insert({
      tenant_id: tenant.id,
      invoice_id: invoice.id,
      paypal_txn_id: invoice.paypal_txn_id,
      amount,
      currency,
      status: "pending",
      reason: request.reason,
      source: "admin",
      actor_id: request.actorId,
      ended_access: request.endAccess,
    })
    .select("id")
    .single();

  if (insertError || !refund) {
    console.error("[billing] could not record the refund:", insertError);
    return Response.json(
      {
        success: false,
        message: "Couldn't record the refund. Nothing was refunded.",
      },
      { status: 500 },
    );
  }

  const result = await paypalRefund(deps, {
    txnId: invoice.paypal_txn_id,
    amount,
    currency,
    requestId: refund.id,
    note: request.reason || "Refund",
    recurring: invoice.invoice_type !== "one_time",
  });

  logBilling("refund.paypal", {
    tenant_id: tenant.id,
    invoice_id: invoice.id,
    refund_id: refund.id,
    paypal_refund_id: result.refundId,
    amount,
    state: result.state,
    issue: result.issue,
  });

  if (!result.ok) {
    await admin
      .from("refunds")
      .update({
        status: "failed",
        failure_reason: result.issue,
        updated_at: new Date().toISOString(),
      })
      .eq("id", refund.id);

    return Response.json(
      { success: false, message: issueMessage(result.issue) },
      { status: 502 },
    );
  }

  const { error: updateError } = await admin
    .from("refunds")
    .update({
      paypal_refund_id: result.refundId,
      status: result.state,
      updated_at: new Date().toISOString(),
    })
    .eq("id", refund.id);

  // The webhook got there first and recorded this PayPal refund as its own
  // row: keep that one (it carries the PayPal id), give it this request's
  // reason and author, and drop the duplicate.
  if (updateError?.code === "23505" && result.refundId) {
    await admin.from("refunds").delete().eq("id", refund.id);
    await admin
      .from("refunds")
      .update({
        source: "admin",
        reason: request.reason,
        actor_id: request.actorId,
        ended_access: request.endAccess,
        updated_at: new Date().toISOString(),
      })
      .eq("paypal_refund_id", result.refundId);
  } else if (updateError) {
    // The money moved; only our bookkeeping failed. The webhook will record
    // it by its PayPal id, so this is loud but not lost.
    console.error("[billing] refund issued but not recorded:", {
      refund_id: refund.id,
      paypal_refund_id: result.refundId,
      error: updateError,
    });
  }

  let accessEnded = false;

  if (request.endAccess) {
    const closed = await deps.endAccess(tenant.slug);
    const closedBody = await closed.json().catch(() => ({}));
    accessEnded = Boolean(closed.ok && closedBody?.success !== false);

    if (!accessEnded) {
      console.error("[billing] refund issued, but ending access failed:", {
        tenant_id: tenant.id,
        response: closedBody,
      });
    }
  }

  try {
    const ref = invoice.invoice_number
      ? ` for invoice ${invoice.invoice_number}`
      : "";
    await sendBillingNotice(admin, {
      tenantId: tenant.id,
      title: `${money(amount, currency)} refunded`,
      body:
        `We refunded ${money(amount, currency)}${ref} to your PayPal account. ` +
        `It usually shows up within 5 business days.` +
        (accessEnded
          ? " Your subscription has been cancelled and the workspace is now on the Free plan."
          : ""),
      dedupeKey: `refund:${refund.id}`,
      email: true,
    });
  } catch (noticeError) {
    console.error("[billing] refund notice failed:", noticeError);
  }

  return Response.json({
    success: true,
    refundId: refund.id,
    status: result.state,
    amount,
    accessEnded,
    message:
      result.state === "pending"
        ? `PayPal accepted the ${money(amount, currency)} refund and is still processing it.`
        : `${money(amount, currency)} refunded.`,
  });
}
