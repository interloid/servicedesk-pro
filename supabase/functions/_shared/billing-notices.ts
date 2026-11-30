// Billing notices to a workspace's billing people (Tenant Admins and Billing
// Admins): an in-app `billing` notification each, plus an email.
//
// Billing notifications are in-app only by default (queue_notification_email
// skips them), but some notices have to reach the inbox: an annual renewal
// reminder is expected by auto-renewal laws, and a refund is the customer's
// money. Those are queued here as `notification` email jobs directly, which
// the email-jobs function sends with a button to the billing page.
//
// `dedupeKey` makes a notice idempotent: if any notification for this tenant
// already carries the key, nothing is sent again. The hourly cron relies on it.

// deno-lint-ignore no-explicit-any
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- structural client (see deno note)
type AdminClient = { from: (table: string) => any };

export type BillingNotice = {
  tenantId: string;
  title: string;
  body: string;
  /** Stored in payload_json.notice_key; a second notice with it is skipped. */
  dedupeKey: string;
  /** Also email it. */
  email: boolean;
};

const BILLING_ROLES = ["tenant_admin", "billing_admin"];

export async function sendBillingNotice(
  admin: AdminClient,
  notice: BillingNotice,
): Promise<{ sent: number; skipped: boolean }> {
  const { data: existing, error: existingError } = await admin
    .from("notifications")
    .select("id")
    .eq("tenant_id", notice.tenantId)
    .eq("type", "billing")
    .eq("payload_json->>notice_key", notice.dedupeKey)
    .limit(1);

  if (existingError) {
    throw new Error(
      `billing notice lookup failed: ${existingError.message ?? existingError}`,
    );
  }

  if (existing && existing.length > 0) {
    return { sent: 0, skipped: true };
  }

  const { data: members, error: membersError } = await admin
    .from("memberships")
    .select("user_id")
    .eq("tenant_id", notice.tenantId)
    .eq("status", "active")
    .in("role", BILLING_ROLES);

  if (membersError) {
    throw new Error(
      `billing recipients lookup failed: ${membersError.message ?? membersError}`,
    );
  }

  const userIds = [
    ...new Set(
      ((members ?? []) as Array<{ user_id: string | null }>)
        .map((m) => m.user_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  if (userIds.length === 0) {
    return { sent: 0, skipped: false };
  }

  const { data: inserted, error: insertError } = await admin
    .from("notifications")
    .insert(
      userIds.map((userId) => ({
        tenant_id: notice.tenantId,
        user_id: userId,
        type: "billing",
        payload_json: {
          title: notice.title,
          body: notice.body,
          notice_key: notice.dedupeKey,
          link_path: "/account/billing",
          link_label: "View billing",
        },
      })),
    )
    .select("id");

  if (insertError) {
    throw new Error(
      `billing notice insert failed: ${insertError.message ?? insertError}`,
    );
  }

  if (notice.email) {
    const jobs = ((inserted ?? []) as Array<{ id: string }>).map((row) => ({
      kind: "notification",
      payload: { notificationId: row.id },
      tenant_id: notice.tenantId,
    }));

    if (jobs.length > 0) {
      const { error: jobError } = await admin.from("email_jobs").insert(jobs);

      // The in-app notice is already there; a missing email is logged, not
      // retried by re-sending the notice (the dedupe key would skip it).
      if (jobError) {
        console.error("[billing] could not queue the billing notice email:", {
          tenant_id: notice.tenantId,
          notice: notice.dedupeKey,
          error: jobError.message ?? jobError,
        });
      }
    }
  }

  return { sent: userIds.length, skipped: false };
}
