"use server";

import { z } from "zod";

import { rateLimit } from "@/lib/rate-limit";

import { demoRefusal } from "@/lib/demo-mode";

import { requirePlatformAdmin } from "../services/platform-access";
import {
  listTenantInvoices,
  PlatformRefundError,
  refundTenantInvoice,
} from "../services/platform-invoices.service";
import type { PlatformTenantInvoice } from "../types";

const inputSchema = z.object({ tenantId: z.uuid() });

export async function listTenantInvoicesAction(
  input: unknown,
): Promise<
  | { success: true; invoices: PlatformTenantInvoice[] }
  | { success: false; message: string }
> {
  await requirePlatformAdmin();
  const parsed = inputSchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, message: "That workspace doesn't exist." };
  }

  try {
    return {
      success: true,
      invoices: await listTenantInvoices(parsed.data.tenantId),
    };
  } catch (error) {
    console.error("[platform] listing invoices failed:", error);

    return {
      success: false,
      message: "Couldn't load this workspace's invoices.",
    };
  }
}

const refundSchema = z.object({
  tenantId: z.uuid(),
  invoiceId: z.uuid(),
  // null: everything that is left on the invoice.
  amount: z
    .number("Enter an amount.")
    .positive("Enter an amount above 0.")
    .refine(
      (value) => Math.round(value * 100) === value * 100,
      "Use at most 2 decimals.",
    )
    .nullable(),
  reason: z
    .string()
    .trim()
    .min(3, "Say why, for the audit log and the customer.")
    .max(500, "Keep the reason under 500 characters."),
  endAccess: z.boolean(),
});

/**
 * Refund a paid invoice, in full or in part. Platform admins only; recorded
 * in the workspace's audit log with the admin as the actor.
 */
export async function refundTenantInvoiceAction(input: unknown): Promise<
  | { success: true; message: string }
  | {
      success: false;
      message: string;
      fieldErrors?: Record<string, string[] | undefined>;
    }
> {
  const admin = await requirePlatformAdmin();
  const demo = demoRefusal();
  if (demo) return demo;
  const parsed = refundSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      message: "Check the highlighted fields and try again.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  // Real money: a slip of the mouse should not issue a burst of refunds.
  const { allowed } = await rateLimit(`platform-refund:${admin.id}`, {
    limit: 10,
    windowMs: 10 * 60 * 1000,
  });

  if (!allowed) {
    return {
      success: false,
      message: "Too many refunds in a short time. Wait a few minutes.",
    };
  }

  try {
    const result = await refundTenantInvoice(admin, parsed.data);
    console.info(
      `[platform] refund of ${result.amount} on invoice ${parsed.data.invoiceId} (tenant ${parsed.data.tenantId}) by ${admin.email}: ${result.status}`,
    );

    return { success: true, message: result.message };
  } catch (error) {
    if (error instanceof PlatformRefundError) {
      return { success: false, message: error.message };
    }

    console.error("[platform] refund failed:", error);
    return {
      success: false,
      message:
        "Couldn't reach PayPal to refund. Check the invoice before trying again: the refund may have gone through.",
    };
  }
}
