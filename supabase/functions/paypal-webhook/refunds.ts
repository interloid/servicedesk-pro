// Refund and dispute events.
//
//   PAYMENT.SALE.REFUNDED     a subscription payment refunded
//   PAYMENT.CAPTURE.REFUNDED  a one-time (upgrade) capture refunded
//   CUSTOMER.DISPUTE.*        a buyer opened / resolved a dispute or chargeback
//
// A refund is recorded as a public.refunds row keyed by its PayPal refund id,
// whether the console issued it (the row already exists, pending, and is
// completed here) or someone refunded in the PayPal dashboard (a new row,
// source 'paypal'). The refunds_sync_invoice trigger then recomputes the
// invoice's amount_refunded and status from the rows, so a redelivered event
// changes nothing, and a partial refund no longer marks the whole invoice
// refunded.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendBillingNotice } from "../_shared/billing-notices.ts";
import { logBilling } from "../_shared/paypal-subscriptions.ts";
import { parseRefundEvent } from "../_shared/refund-rules.ts";

const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

type RefundEvent = {
  id?: string;
  event_type?: string;
  resource: Record<string, unknown>;
};

export async function handleRefundEvent(event: RefundEvent): Promise<void> {
  const parsed = parseRefundEvent(event.event_type, event.resource);

  if (!parsed) {
    console.error("[billing] unreadable refund event:", {
      event_id: event.id,
      event_type: event.event_type,
    });
    return;
  }

  const { data: invoice } = await admin
    .from("invoices")
    .select("id, tenant_id, invoice_number")
    .eq("paypal_txn_id", parsed.txnId)
    .maybeSingle();

  if (!invoice) {
    // A payment this app never invoiced (or not yet): nothing to attach it
    // to. Logged so support can match it by hand.
    console.error("[billing] refund for an unknown transaction:", {
      event_id: event.id,
      txn_id: parsed.txnId,
      paypal_refund_id: parsed.refundId,
    });
    return;
  }

  // 1. Already known by its PayPal id (a redelivery, or the console recorded
  //    it): bring the status up to date.
  const { data: known } = await admin
    .from("refunds")
    .select("id, status")
    .eq("paypal_refund_id", parsed.refundId)
    .maybeSingle();

  if (known) {
    if (known.status !== parsed.state && known.status !== "completed") {
      await admin
        .from("refunds")
        .update({ status: parsed.state, updated_at: new Date().toISOString() })
        .eq("id", known.id);
    }
    return;
  }

  // 2. The console's own refund, whose PayPal id has not been written back
  //    yet (this event can beat the console's response): same transaction,
  //    same amount, still pending.
  const { data: waiting } = await admin
    .from("refunds")
    .select("id")
    .eq("invoice_id", invoice.id)
    .eq("source", "admin")
    .eq("status", "pending")
    .is("paypal_refund_id", null)
    .eq("amount", parsed.amount)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (waiting) {
    const { error } = await admin
      .from("refunds")
      .update({
        paypal_refund_id: parsed.refundId,
        status: parsed.state,
        updated_at: new Date().toISOString(),
      })
      .eq("id", waiting.id);

    if (!error) return;
  }

  // 3. Made outside the app, in the PayPal dashboard.
  const { error: insertError } = await admin.from("refunds").insert({
    tenant_id: invoice.tenant_id,
    invoice_id: invoice.id,
    paypal_refund_id: parsed.refundId,
    paypal_txn_id: parsed.txnId,
    amount: parsed.amount,
    currency: parsed.currency,
    status: parsed.state,
    source: "paypal",
    reason: "Refunded in PayPal",
  });

  // 23505: a concurrent delivery of the same event won the insert.
  if (insertError && insertError.code !== "23505") {
    throw new Error(`Recording refund failed: ${insertError.message}`);
  }

  logBilling("refund.recorded-from-paypal", {
    tenant_id: invoice.tenant_id,
    invoice_id: invoice.id,
    paypal_refund_id: parsed.refundId,
    amount: parsed.amount,
    state: parsed.state,
  });
}

/**
 * A buyer disputed a payment with PayPal (an inquiry, a claim or a card
 * chargeback). PayPal may hold or take the money, so the workspace's billing
 * people and the logs hear about it; resolving it happens in the PayPal
 * Resolution Center, not here.
 */
export async function handleDisputeEvent(event: RefundEvent): Promise<void> {
  const resource = event.resource ?? {};
  const disputeId =
    typeof resource.dispute_id === "string" ? resource.dispute_id : null;
  const transactions = (resource.disputed_transactions ?? []) as Array<{
    seller_transaction_id?: string;
  }>;
  const txnIds = transactions
    .map((t) => t.seller_transaction_id)
    .filter((id): id is string => typeof id === "string" && id.length > 0);
  const disputeAmount = (resource.dispute_amount ?? {}) as {
    value?: string;
    currency_code?: string;
  };

  logBilling("dispute.event", {
    event_type: event.event_type,
    dispute_id: disputeId,
    status: typeof resource.status === "string" ? resource.status : null,
    reason: typeof resource.reason === "string" ? resource.reason : null,
    amount: disputeAmount.value ? Number(disputeAmount.value) : null,
    transactions: txnIds.join(","),
  });

  if (!disputeId || txnIds.length === 0) return;

  const { data: invoice } = await admin
    .from("invoices")
    .select("id, tenant_id, invoice_number")
    .in("paypal_txn_id", txnIds)
    .limit(1)
    .maybeSingle();

  if (!invoice) return;

  const opened = event.event_type === "CUSTOMER.DISPUTE.CREATED";
  const ref = invoice.invoice_number
    ? `invoice ${invoice.invoice_number}`
    : "a payment";

  await sendBillingNotice(admin, {
    tenantId: invoice.tenant_id,
    title: opened
      ? `A PayPal dispute was opened on ${ref}`
      : `The PayPal dispute on ${ref} was resolved`,
    body: opened
      ? "PayPal is reviewing a dispute about this payment. If you didn't " +
        "mean to dispute it, contact us before PayPal decides -- a lost " +
        "dispute can end the subscription."
      : "PayPal has closed its review of this payment. No action is needed.",
    dedupeKey: `dispute:${disputeId}:${opened ? "opened" : "resolved"}`,
    email: opened,
  });
}
