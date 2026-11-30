// Refund rules: pure, no Deno or Supabase imports, unit-tested with Vitest
// (refund-rules.test.ts) and shared by the refund action and the app's form.

/** PayPal accepts a refund for 180 days after the charge. */
export const REFUND_WINDOW_DAYS = 180;

export type RefundableInvoice = {
  status: string;
  amount: number | string;
  amount_paid?: number | string | null;
  amount_refunded?: number | string | null;
  paid_at?: string | null;
  paypal_txn_id?: string | null;
};

function cents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100);
}

/**
 * What can still be refunded on this invoice: the paid amount, less what is
 * already refunded and what other refunds still in flight will take.
 */
export function refundableAmount(
  invoice: RefundableInvoice,
  pendingRefunds = 0,
): number {
  const paid = Number(invoice.amount_paid ?? invoice.amount ?? 0);
  const refunded = Number(invoice.amount_refunded ?? 0);
  const left = cents(paid) - cents(refunded) - cents(pendingRefunds);
  return Math.max(0, left) / 100;
}

/**
 * Why this refund can't be issued, or null when it can. `amount` null means
 * "everything that is left".
 */
export function refundProblem(
  invoice: RefundableInvoice,
  amount: number | null,
  options: { pendingRefunds?: number; now?: Date } = {},
): string | null {
  if (invoice.status !== "paid" && invoice.status !== "partially_refunded") {
    return invoice.status === "refunded"
      ? "This invoice has already been refunded in full."
      : "Only a paid invoice can be refunded.";
  }

  if (!invoice.paypal_txn_id) {
    return "This invoice has no PayPal transaction to refund.";
  }

  const paidAt = invoice.paid_at ? Date.parse(invoice.paid_at) : NaN;
  const now = (options.now ?? new Date()).getTime();

  if (
    Number.isFinite(paidAt) &&
    now - paidAt > REFUND_WINDOW_DAYS * 24 * 60 * 60 * 1000
  ) {
    return `PayPal only refunds charges from the last ${REFUND_WINDOW_DAYS} days. Refund this one from the PayPal dashboard, or send the money another way.`;
  }

  const left = refundableAmount(invoice, options.pendingRefunds ?? 0);

  if (left <= 0) {
    return options.pendingRefunds
      ? "A refund for the rest of this invoice is already in progress."
      : "Nothing is left to refund on this invoice.";
  }

  if (amount !== null) {
    if (!Number.isFinite(amount) || amount <= 0) {
      return "Enter an amount above 0.";
    }
    if (Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6) {
      return "Use at most 2 decimals.";
    }
    if (cents(amount) > cents(left)) {
      return `At most ${left.toFixed(2)} can be refunded on this invoice.`;
    }
  }

  return null;
}

export type ParsedRefundEvent = {
  refundId: string;
  /** The sale / capture refunded: invoices.paypal_txn_id. */
  txnId: string;
  amount: number;
  currency: string;
  state: PayPalRefundState;
};

/**
 * The refund in a PAYMENT.SALE.REFUNDED (v1 refund: sale_id, amount.total,
 * state) or PAYMENT.CAPTURE.REFUNDED (v2 refund: amount.value, status, and
 * the capture in its "up" link) event. Null when it can't be read.
 */
export function parseRefundEvent(
  eventType: string | undefined,
  resource: Record<string, unknown> | null | undefined,
): ParsedRefundEvent | null {
  if (!resource) return null;

  const refundId = typeof resource.id === "string" ? resource.id : null;
  const amountObj = (resource.amount ?? {}) as Record<string, unknown>;

  if (eventType === "PAYMENT.SALE.REFUNDED") {
    const txnId =
      typeof resource.sale_id === "string" ? resource.sale_id : null;
    const amount = Number(amountObj.total);
    if (!refundId || !txnId || !(amount > 0)) return null;
    return {
      refundId,
      txnId,
      amount: Math.round(amount * 100) / 100,
      currency: String(amountObj.currency ?? "USD"),
      // A SALE.REFUNDED event is sent for a refund that went through.
      state: resource.state ? refundStateOf(resource.state) : "completed",
    };
  }

  if (eventType === "PAYMENT.CAPTURE.REFUNDED") {
    const links = (resource.links ?? []) as Array<{
      rel?: string;
      href?: string;
    }>;
    const up = links.find((link) => link.rel === "up")?.href ?? "";
    const txnId = up.match(/\/captures\/([^/?#]+)/)?.[1] ?? null;
    const amount = Number(amountObj.value);
    if (!refundId || !txnId || !(amount > 0)) return null;
    return {
      refundId,
      txnId: decodeURIComponent(txnId),
      amount: Math.round(amount * 100) / 100,
      currency: String(amountObj.currency_code ?? "USD"),
      state: resource.status ? refundStateOf(resource.status) : "completed",
    };
  }

  return null;
}

export type PayPalRefundState = "completed" | "pending" | "failed";

/** PayPal's refund status (v2 `status` or v1 `state`) as ours. */
export function refundStateOf(raw: unknown): PayPalRefundState {
  const value = String(raw ?? "").toUpperCase();
  if (value === "COMPLETED") return "completed";
  if (value === "PENDING") return "pending";
  return "failed";
}
