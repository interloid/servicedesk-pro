# Code Review Report

- **Date:** 2026-11-30
- **Reviewer:** Claude Code (automated review)
- **Scope:** `src/` (`app/`, `components/`, `features/`, `hooks/`, `lib/`, `config/`, `types/`, `proxy.ts`) and the billing Edge Functions they call (`supabase/functions/_shared`, `subscription`, `paypal-webhook`, `reconcile-subscriptions`, `email-jobs`) · 561 files
- **Verdict:** NEEDS ATTENTION

---

## Update after fixes (2026-11-30)

- **Fixed:** RISK-001, RISK-003, RISK-004 and RISK-005. RISK-006 is partly fixed.
- **Not real issues:** RISK-002 and RISK-007. I raised both without reading the whole file, which this review's own rules forbid.
  - **RISK-002:** `src/app/page.tsx:187` already ends the JSON-LD with `.replace(/</g, "\\u003c")`, so `</script>` can't break out.
  - **RISK-007:** `customers/[customerId]` already streams behind `<Suspense>` with skeletons in its layout and page. `payment/success` renders no server data, and its client component shows its own spinner.
- **Checks after the fixes:** `tsc`, `eslint`, 218 unit tests and 266 of 266 authorization checks pass. The authorization checks build the database from every migration, including the new `20261130140000_renewal_reminder_marker`.

---

## How this review was done

- `tsc --noEmit` and `eslint .` pass on the whole repo. `vitest` passes 217 tests and the database authorization suite passes 266 of 266.
- Every file under `src/` was scanned for each review criterion:
  - client components reading server env vars or importing server modules;
  - `dangerouslySetInnerHTML`;
  - `any` and `as unknown as`;
  - suppressed hook dependency rules;
  - raw `<img>`;
  - `useEffect` data loading;
  - pages without `loading.tsx`, `error.tsx` or metadata.

  Each hit was read in context.

- The uncommitted annual billing and refunds change on `feat/annual-billing` was read line by line. It is the largest and newest code in the repo.
- Everything in the 2026-11-28 report is marked fixed and was not re-reported.

Checks that came back clean:

- **Client imports:** every import of a `*.service.ts` from a client component is `import type`, so no server code reaches the browser.
- **Env vars:** no client component reads a server-only `process.env` value.
- **Raw `<img>`:** the five `<img>` tags all show signed storage URLs. Each has a comment saying why `next/image` can't be used.
- **Suppressed hook rule:** the one `exhaustive-deps` suppression (`ticket-tags-field.tsx:65`) is correct. The effect reads `initialTags` by content through `tagsKey`.
- **Public routes:** `api/workspace-status` returns only what the workspace's own URL would show. `api/sentry-test` is gated in production.
- **Brand colours:** `BrandTheme` (`brand-theme.tsx:121`) only writes values that passed a hex-colour check.

---

## ⚡ 1. High-Risk Issues (Bugs, Security Leaks, Broken Logic)

- **RISK-001** · `supabase/functions/_shared/billing-notices.ts:38`
- **What is wrong:** A billing notice counts as "already sent" only while its notification row exists. Users can delete notifications with **Delete** or **Clear all**.
- **Why it matters:** The renewal reminder (`reconcile-subscriptions/index.ts:165`) runs every hour for the 7 days before an annual charge. Once every billing admin has deleted the reminder, the next run finds no row and sends it again, in-app and by email. A billing admin who clears notifications every day gets a new email every hour until the renewal. That is up to about 168 emails.
- **Recommendation:** Store "reminder sent for this period" on the subscription, not on the deletable notification.
- **Minimal fix:**

```sql
-- migration
alter table public.subscriptions
  add column if not exists renewal_reminder_sent_for date;
```

```ts
// reconcile-subscriptions/index.ts, in sendRenewalReminders()
const period = row.current_period_end.substring(0, 10);
if (row.renewal_reminder_sent_for === period) continue; // select this column too

const result = await sendBillingNotice(admin, {/* … */});
if (!result.skipped) {
  await admin
    .from("subscriptions")
    .update({ renewal_reminder_sent_for: period })
    .eq("id", row.id);
}
```

---

## ⚠️ 2. Medium-Risk Issues (Performance, Anti-patterns, Next.js Violations)

