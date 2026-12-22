# Deployment

One environment: every merge to `main` deploys to production. Deploys run from GitHub Actions; nobody deploys from a laptop.

This guide covers local setup, production setup, where secrets live, how the app deploys to Heroku through GitHub Actions, and how to roll back.

```
feature/x ──PR──► main ──automatic──► production
```

| Trigger          | GitHub environment | Supabase project         | App            |
| ---------------- | ------------------ | ------------------------ | -------------- |
| Merge to `main`  | `production`       | the production project   | the Heroku app |
| Pull request     | none               | none (CI only)           | none           |
| Developer laptop | none               | local (`supabase start`) | `npm run dev`  |

There is no staging site, so a pull request is the last check before clients see a change: CI must pass, and anything not ready for clients stays behind a feature flag or unmerged.

## What runs

- **`.github/workflows/ci.yml`** runs on every pull request: lint, format, type check, unit tests, production build (with placeholder values), the authorization suite (`npm run test:authz`), `npm audit --omit=dev --audit-level=high`, and a TruffleHog secret scan.
- **`.github/workflows/deploy.yml`** runs on every push to `main`: the CI checks, then the deploy, in this order:
  - `supabase migration list` and `supabase db push --dry-run` (these stop before anything changes if the project has migrations this commit doesn't), then `supabase db push`, then `supabase functions deploy`, then the app, built and released on Heroku (`scripts/ci/heroku-deploy.mjs`).
  - **Heroku's own GitHub deploys** stay off, so new app code never goes live before its migration.
  - **One deploy at a time**, and a running deploy is never cancelled.
- **`.github/workflows/bootstrap.yml`** is run by hand to finish setting up the Supabase project without opening the Supabase or PayPal dashboards. It does the following:
  - applies pending migrations (on `main` only) and sets the database time zone
  - seeds plans, time zones and storage buckets (Deploy also loads these on every run, with `supabase db push --include-seed`), and checks the storage policies
  - applies the auth settings (site URL, redirect URLs, email templates, SMTP, access token hook, Google sign-in); Deploy applies the same on every run, from `supabase/config.toml` and the GitHub environment
  - creates the PayPal **sandbox** product and plans once, writing their ids into `public.plans`, and registers the PayPal webhook
  - creates the Vault secrets the cron jobs need

  It refuses live PayPal. Running it again changes nothing that is already set up: it never overwrites prices, plans, Vault secrets or a hook that points elsewhere.

## Where secrets live

**The GitHub `production` environment is the one place to set values.** Every deploy copies the app variables into the Heroku app's config vars and the Edge Function secrets into Supabase (`scripts/ci/sync-env.mjs`), so nobody edits them in the Heroku or Supabase dashboards. A value edited there is overwritten by the next deploy.

GitHub never shows a secret again after it's saved, so the master copy of every value is kept in the team password manager: a Local vault (local and sandbox credentials, shared with all developers) and a Production vault (as few people as possible). Update a value there first, then in GitHub, then run **Actions → Deploy**. Never commit a secret; every `.env` file except `.env.example` is git-ignored.

| What                                                                                                                                                              | Local                                         | Production                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | --------------------------------------------------------------- |
| App variables: `NEXT_PUBLIC_SUPABASE_URL`/`ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_MANAGEMENT_TOKEN`, `PLATFORM_ADMIN_EMAILS`, Sentry, PayPal client ID | `.env.local`, from `supabase start`           | GitHub → Environments → `production` (synced to the Heroku app) |
| Edge Function secrets: `PAYPAL_*`, `GOOGLE_*`, `FROM_EMAIL`, `FRONTEND_URL`                                                                                       | `.env.local`, group 7                         | GitHub → Environments → `production` (synced to the project)    |
| Cron secrets: `service_role_key`, `email_jobs_url`, `reconcile_subscriptions_url`, `portal_storage_sweep_url`                                                     | Local Vault, only if you run the crons        | Project → Vault                                                 |
| Deploy credentials: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `HEROKU_API_KEY`, `SUPABASE_DB_URL` (needed while PayPal is a sandbox)                       | Not needed                                    | GitHub → Environments → `production`                            |
| Auth provider settings (Google sign-in, SMTP)                                                                                                                     | Shell variables when running `supabase start` | Project → Authentication                                        |

Rules:

- Developers never hold production secrets. Local work uses local Supabase, PayPal **sandbox** and a **test** Gmail account.
- Anything marked secret below goes in GitHub **secrets**, never **variables**: variables are printed in logs. The deploy refuses a secret stored as a variable.
- The service-role key bypasses all row-level security. Keep it server-side only (never in a `NEXT_PUBLIC_` variable), in Heroku config vars, Supabase Vault and Edge Functions.

### Values in the GitHub environment

The deploy stops before changing anything if a required one is missing, and lists every missing name.

| Name                                                                                                                                                                                                                                                                                | Kind     | Required | Goes to        |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | -------- | -------------- |
| `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `HEROKU_API_KEY`                                                                                                                                                                                                                   | Secret   | Yes      | The deploy     |
| `SUPABASE_PROJECT_REF`, `HEROKU_APP_NAME`                                                                                                                                                                                                                                           | Variable | Yes      | The deploy     |
| `PLATFORM_ADMIN_PASSWORD`: the platform admin account is created with it, and its password reset to it on every deploy                                                                                                                                                              | Secret   | No       | The deploy     |
| `PLATFORM_ADMIN_EMAIL`: that account's email (default `platform-admin@servicedesk-pro.com`); also list it in `PLATFORM_ADMIN_EMAILS`                                                                                                                                                | Variable | No       | The deploy     |
| `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_DOMAIN`, `NEXT_PUBLIC_SITE_NAME`, `NEXT_PUBLIC_SITE_DESCRIPTION`                                                                                                                                                                           | Variable | Yes      | Heroku         |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`                                                                                                                                                                                                                         | Variable | Yes      | Heroku         |
| `SUPABASE_SERVICE_ROLE_KEY`                                                                                                                                                                                                                                                         | Secret   | Yes      | Heroku         |
| `NEXT_PUBLIC_TWITTER_HANDLE`, `NEXT_PUBLIC_PAYPAL_CLIENT_ID`, `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT`                                                                                                                                                | Variable | No       | Heroku         |
| `NEXT_PUBLIC_DEMO_LOGINS` (`true` to show demo sign-in buttons), `NEXT_PUBLIC_DEMO_PASSWORD`, `NEXT_PUBLIC_DEMO_PLATFORM_EMAIL`, `NEXT_PUBLIC_DEMO_PLATFORM_PASSWORD`: sent to every visitor when `NEXT_PUBLIC_DEMO_LOGINS=true`, and the two `PLATFORM` ones need `DEMO_MODE=true` | Variable | No       | Heroku         |
| `DEMO_MODE` (`true` on any site with demo sign-in buttons), `DEMO_RESET_HOURS`; see [Demo mode](#demo-mode)                                                                                                                                                                         | Variable | No       | Heroku         |
| `PLATFORM_ADMIN_EMAILS`                                                                                                                                                                                                                                                             | Either   | No       | Heroku         |
| `SUPABASE_MANAGEMENT_TOKEN`, `SENTRY_AUTH_TOKEN`                                                                                                                                                                                                                                    | Secret   | No       | Heroku         |
| `PAYPAL_BASE_URL`, `PAYPAL_CLIENT_ID`, `PAYPAL_WEBHOOK_ID`, `GOOGLE_CLIENT_ID`, `FROM_EMAIL`, `FRONTEND_URL`                                                                                                                                                                        | Variable | Yes      | Edge Functions |
| `PAYPAL_CLIENT_SECRET`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`                                                                                                                                                                                                              | Secret   | Yes      | Edge Functions |

`SUPABASE_PROJECT_REF` also reaches the app. The deploy also checks that `NEXT_PUBLIC_SUPABASE_URL` belongs to `SUPABASE_PROJECT_REF`, and that the demo platform admin login (`NEXT_PUBLIC_DEMO_PLATFORM_*`) is only set together with `DEMO_MODE=true`. An optional value left empty in GitHub is left as it is on Heroku. The deploy also sets `NEXT_PUBLIC_APP_ENV=production` on Heroku, which Sentry reports as the environment. To change a value, edit it in GitHub and run **Actions → Deploy** on `main`.

### Demo mode

Two separate settings: `NEXT_PUBLIC_DEMO_LOGINS=true` alone shows the demo sign-in buttons, and `DEMO_MODE=true` (server-only) turns on demo behaviour. With `DEMO_MODE` `false` or empty there is no banner, checkout is real PayPal, and nothing is refused. To turn both off on Heroku, delete the `NEXT_PUBLIC_DEMO_*` variables in GitHub and on Heroku itself, and set `DEMO_MODE` to `false` in GitHub: the deploy leaves a deleted or empty value as it is on Heroku. If the data reset was scheduled, also run `npm run demo:disable`; the schedule lives in the database, which doesn't read `DEMO_MODE`.

With the buttons on, the login page sends the demo sign-in values (`NEXT_PUBLIC_DEMO_*`) to every visitor, so everyone has the seeded passwords, the platform admin's included. With `DEMO_MODE=true`:

- Every change in the platform console (block, unblock, soft delete and restore, trial extension, settings and maintenance, plans, roles, refunds, support replies and status, impersonation) is refused with "This action is disabled in the demo." The console still opens and every page still reads.
- Password changes on seeded accounts (those with a `seed_tenant` tag; see `scripts/seed-tenants.mjs`) are refused, in the portal and on the staff reset page. Accounts made by visitors are unaffected. The app has no email-change screen.
- Plan changes apply at once without PayPal. Cancelling a subscription and updating the payment method are refused.
- Workspace ownership can't be transferred. Removing the owner is always refused, and workspaces are only deleted from the console, which is refused above.
- A small "Demo: some actions are disabled" badge shows on every page.

#### Resetting the demo data

Visitors can view and change anything the rules above allow, and the data is put back on a schedule by **pg_cron** in the database (`supabase/schemas/functions/46_demo_reset.sql`). Nothing resets until it is turned on, and `demo:enable` refuses unless `DEMO_MODE=true` and `DEMO_RESET_HOURS` (1-24) are both set, so a database without them never resets. To turn it on, seed the demo and copy it (with `.env` pointing at the project; for a hosted project add `--project-ref <ref>` to each command):

```bash
node --env-file=.env scripts/seed-tenants.mjs --clean --project-ref <ref>
SEED_PASSWORD="$NEXT_PUBLIC_DEMO_PASSWORD" node --env-file=.env scripts/seed-tenants.mjs --apply --project-ref <ref>
npm run demo:enable -- --project-ref <ref>
```

`demo:enable` copies each seeded workspace into the `demo` schema (not exposed by the API) and schedules the `demo-reset` job on `0 */DEMO_RESET_HOURS * * *`: 00:00 UTC and every `DEMO_RESET_HOURS` hours after it, the schedule the banner counts down to. Run it again after any re-seed.

Each run resets only the workspaces a visitor has changed. A workspace counts as changed when a hash of its rows no longer matches the one taken when it was copied or last reset. Sign-ins, the SLA job, the audit log, notifications and other side effects don't count. Untouched workspaces are left alone, so nobody browsing them is signed out. The 00:00 UTC run resets every workspace, so ticket ages and SLA timers never fall more than a day behind.

Resetting a workspace takes well under a second, in one transaction. Its rows and seeded accounts are deleted and its copy is inserted back with triggers off, with every date moved forward by the copy's age so ticket ages and SLA timers look the same as just after seeding. Anything visitors made in it is lost, and anyone signed in to one of its seeded accounts is signed out. Workspaces that visitors sign up for themselves, the platform admin account, and queued mail are not touched.

`npm run demo:status` shows the copy's age, the schedule, the last run and which workspaces have changed. `npm run demo:reset` resets every workspace now (`-- --changed` for only the changed ones), and `demo:disable` stops the job and drops the copy. All of them use the service role key.

| Name (in `production`)                                                                         | Kind     | Default                  |
| ---------------------------------------------------------------------------------------------- | -------- | ------------------------ |
| `DEMO_RESET_HOURS`: hours between resets, 1-24; read by the banner countdown and `demo:enable` | Variable | none: required to enable |

The banner reads `DEMO_RESET_HOURS` from the app's environment and `demo:enable` reads it when it schedules the job; keep the two the same, and run `demo:enable` again after changing it.

The deploy stops if a `NEXT_PUBLIC_DEMO_PLATFORM_*` value is set without `DEMO_MODE=true`, because any visitor could then make real changes in the platform console. The other demo buttons can be on without demo mode. A demo site is public: every visitor can sign in to the seeded accounts, so don't keep real customers on it.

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

## 2. Production setup (deployed from `main`)

### A. Supabase project

1. In the Supabase dashboard, create a project (for example `servicedesk`).
2. Save these to the Production vault: the project ref, the database password, the anon key, the service-role key, and the **session pooler** connection string (from the **Connect** button).
3. If the project already has data, read [E. Existing projects and migration history](#e-existing-projects-and-migration-history) before the first deploy.

### B. GitHub `production` environment

1. Go to **Settings → Environments → New environment** and name it `production`.
2. Under **Deployment branches and tags**, choose "Selected branches and tags" and add the branch `main`.
3. Optional: turn on **Required reviewers**, so every deploy waits for an approval after CI passes.
4. Add these **secrets**, plus the secret app and function values from [Values in the GitHub environment](#values-in-the-github-environment):
   - `SUPABASE_ACCESS_TOKEN`: from Supabase **Account → Access Tokens**, ideally created by a dedicated deploy account.
   - `SUPABASE_DB_PASSWORD`: the database password.
   - `SUPABASE_DB_URL`: the session pooler connection string. The bootstrap workflow uses it, and so does every deploy while PayPal is a sandbox. With live PayPal the deploy doesn't need it.
   - `SUPABASE_SERVICE_ROLE_KEY`, `PAYPAL_CLIENT_ID` and `PAYPAL_CLIENT_SECRET` (from the table) are also read by the bootstrap workflow, for the Vault secrets and the PayPal sandbox plans.
   - `HEROKU_API_KEY`: see [section 3](#3-heroku-deploys-through-github-actions).
5. Add these **variables**, plus the public app and function values from the same table:
   - `SUPABASE_PROJECT_REF`: the project ref.
   - `HEROKU_APP_NAME`: the Heroku app; see section 3.
   - `SUPABASE_REDIRECT_URLS`: the auth redirect URLs, comma or newline separated, for example `https://app.example.com/**`. Deploys and the bootstrap add them to the project's list and never remove entries.
   - `SUPABASE_SITE_URL` (optional): the auth site URL. Defaults to `NEXT_PUBLIC_SITE_URL`.
   - `DB_TIMEZONE` (optional): the database time zone. Defaults to `UTC`.
   - `PAYPAL_PRO_PLAN_ID` and `PAYPAL_BUSINESS_PLAN_ID` (optional, set both or neither): existing **monthly** sandbox plans for the bootstrap to adopt instead of creating its own. They must be active, monthly, USD, priced as in `public.plans`, and under one product. The yearly plans are still created (or reused) under that product.
6. For the auth emails, add the **variables** `SMTP_HOST`, `SMTP_PORT` (465 or 587) and `SMTP_USER`, and the **secret** `SMTP_PASS`.
   - Optional: `SMTP_ADMIN_EMAIL` and `SMTP_SENDER_NAME`. By default the sender is the address and name in `FROM_EMAIL` (`Name<address>` works), and the name falls back to `NEXT_PUBLIC_SITE_NAME`.
   - Gmail (`smtp.gmail.com`, port 587, the account address as the user, and an [app password](https://support.google.com/accounts/answer/185833) as `SMTP_PASS`) works, but it caps daily sends; a transactional provider is better once real customers sign up.
7. For Google sign-in, add the **variable** `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` and the **secret** `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`, from a Google Cloud OAuth client of type "Web application".
   - In that client, add `https://<ref>.supabase.co/auth/v1/callback` under **Authorized redirect URIs**. Google sign-in fails with `redirect_uri_mismatch` until you do.
   - This is a separate client from the Gmail API one (`GOOGLE_CLIENT_ID`), although the same client can serve both.
   - `config.toml` enables Google sign-in, so a deploy without that client fails at **Apply auth settings**.
8. The rest of the values: the Supabase URL and keys, the site URL and domain (`NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_DOMAIN` and `FRONTEND_URL`), the site name and description, the PayPal account, the Gmail account (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` and `FROM_EMAIL`), Sentry, and `PLATFORM_ADMIN_EMAILS` set to a real admin's login, never a seeded demo account.

### C. Repository rules

In **Settings → Rules → Rulesets**, protect **branch `main`**: require a pull request and the `Lint, types, tests, build`, `Authorization suite` and `Dependency and secret scan` checks, and block force pushes and deletion. Every merge goes straight to clients, so this is the only gate.

### D. First deploy and one-time database setup

1. Set up the Heroku app ([section 3](#3-heroku-deploys-through-github-actions)).
2. Merge to `main`, or run **Actions → Deploy** on `main`. The deploy builds the whole schema from the migrations, loads plans, time zones and buckets, and applies the auth settings: the access token hook, Google sign-in and the email templates as `supabase/config.toml` sets them, plus the site URL, redirect URLs and SMTP from the GitHub environment. With a PayPal **sandbox** it also creates the product and Pro / Business plans on the first deploy (later deploys only check them), writes their ids into `public.plans`, and registers the PayPal webhook, giving its id to the Edge Functions. This works from an empty database because migration `20260810045832` records the platform's default grants and `20260831162650` was made safe to re-run.
3. Run **Actions → Bootstrap database → Run workflow** on `main`. In one run it:
   - checks the seeds, the storage policies and the access token hook's function and grants, and re-applies the auth settings (the same step Deploy runs)
   - creates the Vault secrets the cron jobs need (Deploy doesn't); migration `20261112110000` schedules the reconcile job with `service_role_key` and `reconcile_subscriptions_url`
   - checks the PayPal sandbox plans and webhook, the same way Deploy does

   The run summary lists the PayPal ids. If a step fails, fix the cause and run it again. With live PayPal the bootstrap stops at its PayPal check: create the Vault secrets by hand instead, and set up PayPal as in step 6.

4. If a deploy warns that `PAYPAL_WEBHOOK_ID` differs from the project's webhook, copy the id it prints into the GitHub environment. The functions already use the right id; this only stops the warning, since a workflow can't write its own GitHub variables.
5. Optional: email-to-ticket. Set up the Google Cloud side and the variables in [email-to-ticket.md](email-to-ticket.md). The bootstrap run above already created its Vault secret (`email_ingest_url`).
6. Only for live PayPal (`PAYPAL_BASE_URL=https://api-m.paypal.com`): in PayPal **live**, set `plans.code` of Pro and Business (seeded as `PAYPAL-PENDING-PRO` / `PAYPAL-PENDING-BUSINESS`) to your live plan IDs and `plans.paypal_product_id` to their product, register `https://<ref>.supabase.co/functions/v1/paypal-webhook` as the webhook URL, and put its ID in the GitHub environment as `PAYPAL_WEBHOOK_ID`. Subscribe the webhook to every event in `WEBHOOK_EVENTS` in `scripts/ci/bootstrap/paypal-sandbox.mjs`, including `PAYMENT.CAPTURE.REFUNDED` and `CUSTOMER.DISPUTE.CREATED` / `RESOLVED`.
7. Annual prices (optional). With a sandbox account the deploy creates the yearly plans and writes their IDs, so only the `is_active = true` part of step 2 below is needed. The rows `Pro Annual` and `Business Annual` are seeded **inactive** with `PAYPAL-PENDING-*-ANNUAL` codes. For each tier you want to sell yearly:
   1. In PayPal, create a plan that bills **every 1 YEAR**, under the **same product** as the monthly plans. Monthly ↔ annual switches revise the customer's agreement, and PayPal only revises between plans of one product.
   2. Point the annual row at that plan and offer it. There is no screen for this; run it against the database:
      ```sql
      update public.plans
      set code = 'P-…', paypal_product_id = '<monthly plans' product id>', is_active = true
      where name = 'Pro Annual';   -- and again for 'Business Annual'
      ```
      The annual price is fixed: **20% off twelve monthly payments, rounded up to a price ending in 9** (Pro $29/mo → $279/yr, Business $59/mo → $569/yr). The PayPal plan must charge exactly that.
   3. Clear the landing page's cached prices by redeploying, or wait 5 minutes. Customers then see a Monthly / Annual switch on the plans page and the landing page. **Deprecate** on the monthly plan in Platform → Plans hides its annual price too.

   Don't change `code` or `price_amount` of an annual row that workspaces are billed on: their PayPal agreements are on the old plan. Hide it (`is_active = false`) and create a new plan instead.

8. Optional: the public demo. Set the demo values ([Demo mode](#demo-mode)), deploy, then seed and run `demo:enable` as described there.
9. Check it end to end: open the site, create a workspace at `/setup`, raise a ticket, confirm the email arrives, make a payment, upload an avatar, assign a ticket and sign in as a customer. After the next hourly run, `select status_code from net._http_response order by created desc limit 20;` should show 200s from `reconcile-subscriptions`.

### Billing behaviour to know

- **Monthly → annual** and **annual → monthly** are scheduled for the renewal date: the agreement is revised straight away, nothing is charged that day, and PayPal bills the new price from the next billing date. The customer can undo the switch until then.
- **Upgrades within annual** charge the yearly difference **prorated** over what is left of the paid year. Upgrades within monthly charge the plain monthly difference, as before.
- **Cancelling an annual plan** keeps access until the end of the paid year, with no refund. The hourly `reconcile-subscriptions` run sends billing admins a **renewal reminder** (in-app and email) 7 days before each annual charge.
- **Refunds** are issued by platform admins from **Platform → Billing → subscription → Invoices → Refund** (full or partial, optionally ending access). Refunds made in the PayPal dashboard sync back through the webhook. Each refund is in the workspace's audit log, and the invoice shows "Partially refunded" / "Refunded".

### E. Existing projects and migration history

Before a project's first deploy from this workflow, run `supabase migration list` against it. Every version listed as applied on the remote must exist in `supabase/migrations/`. `supabase/config.toml` mentions `20260918120000`, which is not in this repository. If a project has it, the dry-run step stops the deploy. Decide what that migration was before using `supabase migration repair`; don't repair it blind.

## 3. Heroku deploys through GitHub Actions

GitHub Actions deploys the app to Heroku after the database and functions are updated. Heroku's own GitHub integration stays disconnected (or connected with automatic deploys off), so Heroku never builds code before its migration has run.

### One-time setup

1. **App:** create one app, for example `servicedesk`, in the region closest to the Supabase project. The Node.js buildpack is picked automatically from `package.json`, and the `Procfile` starts `next start`, which listens on Heroku's `$PORT`.
2. **Dynos:** use Basic or larger. Eco dynos sleep, so the first request after a pause is slow and the deploy's health check can time out. Every dyno runs the same build, so running more than one is fine.
3. **API key:** with a dedicated deploy account that is a collaborator on the app, run `heroku authorizations:create -d "GitHub deploy"` and add the token to the GitHub environment as the secret `HEROKU_API_KEY`. Add the app's name as the variable `HEROKU_APP_NAME`.
4. **Config vars:** set nothing in Heroku. Each deploy writes the GitHub environment's app values to the app before it builds.
5. **Domains:** `heroku domains:add app.example.com -a <app>`, then point a DNS CNAME at the DNS target Heroku prints, and turn on `heroku certs:auto:enable`. Workspace subdomains (`acme.example.com`) also need `heroku domains:add "*.example.com"` and a wildcard certificate added with `heroku certs:add`, because Heroku's automatic certificates don't cover wildcards. Subdomain routing is off on `*.herokuapp.com`, the same as it was on `*.vercel.app`.

### What the workflow does

1. `sync-env.mjs heroku` writes the GitHub environment's app values to the app's config vars, in one release.
2. `heroku-deploy.mjs` packs the commit with `git archive`, uploads it as a Heroku source, and starts a build through the Platform API. Heroku builds with the config vars just written, which matters because the Supabase URL and keys are compiled into the build. The build log shows in the Actions run.
3. It waits until the release succeeds and the app answers over HTTP.

Heroku's router ends a request with no response after 30 seconds. Pages stream, so this only matters for a slow server action or route handler.

## Day to day

### Shipping a change

1. Branch from `main`, open a PR, and merge when CI passes and it has been reviewed.
2. The merge deploys to production. Watch **Actions → Deploy** until it finishes, then check the change on the site.

Work that's merged but not ready for clients must stay behind a feature flag, or not be merged yet.

### Rolling back

- **App, fastest:** `heroku rollback -a <prod app>` (or **Activity → Roll back to here** in the dashboard). It restores the earlier build and the config vars it ran with.
- **App, through a PR:** revert the bad change in a pull request and merge it. That deploys like any other change, and keeps `main` matching what runs. (Deploy's **"App only"** option, which skips migrations and functions, is for running it by hand on an older tag; the `production` environment must then allow that tag under **Deployment branches and tags**.)
- **Database:** there are no down migrations. Write a new migration that undoes the change, and merge it like any other change.
- **Edge Functions:** revert the commit on `main`, or run `supabase functions deploy <name>` from an earlier commit.

## Migrations

- Migrations are forward-only. Name new ones later than every existing one; with one trunk, that's simply "newer than what's on `main`".
- Every migration runs in a pull request's CI first (the authorization suite builds the schema from scratch), then on production when the PR merges. Test risky ones against a local copy (`supabase start`) before merging.
