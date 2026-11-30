import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

import {
  refundableAmount,
  refundProblem,
} from "../../../../supabase/functions/_shared/refund-rules";
import type { PlatformTenantInvoice } from "../types";

/** Long enough to start a download, short enough that a copied link dies. */
const DOWNLOAD_LINK_TTL_SECS = 60;

/** storage_path is stored as "invoices/<tenant>/<file>" or "<tenant>/<file>". */
function objectPathOf(storagePath: string | null): string | null {
  return storagePath
    ? storagePath.replace(/^invoices\//, "").replace(/^\//, "")
    : null;
}

function invoiceNumberOf(row: { id: string; invoice_number: string | null }) {
  return row.invoice_number || `INV-${row.id.slice(0, 8).toUpperCase()}`;
}

/** Every invoice of one workspace, newest first. Service role: the console reads any tenant. */
export async function listTenantInvoices(
  tenantId: string,
): Promise<PlatformTenantInvoice[]> {
  const { data, error } = await createSupabaseAdminClient()
    .from("invoices")
    .select(
      "id, invoice_number, invoice_type, plan_name, amount, amount_paid, amount_refunded, currency, status, period_start, period_end, paid_at, created_at, storage_path, paypal_txn_id",
    )
    .eq("tenant_id", tenantId)
    .order("created_at", { ascending: false })
    .limit(500);

  if (error) {
    throw new Error(`[platform] invoices query failed: ${error.message}`);
  }

  // Refunds still in flight count against what is left to refund.
  const { data: pending } = await createSupabaseAdminClient()
    .from("refunds")
    .select("invoice_id, amount")
    .eq("tenant_id", tenantId)
    .eq("status", "pending");
  const pendingByInvoice = new Map<string, number>();
  for (const row of pending ?? []) {
    pendingByInvoice.set(
      row.invoice_id,
      (pendingByInvoice.get(row.invoice_id) ?? 0) + Number(row.amount),
    );
  }

  return (data ?? []).map((row) => {
    const inFlight = pendingByInvoice.get(row.id) ?? 0;
    const blocked = refundProblem(row, null, { pendingRefunds: inFlight });

    return {
      id: row.id,
      number: invoiceNumberOf(row),
      type: row.invoice_type === "one_time" ? "one_time" : "recurring",
      plan: row.plan_name ?? "—",
      // What was paid on a paid invoice; what was billed on any other (an
      // unpaid or failed one has amount_paid 0).
      amount: Number(
        (row.status === "paid" ||
        row.status === "refunded" ||
        row.status === "partially_refunded"
          ? row.amount_paid
          : null) ??
          row.amount ??
          0,
      ),
      currency: row.currency || "USD",
      status: row.status,
      periodStart: row.period_start,
      periodEnd: row.period_end,
      date: row.paid_at ?? row.created_at ?? row.period_start,
      hasPdf: Boolean(objectPathOf(row.storage_path)),
      refunded: Number(row.amount_refunded ?? 0),
      refundable: blocked ? 0 : refundableAmount(row, inFlight),
      refundBlocked: blocked,
    };
  });
}

/**
 * A one-minute signed link that downloads the invoice PDF as
 * "<invoice number>.pdf", or null when the invoice has no stored PDF.
 */
export async function invoiceDownloadUrl(
  invoiceId: string,
): Promise<string | null> {
  const admin = createSupabaseAdminClient();
  const { data: row, error } = await admin
    .from("invoices")
    .select("id, invoice_number, storage_path")
    .eq("id", invoiceId)
    .maybeSingle();

  if (error) {
    throw new Error(`[platform] invoice lookup failed: ${error.message}`);
  }

  const path = objectPathOf(row?.storage_path ?? null);

  if (!row || !path) return null;

  const { data: signed, error: signError } = await admin.storage
    .from("invoices")
    .createSignedUrl(path, DOWNLOAD_LINK_TTL_SECS, {
      download: `${invoiceNumberOf(row)}.pdf`,
    });

  if (signError || !signed?.signedUrl) {
    throw new Error(
      `[platform] signing invoice ${invoiceId} failed: ${signError?.message ?? "no URL"}`,
    );
  }

  return signed.signedUrl;
}

export class PlatformRefundError extends Error {}

/**
 * Refund one paid invoice through the subscription Edge Function (which holds
 * the PayPal credentials). `amount` null refunds everything left on it.
 * `endAccess` also cancels the PayPal subscription now and moves the
 * workspace to Free.
 */
export async function refundTenantInvoice(
  actor: { id: string },
  input: {
    tenantId: string;
    invoiceId: string;
    amount: number | null;
    reason: string;
    endAccess: boolean;
  },
): Promise<{ amount: number; status: string; message: string }> {
  const admin = createSupabaseAdminClient();
  const { data: tenant, error } = await admin
    .from("tenants")
    .select("slug")
    .eq("id", input.tenantId)
    .maybeSingle();

  if (error) {
    throw new Error(`[platform] tenant lookup failed: ${error.message}`);
  }

  if (!tenant) {
    throw new PlatformRefundError("That workspace doesn't exist.");
  }

  const { data, error: invokeError } = await admin.functions.invoke(
    "subscription",
    {
      body: {
        action: "platform-refund",
        tenantSlug: tenant.slug,
        invoiceId: input.invoiceId,
        amount: input.amount,
        reason: input.reason,
        endAccess: input.endAccess,
        actorId: actor.id,
      },
    },
  );

  // A 4xx/5xx from the function arrives as invokeError with the JSON body on
  // its context; the function's own message is what the admin should read.
  if (invokeError) {
    let message: string | null = null;
    const context = (invokeError as { context?: Response }).context;
    if (context && typeof context.json === "function") {
      const body = await context.json().catch(() => null);
      message = typeof body?.message === "string" ? body.message : null;
    }
    if (message) throw new PlatformRefundError(message);
    throw new Error(`[platform] refund failed: ${invokeError.message}`);
  }

  if (!data?.success) {
    throw new PlatformRefundError(
      typeof data?.message === "string" ? data.message : "The refund failed.",
    );
  }

  return {
    amount: Number(data.amount ?? 0),
    status: String(data.status ?? "completed"),
    message: String(data.message ?? "Refunded."),
  };
}