- **RISK-002** · `src/app/page.tsx:168`
- **What is wrong:** The JSON-LD `<script>` puts `platformName` in with `JSON.stringify`. `JSON.stringify` does not escape `</script>`. The platform name accepts any characters up to 80.
- **Why it matters:** A platform name such as `Acme</script><h1>…` closes the script tag early. The rest is rendered as HTML on the public landing page. The nonce-based CSP blocks an injected `<script>`, so this is markup injection, not script execution. It still breaks the page's structured data and lets anyone who can edit platform settings change the public page.
- **Recommendation:** Escape `<` in the JSON before putting it in the page.
- **Minimal fix:**

```tsx
dangerouslySetInnerHTML={{
  __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
}}
```

- **RISK-003** · `src/components/marketing/pricing-plans.tsx:91`
- **What is wrong:** The landing page works out the annual amount from the monthly price with `annualPriceFor()`. It ignores the annual price stored in the database.
- **Why it matters:** The database price is what checkout and PayPal charge. They can differ:
  - if the monthly price changes while annual subscribers block editing the annual row;
  - if someone edits a row by SQL.

  The landing page then advertises one yearly price and checkout charges another. This was added to hide a stale 5-minute price cache. The cache is the real problem.

- **Recommendation:** Show the database annual price. Clear the cache whenever plan prices change. Platform actions already call `updateTag(PLAN_PRICES_TAG)`, so document that SQL edits need a cache refresh too.
- **Minimal fix:**

```tsx
const annualOf = (plan: (typeof PLANS)[number]) =>
  prices?.[plan.key]?.annual ?? null;
```

- **RISK-004** · `src/features/billing/components/pricing-cards.tsx:293`
- **What is wrong:** `isIntervalChange` treats any move between a paid monthly and a paid annual plan as a scheduled switch. Its dialog says "Nothing is charged today". The server only schedules the switch when the workspace has a live PayPal agreement. Otherwise it opens a new PayPal checkout that charges at once.
- **Why it matters:** Some workspaces are on a paid plan with no live agreement, for example after PayPal ended the agreement but before the hourly job moves them to Free. They are told nothing will be charged, then sent to PayPal and charged the full yearly amount. This undermines trust in the billing page.
- **Recommendation:** Only treat it as a scheduled switch when the workspace has a live agreement. `renewalDateRaw` is set only in that case.
- **Minimal fix:**

```tsx
const isIntervalChange = (plan: FormattedPlan) =>
  currentPlan !== null &&
  Boolean(billingData?.renewalDateRaw) && // a live agreement to revise
  currentPlan.priceValue > 0 &&
  plan.priceValue > 0 &&
  plan.interval !== currentPlan.interval;
```

---

## 🏗️ 3. Architectural & Cross-File Findings

- **RISK-005** · Affected files: `src/features/platform-admin/actions/platform-plans.actions.ts:165`, `src/features/platform-admin/services/platform-plans.service.ts:208`, `docs/deployment.md:195`
- **What is wrong:** The Annual price editor was removed from Platform → Plans. `savePlatformAnnualPriceAction` and `savePlatformAnnualPrice` are now never called. The deployment guide still tells admins to use **Platform → Plans → Annual price**.
- **Why it matters:** An admin following the guide looks for a screen that no longer exists. The leftover server action can still be called by any platform admin, and nothing in the UI shows that it exists.
- **Recommendation:** Either bring back a small editor for the yearly PayPal plan ID, or delete the action and service and rewrite step 7 of the guide as the SQL steps.

- **RISK-006** · Affected files: `src/features/audit/services/audit.service.ts:653`, `audit.service.ts:710`, `src/features/notifications/services/notifications.service.ts:320`, `src/features/platform-admin/services/platform-audit.service.ts:140`, `platform-billing.service.ts:53`, `platform-data.service.ts:165`, `platform-observability.service.ts:753`, `src/lib/rate-limit.ts:156`
- **What is wrong:** Eight places force a Supabase result into a hand-written type with `as unknown as`. Most are embedded selects (`plans!…_fkey(...)`) where the generated types give up.
- **Why it matters:** If a column is renamed or dropped, these reads still compile. The page then shows `undefined` instead of failing the type check. This already happened once in this change: `price_month` changed meaning, and only a manual search found every reader.
- **Recommendation:** Put each embedded row shape in one shared type next to its query. Parse it with a small runtime check (`zod`) where the data drives money or permissions.

