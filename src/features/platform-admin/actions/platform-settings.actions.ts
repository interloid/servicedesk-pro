"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";

import { demoRefusal } from "@/lib/demo-mode";

import { requirePlatformAdmin } from "../services/platform-access";
import { recordPlatformAudit } from "../services/platform-audit.service";
import {
  PLATFORM_SETTINGS_TAG,
  updatePlatformSettings,
} from "../services/platform-settings.service";
import {
  PAYMENT_GRACE_DAYS_MAX,
  PAYMENT_GRACE_DAYS_MIN,
  type PlatformSettings,
} from "../types";
import { userErrorMessage } from "@/lib/user-error";

const settingsSchema = z.object({
  platformName: z
    .string()
    .trim()
    .min(1, "Enter a platform name.")
    .max(80, "Keep the name under 80 characters."),
  supportEmail: z.string().trim().toLowerCase().email("Enter a valid email."),
  allowSignups: z.boolean(),
  maintenanceMode: z.boolean(),
  paymentGraceDays: z
    .number("Enter a number of days.")
    .int("Enter a whole number of days.")
    .min(PAYMENT_GRACE_DAYS_MIN, `At least ${PAYMENT_GRACE_DAYS_MIN} day.`)
    .max(PAYMENT_GRACE_DAYS_MAX, `At most ${PAYMENT_GRACE_DAYS_MAX} days.`),
});

export async function savePlatformSettingsAction(input: unknown): Promise<
  | { success: true; settings: PlatformSettings }
  | {
      success: false;
      message: string;
      fieldErrors?: Record<string, string[] | undefined>;
    }
> {
  const admin = await requirePlatformAdmin();
  const demo = demoRefusal();
  if (demo) return demo;
  const parsed = settingsSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      message: "Check the highlighted fields and try again.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    await updatePlatformSettings(parsed.data, admin.id);
  } catch (error) {
    console.error("[platform] settings save failed:", error);

    return {
      success: false,
      message: userErrorMessage(error, "Couldn't save the settings."),
    };
  }

  await recordPlatformAudit(admin, {
    tenantId: null,
    action: "update",
    entity: "platform_settings",
    entityId: null,
    summary: "Updated the platform settings",
    meta: {
      platform_name: parsed.data.platformName,
      support_email: parsed.data.supportEmail,
      allow_signups: parsed.data.allowSignups,
      maintenance_mode: parsed.data.maintenanceMode,
      payment_grace_days: parsed.data.paymentGraceDays,
    },
  });

  // The name and support email show on every page, tenant and public alike.
  updateTag(PLATFORM_SETTINGS_TAG);
  revalidatePath("/", "layout");

  return { success: true, settings: parsed.data };
}
