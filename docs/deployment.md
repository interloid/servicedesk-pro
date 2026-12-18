# Deployment

Trunk-based, with tag promotion. Deploys run from GitHub Actions; nobody deploys from a laptop.

This guide covers all three environments (local, development and production), where their secrets live, how Vercel deploys through GitHub Actions, and how to release and roll back.

```
feature/x ──PR──► main ──automatic──► development
                    │
              tag v1.4.0 ──approval──► production   (same commit, rebuilt for production)
```

| Trigger          | GitHub environment | Supabase project         | App (Vercel)                         |
| ---------------- | ------------------ | ------------------------ | ------------------------------------ |
| Merge to `main`  | `development`      | separate dev project     | Preview deployment, optional alias   |
| Tag `vX.Y.Z`     | `production`       | production project       | Production deployment                |
| Pull request     | none               | none (CI only)           | Vercel's own PR previews, if enabled |
| Developer laptop | none               | local (`supabase start`) | `npm run dev`                        |

Development and production always run the same history: production is an earlier point of `main`, never a separate branch. Every migration reaches development first, in the same order production will get it.

## What runs

- **`.github/workflows/ci.yml`** runs on every pull request: lint, format, type check, unit tests, production build (with placeholder values), the authorization suite (`npm run test:authz`), `npm audit --omit=dev --audit-level=high`, and a TruffleHog secret scan.
- **`.github/workflows/deploy.yml`**:
  - **Push to `main`:** runs the CI checks, then deploys to development.
  - **Push of a `v*` tag:** first checks that the tag looks like `v1.2.3`, that its commit is on `main`, and that the commit has a successful development deployment. Then it runs the CI checks, waits for approval on the `production` environment, and deploys to production.
  - **Each deploy, in order:** `supabase migration list` and `supabase db push --dry-run` (these stop before anything changes if the project has migrations this commit doesn't), then `supabase db push`, then `supabase functions deploy`, then the app, built and deployed with the Vercel CLI.
  - **Vercel's own Git deploys** are off for `main` (`vercel.json`), so new app code never goes live before its migration. Tags never trigger Vercel by themselves.
  - **One deploy per environment at a time**, and a running deploy is never cancelled.
- **`.github/workflows/bootstrap-development.yml`** is run by hand to set up a new development project without opening the Supabase or PayPal dashboards. It does the following:
  - applies pending migrations (on `main` only) and sets the database time zone
  - seeds plans, time zones and storage buckets (Deploy also loads these on every run, with `supabase db push --include-seed`), and checks the storage policies
  - applies the auth settings (site URL, redirect URLs, email templates, SMTP, access token hook, Google sign-in); Deploy applies the same on every run, from `supabase/config.toml` and the GitHub environment
  - creates the PayPal **sandbox** product and plans once, writing their ids into `public.plans`, and registers the PayPal webhook
  - creates the Vault secrets the cron jobs need

  It refuses the production project and live PayPal. Running it again changes nothing that is already set up: it never overwrites prices, plans, Vault secrets or a hook that points elsewhere.

## Where secrets live

For deployed environments, **the GitHub environment is the one place to set values**. Every deploy copies the app variables into Vercel and the Edge Function secrets into Supabase (`scripts/ci/sync-env.mjs`), so nobody edits them in the Vercel or Supabase dashboards. A value edited there is overwritten by the next deploy.

GitHub never shows a secret again after it's saved, so the master copy of every value is kept in the team password manager, in one vault per environment: a Local/Dev vault (sandbox and test credentials, shared with all developers) and a Production vault (as few people as possible). Update a value there first, then in GitHub, then run **Actions → Deploy**. Never commit a secret; every `.env` file except `.env.example` is git-ignored.

| What                                                                                                                                                              | Local                                         | Development                                                                     | Production                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| App variables: `NEXT_PUBLIC_SUPABASE_URL`/`ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_MANAGEMENT_TOKEN`, `PLATFORM_ADMIN_EMAILS`, Sentry, PayPal client ID | `.env.local`, from `supabase start`           | GitHub → Environments → `development` (synced to Vercel Preview, branch `main`) | GitHub → Environments → `production` (synced to Vercel Production) |
| Edge Function secrets: `PAYPAL_*`, `GOOGLE_*`, `FROM_EMAIL`, `FRONTEND_URL`                                                                                       | `.env.local`, group 7                         | GitHub → Environments → `development` (synced to the dev project)               | GitHub → Environments → `production` (synced to the prod project)  |
| Cron secrets: `service_role_key`, `email_jobs_url`, `reconcile_subscriptions_url`, `portal_storage_sweep_url`                                                     | Local Vault, only if you run the crons        | Dev project → Vault                                                             | Prod project → Vault                                               |
| Deploy credentials: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `VERCEL_TOKEN`, `SUPABASE_DB_URL` (needed wherever PayPal is a sandbox)                      | Not needed                                    | GitHub → Environments → `development`                                           | GitHub → Environments → `production`                               |
| Auth provider settings (Google sign-in, SMTP)                                                                                                                     | Shell variables when running `supabase start` | Dev project → Authentication                                                    | Prod project → Authentication                                      |

Rules:

- Developers never hold production secrets. Local work uses local Supabase; shared testing uses development, with PayPal **sandbox** and a **test** Gmail account.
- No key is shared between environments, so a leak in development can't reach production.
- Anything marked secret below goes in GitHub **secrets**, never **variables**: variables are printed in logs. The deploy refuses a secret stored as a variable.
- The service-role key bypasses all row-level security. Keep it server-side only (never in a `NEXT_PUBLIC_` variable), in Vercel, Supabase Vault and Edge Functions.

### Values per GitHub environment

Set each of these in both `development` and `production`, with that environment's values. The deploy stops before changing anything if a required one is missing, and lists every missing name.

| Name                                                                                                                                                                                                               | Kind     | Required | Goes to        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- | -------- | -------------- |
| `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `VERCEL_TOKEN`                                                                                                                                                    | Secret   | Yes      | The deploy     |
| `SUPABASE_PROJECT_REF`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`                                                                                                                                                       | Variable | Yes      | The deploy     |
| `APP_DOMAIN_ALIAS` (development only)                                                                                                                                                                              | Variable | No       | The deploy     |
| `PLATFORM_ADMIN_PASSWORD`: the platform admin account is created with it, and its password reset to it on every deploy                                                                                             | Secret   | No       | The deploy     |
| `PLATFORM_ADMIN_EMAIL`: that account's email (default `platform-admin@servicedesk-pro.com`); also list it in `PLATFORM_ADMIN_EMAILS`                                                                               | Variable | No       | The deploy     |
| `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_DOMAIN`, `NEXT_PUBLIC_SITE_NAME`, `NEXT_PUBLIC_SITE_DESCRIPTION`                                                                                                          | Variable | Yes      | Vercel         |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`                                                                                                                                                        | Variable | Yes      | Vercel         |
| `SUPABASE_SERVICE_ROLE_KEY`                                                                                                                                                                                        | Secret   | Yes      | Vercel         |
| `NEXT_PUBLIC_TWITTER_HANDLE`, `NEXT_PUBLIC_PAYPAL_CLIENT_ID`, `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT`                                                                               | Variable | No       | Vercel         |
| `NEXT_PUBLIC_DEMO_LOGINS` (`true` to show demo sign-in buttons), `NEXT_PUBLIC_DEMO_PASSWORD`, `NEXT_PUBLIC_DEMO_PLATFORM_EMAIL`, `NEXT_PUBLIC_DEMO_PLATFORM_PASSWORD` — development only, they ship to the browser | Variable | No       | Vercel         |
| `DEMO_MODE` (`true` on any site with demo sign-in buttons), `DEMO_RESET_HOURS` — development only; see [Demo mode](#demo-mode)                                                                                     | Variable | No       | Vercel         |
| `PLATFORM_ADMIN_EMAILS`                                                                                                                                                                                            | Either   | No       | Vercel         |
| `SUPABASE_MANAGEMENT_TOKEN`, `SENTRY_AUTH_TOKEN`                                                                                                                                                                   | Secret   | No       | Vercel         |
| `PAYPAL_BASE_URL`, `PAYPAL_CLIENT_ID`, `PAYPAL_WEBHOOK_ID`, `GOOGLE_CLIENT_ID`, `FROM_EMAIL`, `FRONTEND_URL`                                                                                                       | Variable | Yes      | Edge Functions |
| `PAYPAL_CLIENT_SECRET`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`                                                                                                                                             | Secret   | Yes      | Edge Functions |

`SUPABASE_PROJECT_REF` also reaches the app. The deploy also checks that `NEXT_PUBLIC_SUPABASE_URL` belongs to `SUPABASE_PROJECT_REF`, and that development never uses live PayPal. An optional value left empty in GitHub is left as it is in Vercel. To change a value, edit it in GitHub and run **Actions → Deploy** (on `main` for development, on the release tag for production).

### Demo mode

The demo sign-in values (`NEXT_PUBLIC_DEMO_*`) are compiled into the browser bundle, so on a demo site every visitor has the seeded passwords, the platform admin's included. Set `DEMO_MODE=true` (server-only, never sent to the browser) on every site that shows those buttons. With it on:

- Every change in the platform console (block, unblock, soft delete and restore, trial extension, settings and maintenance, plans, roles, refunds, support replies and status, impersonation) is refused with "This action is disabled in the demo." The console still opens and every page still reads.
- Password changes on seeded accounts (those with a `seed_tenant` tag; see `scripts/seed-tenants.mjs`) are refused, in the portal and on the staff reset page. Accounts made by visitors are unaffected. The app has no email-change screen.
- Workspace ownership can't be transferred. Removing the owner is always refused, and workspaces are only deleted from the console, which is refused above.
- A small "Demo: some actions are disabled" badge shows on every page.

#### Resetting the demo data

Visitors can view and change anything the rules above allow, and the data is put back on a schedule by **pg_cron** in the database (`supabase/schemas/functions/46_demo_reset.sql`). Nothing resets until it is turned on, and `demo:enable` refuses unless `DEMO_MODE=true` and `DEMO_RESET_HOURS` (1-24) are both set, so a development or production database without them never resets. To turn it on, seed the demo and copy it (with `.env` pointing at the project; for a hosted project add `--project-ref <ref>` to each command):

```bash
node --env-file=.env scripts/seed-tenants.mjs --clean --project-ref <ref>
SEED_PASSWORD="$NEXT_PUBLIC_DEMO_PASSWORD" node --env-file=.env scripts/seed-tenants.mjs --apply --project-ref <ref>
npm run demo:enable -- --project-ref <ref>
```

`demo:enable` copies each seeded workspace into the `demo` schema (not exposed by the API) and schedules the `demo-reset` job on `0 */DEMO_RESET_HOURS * * *`: 00:00 UTC and every `DEMO_RESET_HOURS` hours after it, the schedule the banner counts down to. Run it again after any re-seed.

Each run resets only the workspaces a visitor has changed. A workspace counts as changed when a hash of its rows no longer matches the one taken when it was copied or last reset. Sign-ins, the SLA job, the audit log, notifications and other side effects don't count. Untouched workspaces are left alone, so nobody browsing them is signed out. The 00:00 UTC run resets every workspace, so ticket ages and SLA timers never fall more than a day behind.

Resetting a workspace takes well under a second, in one transaction. Its rows and seeded accounts are deleted and its copy is inserted back with triggers off, with every date moved forward by the copy's age so ticket ages and SLA timers look the same as just after seeding. Anything visitors made in it is lost, and anyone signed in to one of its seeded accounts is signed out. Workspaces that visitors sign up for themselves, the platform admin account, and queued mail are not touched.

`npm run demo:status` shows the copy's age, the schedule, the last run and which workspaces have changed. `npm run demo:reset` resets every workspace now (`-- --changed` for only the changed ones), and `demo:disable` stops the job and drops the copy. All of them use the service role key.

| Name (in `development`)                                                                        | Kind     | Default                  |
| ---------------------------------------------------------------------------------------------- | -------- | ------------------------ |
| `DEMO_RESET_HOURS`: hours between resets, 1-24; read by the banner countdown and `demo:enable` | Variable | none: required to enable |

The banner reads `DEMO_RESET_HOURS` from the app's environment and `demo:enable` reads it when it schedules the job; keep the two the same, and run `demo:enable` again after changing it.

The production deploy stops if `DEMO_MODE`, `DEMO_RESET_HOURS` or any `NEXT_PUBLIC_DEMO_*` value is set in the `production` GitHub environment.

## 1. Local setup (each developer)

1. Install Node 24 (`nvm use` reads `.nvmrc`), Docker Desktop, the Supabase CLI, and PostgreSQL 15+ (for `npm run test:authz`).
2. Clone the repository, then run `npm install`.
3. Run `supabase start`. It prints a local API URL, an anon key and a service-role key. These are local-only and harmless.
4. Run `cp .env.example .env.local`, then set `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321` and the two keys from step 3. Leave PayPal, Sentry and the others empty, or use the **sandbox** values from the Local/Dev vault.
5. Make sure there is no `.env` holding hosted keys. Next.js loads `.env` as well as `.env.local`, so a leftover file with production keys makes local runs write to production.
6. Optional, Edge Functions: fill group 7 of `.env.local` with sandbox PayPal and test Gmail values, then run `supabase functions serve --env-file .env.local`.
7. Optional, demo data: run `node --env-file=.env.local scripts/seed-tenants.mjs --apply --project-ref <project_id from supabase/config.toml>`.
8. Run `npm run dev`. The app is at http://localhost:3000, and local email lands at http://127.0.0.1:54324.
9. Before opening a pull request, run `npm run lint`, `npm test` and `npm run test:authz`.

## 2. Development setup (deployed from `main`)

### A. Supabase project

1. In the Supabase dashboard, create a project (for example `servicedesk-dev`) in the same region as production.
2. Save these to the Local/Dev vault: the project ref, the database password, the anon key, the service-role key, and the **session pooler** connection string (from the **Connect** button).

### B. GitHub `development` environment

1. Go to **Settings → Environments → New environment** and name it `development`.
2. Under **Deployment branches and tags**, choose "Selected branches and tags" and add the branch `main`.
3. Add these **secrets**, plus the secret app and function values from [Values per GitHub environment](#values-per-github-environment):
   - `SUPABASE_ACCESS_TOKEN`: from Supabase **Account → Access Tokens**, ideally created by a dedicated deploy account.
   - `SUPABASE_DB_PASSWORD`: the dev database password.
   - `SUPABASE_DB_URL`: the dev session pooler connection string, used only by the bootstrap workflow.
   - `SUPABASE_SERVICE_ROLE_KEY`, `PAYPAL_CLIENT_ID` and `PAYPAL_CLIENT_SECRET` (from the table) are also read by the bootstrap workflow, for the Vault secrets and the PayPal sandbox plans. The PayPal values must be a **sandbox** REST app's.
   - `VERCEL_TOKEN`: see [section 4](#4-vercel-deploys-through-github-actions).
4. Add these **variables**, plus the public app and function values from the same table:
   - `SUPABASE_PROJECT_REF`: the dev project ref.
   - `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID`: see section 4.
   - `PRODUCTION_PROJECT_REF`: the production ref, so the bootstrap workflow can refuse it. Optional until a production project exists: without it the bootstrap warns and skips that guard.
   - `SUPABASE_REDIRECT_URLS`: the auth redirect URLs for the dev project, comma or newline separated, for example `https://dev.example.com/**`. The bootstrap adds them to the project's list and never removes entries.
   - `SUPABASE_SITE_URL` (optional): the auth site URL. Defaults to `NEXT_PUBLIC_SITE_URL`.
   - `DB_TIMEZONE` (optional): the database time zone. Defaults to `UTC`.
   - `PAYPAL_PRO_PLAN_ID` and `PAYPAL_BUSINESS_PLAN_ID` (optional, set both or neither): existing **monthly** sandbox plans for the bootstrap to adopt instead of creating its own. They must be active, monthly, USD, priced as in `public.plans`, and under one product. The yearly plans are still created (or reused) under that product.
5. For the auth emails, add the **variables** `SMTP_HOST`, `SMTP_PORT` (465 or 587) and `SMTP_USER`, and the **secret** `SMTP_PASS`.
   - Optional: `SMTP_ADMIN_EMAIL` and `SMTP_SENDER_NAME`. By default the sender is the address and name in `FROM_EMAIL` (`Name<address>` works), and the name falls back to `NEXT_PUBLIC_SITE_NAME`.
   - For Gmail, use `smtp.gmail.com`, port 587, the account address as the user, and an [app password](https://support.google.com/accounts/answer/185833) as `SMTP_PASS`. Gmail is fine for development, but use a transactional provider in production.
6. For Google sign-in, add the **variable** `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` and the **secret** `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`, from a Google Cloud OAuth client of type "Web application".
   - In that client, add `https://<dev-ref>.supabase.co/auth/v1/callback` under **Authorized redirect URIs**.
   - This is a separate client from the Gmail API one (`GOOGLE_CLIENT_ID`), although the same client can serve both.
   - `APP_DOMAIN_ALIAS` (optional): a fixed dev domain such as `dev.example.com`, added in Vercel first.

### C. Development values

All of these go in the GitHub `development` environment; the deploy writes them to Vercel **Preview, branch `main`**, and to the dev project's Edge Function secrets:

- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`, from the dev project.
- `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_DOMAIN` and `FRONTEND_URL`, set to the dev domain.
- `NEXT_PUBLIC_SITE_NAME` and `NEXT_PUBLIC_SITE_DESCRIPTION`.
- PayPal **sandbox**: `PAYPAL_BASE_URL=https://api-m.sandbox.paypal.com`, `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` and `PAYPAL_WEBHOOK_ID`, and the same client ID as `NEXT_PUBLIC_PAYPAL_CLIENT_ID`.
- A **test** Gmail account: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` and `FROM_EMAIL`.
- `NEXT_PUBLIC_SENTRY_DSN` and `SENTRY_DSN`, pointing at a separate Sentry environment or project.
- `PLATFORM_ADMIN_EMAILS`, set to a real admin's login, never a seeded demo account.

Unscoped Preview variables in Vercel (used by pull-request previews) aren't touched by the deploy. If pull-request previews are on, unscoped Preview variables apply to them. Point those at the dev project, never production. A preview runs the PR's code before its migrations are applied, so expect schema-changing PRs to look broken there.

### D. First deploy and one-time database setup

1. Merge to `main`, or run **Actions → Deploy** on `main`. The deploy builds the whole schema from the migrations, loads plans, time zones and buckets, and applies the auth settings: the access token hook, Google sign-in and the email templates as `supabase/config.toml` sets them, plus the site URL, redirect URLs and SMTP from the GitHub environment. In development it also creates the PayPal sandbox product and Pro / Business plans on the first deploy (later deploys only check them), writes their ids into `public.plans`, and registers the PayPal webhook, giving its id to the Edge Functions. This works from an empty database because migration `20260810045832` records the platform's default grants and `20260831162650` was made safe to re-run.
2. Run **Actions → Bootstrap development database → Run workflow** on `main`. In one run it:
   - checks the seeds, the storage policies and the access token hook's function and grants, and re-applies the auth settings (the same step Deploy runs)
   - creates the Vault secrets the cron jobs need (Deploy doesn't)
   - checks the PayPal sandbox plans and webhook, the same way Deploy does

   The run summary lists the PayPal ids. If a step fails, fix the cause and run it again.

3. If a deploy warns that `PAYPAL_WEBHOOK_ID` differs from the project's webhook, copy the id it prints into the GitHub `development` environment. The functions already use the right id; this only stops the warning, since a workflow can't write its own GitHub variables.
4. For a new project ref, add its callback URL to the Google OAuth client (see section 2.B). Google sign-in fails with `redirect_uri_mismatch` until you do.
5. Optional: email-to-ticket. Set up the Google Cloud side and the variables in [email-to-ticket.md](email-to-ticket.md). The bootstrap run above already created its Vault secret (`email_ingest_url`).
6. Optional: load demo data with `node --env-file=<dev env file> scripts/seed-tenants.mjs --apply --project-ref <dev ref>`.
7. Check it end to end: open the dev URL, create a workspace at `/setup`, raise a ticket, confirm the email reaches the test inbox, and make a sandbox payment.

## 3. Production setup (deployed by release tags)

### A. GitHub `production` environment

1. Go to **Settings → Environments → New environment** and name it `production`.
2. Under **Deployment branches and tags**, add the tag pattern `v*` only.
3. Turn on **Required reviewers**, so every production deploy waits for an approval.
4. Add every secret and variable from [Values per GitHub environment](#values-per-github-environment), with production values: the production project, its PayPal account, the real Gmail account, the production site URL and the production Sentry environment. If production uses its own PayPal **sandbox** account (`PAYPAL_BASE_URL=https://api-m.sandbox.paypal.com`), also add `SUPABASE_DB_URL` (the production session pooler string): every deploy then creates or checks the sandbox plans and webhook, as in development. With live PayPal (`https://api-m.paypal.com`) that step is skipped and `SUPABASE_DB_URL` isn't needed.

### B. Repository rules

In **Settings → Rules → Rulesets**, create two rulesets:

- **Branch `main`:** require a pull request and the `Lint, types, tests, build`, `Authorization suite` and `Dependency and secret scan` checks, and block force pushes and deletion.
- **Tags `v*`:** restrict creation, update and deletion to maintainers, so only they can release and a release tag can't be moved afterwards.

### C. Vercel Production variables

Nothing to set by hand. Each production deploy writes the `production` environment's app values to Vercel **Production**. A Vercel variable shared across environments (for example "All Environments") is split: production gets its own copy, and the others keep the old value.

### D. Prepare the production Supabase project

The first release switches the live app to the production project as soon as it deploys, because it writes the `production` values to Vercel. So the project must be complete **before** the first tag. Do this once, from a trusted machine with the Production vault:

1. Create the project in the same region as development, and save its ref, database password, anon key and service-role key to the Production vault.
2. Build the schema, and read the output of each command:
   ```bash
   supabase link --project-ref <production ref>
   supabase migration list    # a new project lists nothing on the remote
   supabase db push
   ```
3. Load the reference data: `supabase db push --include-seed` (the same command Deploy runs). It loads plans, time zones and storage buckets from the `[db.seed]` files in `supabase/config.toml`; existing rows are left as they are.
4. Auth settings need no dashboard work: every deploy applies them. Before the first tag, set `SUPABASE_REDIRECT_URLS`, the `SMTP_*` values and the Google sign-in client (`SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` / `_SECRET`) in the `production` environment. `config.toml` enables Google sign-in, so a deploy without that client fails at **Apply auth settings**.
5. Create the Vault secrets, as in [development step D3](#d-first-deploy-and-one-time-database-setup), with the production ref and service-role key. Migration `20261112110000` reschedules the reconcile job with `service_role_key` and `reconcile_subscriptions_url`.
6. Only for live PayPal (a sandbox account is set up by the deploy, as in development): in PayPal **live**, set `plans.code` of Pro and Business (seeded as `PAYPAL-PENDING-PRO` / `PAYPAL-PENDING-BUSINESS`) to your live plan IDs and `plans.paypal_product_id` to their product, register `https://<production ref>.supabase.co/functions/v1/paypal-webhook` as the webhook URL, and put its ID in the GitHub `production` environment as `PAYPAL_WEBHOOK_ID`. Subscribe the webhook to every event in `WEBHOOK_EVENTS` in `scripts/ci/bootstrap/paypal-sandbox.mjs`, including `PAYMENT.CAPTURE.REFUNDED` and `CUSTOMER.DISPUTE.CREATED` / `RESOLVED`.
7. Annual prices (optional). With a sandbox account the deploy creates the yearly plans and writes their IDs, so only the `is_active = true` part of step 2 is needed. The rows `Pro Annual` and `Business Annual` are seeded **inactive** with `PAYPAL-PENDING-*-ANNUAL` codes. For each tier you want to sell yearly:
   1. In PayPal, create a plan that bills **every 1 YEAR**, under the **same product** as the monthly plans. Monthly ↔ annual switches revise the customer's agreement, and PayPal only revises between plans of one product.
   2. Point the annual row at that plan and offer it. There is no screen for this; run it against the production database:
      ```sql
      update public.plans
      set code = 'P-…', paypal_product_id = '<monthly plans' product id>', is_active = true
      where name = 'Pro Annual';   -- and again for 'Business Annual'
      ```
      The annual price is fixed: **20% off twelve monthly payments, rounded up to a price ending in 9** (Pro $29/mo → $279/yr, Business $59/mo → $569/yr). The PayPal plan must charge exactly that.
   3. Clear the landing page's cached prices by redeploying, or wait 5 minutes. Customers then see a Monthly / Annual switch on the plans page and the landing page. **Deprecate** on the monthly plan in Platform → Plans hides its annual price too.

   Don't change `code` or `price_amount` of an annual row that workspaces are billed on: their PayPal agreements are on the old plan. Hide it (`is_active = false`) and create a new plan instead.

### Billing behaviour to know

- **Monthly → annual** and **annual → monthly** are scheduled for the renewal date: the agreement is revised straight away, nothing is charged that day, and PayPal bills the new price from the next billing date. The customer can undo the switch until then.
- **Upgrades within annual** charge the yearly difference **prorated** over what is left of the paid year. Upgrades within monthly charge the plain monthly difference, as before.
- **Cancelling an annual plan** keeps access until the end of the paid year, with no refund. The hourly `reconcile-subscriptions` run sends billing admins a **renewal reminder** (in-app and email) 7 days before each annual charge.
- **Refunds** are issued by platform admins from **Platform → Billing → subscription → Invoices → Refund** (full or partial, optionally ending access). Refunds made in the PayPal dashboard sync back through the webhook. Each refund is in the workspace's audit log, and the invoice shows "Partially refunded" / "Refunded".

### E. Existing projects and migration history

Before a project's first deploy from this workflow, run `supabase migration list` against it. Every version listed as applied on the remote must exist in `supabase/migrations/`. `supabase/config.toml` mentions `20260918120000`, which is not in this repository. If a project has it, the dry-run step stops the deploy. Decide what that migration was before using `supabase migration repair`; don't repair it blind.

### F. First release

Follow [Releasing to production](#releasing-to-production) below. Afterwards, run these checks:

1. Run `select status_code from net._http_response order by created desc limit 20;` and confirm 200s from `reconcile-subscriptions` after the next hourly run.
2. Upload an avatar.
3. Assign a ticket.
4. Sign in as a customer.

## 4. Vercel deploys through GitHub Actions

GitHub Actions builds and deploys the app with the Vercel CLI, after the database and functions are updated. `vercel.json` turns off Vercel's own automatic deploys for `main`, so Vercel never builds code before its migration has run. Tags never trigger Vercel by themselves.

### One-time setup

1. **Token:** in Vercel, go to **Account Settings → Tokens → Create**. Scope the token to the team and give it an expiry. Add it to both GitHub environments as `VERCEL_TOKEN`.
2. **Project and team IDs:** in the repository, run `npx vercel link` and choose the existing project. It writes `.vercel/project.json` (git-ignored) containing `orgId` and `projectId`. Add these to both GitHub environments as `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID`.
3. **Variables:** set nothing in Vercel. Each deploy writes the GitHub environment's app values to Vercel: Production for a release, Preview scoped to `main` for development. The token needs access to the project's environment variables, which a team-scoped token has.
4. **Domains:** in **Project → Settings → Domains**, assign the production domain to Production. For development, add the dev domain to the project without assigning it, then set `APP_DOMAIN_ALIAS` in the `development` environment. Each development deploy points that domain at the new build.
5. **Git connection:** leave the repository connected. `vercel.json` stops automatic deploys of `main`; pull-request previews (if enabled) still work. A project with no Git connection also works (a Hobby team can't connect a private organization repository): Vercel only accepts branch-scoped variables on a connected project, so the deploy then writes development values to **all** Preview deployments, and there are no pull-request previews.
6. **Production Branch:** in **Project → Settings → Environments → Production → Branch Tracking**, set the branch to `vercel-production`. Vercel refuses Preview variables scoped to its Production Branch, so it can't stay `main`, and it must name a branch that exists. Create `vercel-production` once from `main` (`git push origin origin/main:refs/heads/vercel-production`), after `vercel.json` lists it, and protect it with a ruleset that restricts updates and deletion. `vercel.json` turns off Vercel's own deploys for it; production is deployed only by release tags.

### What the workflow does

| Step                        | Development (push to `main`)                          | Production (tag `v*`)                                                                         |
| --------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Sync variables from GitHub  | Preview, branch `main`                                | Production                                                                                    |
| Pull settings and variables | `vercel pull --environment=preview --git-branch=main` | `vercel pull --environment=production`                                                        |
| Build on the GitHub runner  | `vercel build --environment=preview`                  | `vercel build --environment=production`                                                       |
| Upload and publish          | `vercel deploy --prebuilt --environment=preview`      | `vercel deploy --prebuilt --environment=production`, which goes live on the production domain |
| Domain                      | `scripts/ci/vercel-alias.mjs` → `$APP_DOMAIN_ALIAS`   | The production domain, automatically                                                          |

The app is built separately for each environment from the same commit, because the Supabase URL and keys are compiled into the build.

## 5. Retire `develop`

The old `develop` branch is no longer deployed. Merge anything still on it into `main` through a pull request, then delete it.

## Day to day

### Shipping a change

1. Branch from `main`, open a PR, and merge when CI passes. Development updates automatically.
2. Test on development.

### Releasing to production

When development looks right, tag the commit that's on it. Use the latest `main` commit, or an earlier one whose development deploy succeeded:

```bash
git switch main && git pull
git tag -a v1.4.0 -m "v1.4.0"
git push origin v1.4.0
```

Then approve the deploy under **Actions → Deploy**. Use semantic versions: patch for fixes, minor for features, major for breaking changes. A GitHub release can be drafted from the tag for release notes.

Work that's merged but not ready for clients goes out with the next tag. Keep it behind a feature flag, or don't merge it yet.

### Hotfix

Hotfixes go through `main` like everything else, so production never runs a commit that development didn't:

1. Fix it in a PR into `main`, and merge. Development deploys it.
2. Check it on development, then tag a patch version (`v1.4.1`) and approve.

If `main` already holds work that mustn't reach clients yet, keep that work behind a feature flag (the normal case), or revert it in a PR, release the fix, then restore it in a follow-up PR. The release check deliberately refuses tags that aren't on `main`, so there is no side route to production.

### Rolling back

- **App, fastest:** in Vercel, promote the previous production deployment (Deployments → ⋯ → Promote to Production).
- **App, from the pipeline:** run **Actions → Deploy** on the previous tag with **"App only"** ticked. That skips migrations and functions; an older commit can't run `db push` against a newer schema anyway. Use it only for rollbacks, never to release a new tag.
- **Database:** there are no down migrations. Write a new migration that undoes the change, merge it, and release it like any other change.
- **Edge Functions:** revert the commit on `main` and release, or run `supabase functions deploy <name>` from the previous tag.

## Migrations

- Migrations are forward-only. Name new ones later than every existing one; with one trunk, that's simply "newer than what's on `main`".
- Every migration runs on development before production, from the same commit, in the same order.