- **RISK-007** · Affected files: `src/app/(app)/[tenantSlug]/(base-layout)/customers/[customerId]/`, `src/app/(app)/[tenantSlug]/payment/success/`
- **What is wrong:** These two routes load data on the server but have no `loading.tsx`. Most of their sibling routes have one.
- **Why it matters:** Opening a customer, or returning from PayPal on a slow connection, leaves the previous screen frozen with no sign anything is happening. People click again. On the payment page that can mean retrying a payment step.
- **Recommendation:** Add a skeleton `loading.tsx` to both, matching the neighbouring routes.

---

## 🧪 4. Required Test Cases

| Risk ID  | What the test does                                                                                                                                            | What it should prove                                                                             |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| RISK-001 | Give a test workspace an annual subscription renewing in 6 days. Run `reconcile-subscriptions` twice, deleting the billing admin's notification between runs. | Exactly one notification and one `email_jobs` row exist after both runs.                         |
| RISK-001 | Run it again after `current_period_end` moves to the next year (a renewal happened).                                                                          | A new reminder is sent for the new period. The old period's marker doesn't block it.             |
| RISK-001 | A workspace with two billing admins: one deletes the reminder, the other keeps it. Run the job again.                                                         | No second reminder is sent.                                                                      |
| RISK-002 | Render `Home` with `platformName = "A</script><h1>x</h1>"`.                                                                                                   | The HTML has no `</script>` inside the JSON-LD, and no `<h1>x</h1>` element exists.              |
| RISK-002 | Render with a normal name containing `&` and quotes.                                                                                                          | The JSON-LD still parses with `JSON.parse` and shows the name unchanged.                         |
| RISK-004 | A workspace on Pro monthly with no `paypal_subscription_id` clicks Pro Annual.                                                                                | The confirm dialog shows the payment amount, not "Nothing is charged today".                     |
| RISK-004 | A workspace on Pro monthly with an active agreement clicks Pro Annual.                                                                                        | The scheduled-switch dialog shows, and the server answers `scheduled: true` with `amountDue: 0`. |

---

## 🏁 5. Verdict

**NEEDS ATTENTION.**

- The established code is in good shape: it passes types, lint and both test suites, keeps server code out of the browser, and every item from the last review is fixed.
- All but one finding are in the new annual billing work, which isn't merged yet.
- Fix RISK-001 first: an hourly job that can email the same reminder over and over is the issue users would notice and complain about.

---

## 📋 6. Risk Tracking Table

| Risk ID  | Priority | Risk (Short Description)                           | File                                                            | Completed | Reason if Not Completed                                                                                                                                                                                               |
| -------- | -------- | -------------------------------------------------- | --------------------------------------------------------------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RISK-001 | High     | Renewal reminder resent after notification deleted | `supabase/functions/_shared/billing-notices.ts`                 | Yes       | —                                                                                                                                                                                                                     |
| RISK-002 | Medium   | Platform name can break JSON-LD script             | `src/app/page.tsx`                                              | No        | Not an issue: line 187 already escapes `<` as `\u003c`                                                                                                                                                                |
| RISK-003 | Medium   | Landing annual price ignores database price        | `src/components/marketing/pricing-plans.tsx`                    | Yes       | —                                                                                                                                                                                                                     |
| RISK-004 | Medium   | "Nothing charged" shown when checkout charges      | `src/features/billing/components/pricing-cards.tsx`             | Yes       | —                                                                                                                                                                                                                     |
| RISK-005 | Low      | Unused annual price action, outdated guide         | `src/features/platform-admin/actions/platform-plans.actions.ts` | Yes       | —                                                                                                                                                                                                                     |
| RISK-006 | Low      | Unchecked casts hide renamed columns               | `src/features/audit/services/audit.service.ts`                  | No        | Partly fixed: notifications cast removed. The other 7 type queries whose columns are chosen at run time (pending-migration fallbacks) or built by a generic filter helper, which the compiler can't infer; they stay. |
| RISK-007 | Low      | Two data routes lack loading UI                    | `src/app/(app)/[tenantSlug]/payment/success/`                   | No        | Not an issue: customer page streams with `<Suspense>` skeletons; payment page loads no server data                                                                                                                    |

> Update the **Completed** column as you fix each item. If a risk will not be fixed, replace `_Pending_` with the reason (for example: "Deferred to Q3 — requires auth refactor" or "Accepted risk — internal admin page only").
