# Showcase improvement plan

Written 2026-12-14, revised 2026-12-15. Based on [the showcase readiness audit](showcase-audit.md) of 2026-12-14.

The 2026-12-15 revision: T01 now covers a second DOMPurify advisory; T07, T12, T13 and T18 had steps that would not work as written and are corrected; and a new Tier 5 (T23–T25) covers the audit FAILs the plan used to leave out, so every FAIL in the audit now has a task.

## Why this plan exists

This app is shown to prospective clients, mostly small and mid-sized businesses in the US and UK, as proof of how we build software. A client opens the live demo and clicks through it, and their technical reviewer may read the code.

From a young vendor, clients want to see:

- a product that works without breaking
- a demo that looks like their own day-to-day work
- visible signs of safety: privacy and terms pages, a proper domain, no stray emails
- evidence of speed and quality, backed by numbers
- clean, documented code they could hand to another team
- a sensible answer to "where's the AI?"

The engineering underneath is already strong: tenant isolation is proven by 266 automated attack tests, and billing, SLAs, the portal, the console and the AI assistant all exist. What lets it down is what a buyer sees in the first five minutes. This plan fixes that, in priority order.

## How to work through it

- Do the tiers in order. **Tier 1 must be finished before the demo is shown to anyone.**
- One task per branch and pull request. Name branches `showcase/<task-id>-<short-name>`, for example `showcase/T03-demo-mode`.
- Before opening a pull request, run `npm run lint`, `npx tsc --noEmit`, `npm test` and `npm run build`. If you touched SQL, also run `npm run test:authz`. For UI changes, run `npm run e2e:stack && npm run test:e2e` once T08 is done.
- Read `README.md` ("Read this first") and `AGENTS.md` before changing framework code. This Next.js version differs from older ones. Its docs are in `node_modules/next/dist/docs/`.
- When a task closes an audit item, change that item's status in `docs/showcase-audit.md` in the same pull request, with the new evidence.
- The **Owner decision** tasks need an answer from the project owner before you start. Ask early.

## Summary

| Task | Tier | What                                               | Audit IDs                                 | Effort   | Needs decision   | Completed  |
| ---- | ---- | -------------------------------------------------- | ----------------------------------------- | -------- | ---------------- | ---------- |
| T01  | 1    | Upgrade DOMPurify                                  | SEC-13                                    | 15 min   | —                | Yes        |
| T02  | 1    | Retire the old cron secret                         | SEC-01                                    | 30 min   | Dashboard access | Unverified |
| T03  | 1    | Demo mode: read-only console, locked demo accounts | SEC-16                                    | 1 day    | Yes              | Yes        |
| T04  | 1    | Nightly demo data reset                            | WF-06                                     | 4–6 h    | —                | Yes        |
| T05  | 1    | Stop demo auth emails reaching real domains        | WF-10                                     | 1–2 h    | —                | No         |
| T06  | 1    | Custom domain and "reference build" label          | DEP-11, DOC-07                            | 2 h      | Yes              | Partly     |
| T07  | 1    | LICENSE, privacy and terms pages                   | DOC-08, DOC-09, AI-01                     | 4–6 h    | Yes              | Yes        |
| T08  | 1    | Fix the e2e stack script on macOS                  | TEST-04                                   | 30 min   | —                | Unverified |
| T09  | 2    | Staff home dashboard                               | new                                       | 1–2 days | —                | Yes        |
| T10  | 2    | Sort the ticket queue by urgency                   | DES-05                                    | 3–5 h    | —                | Yes        |
| T11  | 2    | Billing that works in the demo                     | WF-02                                     | 4–8 h    | —                | Yes        |
| T12  | 2    | Fix the demo sign-in tiles                         | WF-05, WF-11                              | 1 h      | —                | Yes        |
| T13  | 2    | One date format and consistent wording             | WF-12, DES-07                             | 1 day    | —                | Partly     |
| T14  | 2    | Phone and tablet check                             | DES-02                                    | 4 h      | —                | No         |
| T15  | 3    | Email to ticket                                    | new                                       | 4–6 days | Yes              | Yes        |
| T16  | 3    | AI help for agents                                 | new, AI-01, AI-05, AI-06                  | 3–5 days | Yes              | Partly     |
| T17  | 3    | Simple knowledge base                              | new, WF-11                                | 3–4 days | —                | Yes        |
| T18  | 4    | Fresh measurements and a case study                | PERF-01, PERF-05, PERF-09, DOC-04, DOC-05 | 1–2 days | —                | Partly     |
| T19  | 4    | Demo script and video                              | DOC-06                                    | 1 day    | —                | Yes        |
| T20  | 4    | Security one-pager                                 | —                                         | 3 h      | —                | Partly     |
| T21  | 4    | README screenshots and diagram                     | DOC-01, DOC-03                            | 3 h      | —                | No         |
| T22  | 4    | Make CI real protection                            | CI-03, CI-09, TEST-03                     | 4–6 h    | Repo admin       | Partly     |
| T23  | 5    | Close the open security gaps                       | SEC-05, SEC-06, SEC-11, SEC-15            | 1–2 days | —                | Yes        |
| T24  | 5    | Operations basics                                  | OPS-01, OPS-02, OPS-07, DEP-06, DEP-07    | 1–2 days | Dashboard access | No         |
| T25  | 5    | Code health                                        | ARCH-03, ARCH-09, ARCH-11, TEST-06        | 1–2 days | —                | No         |

### Status check, 2026-12-17 (T16–T25)

Checked against the code on `feat/showcase-improve`, including uncommitted work.

- **T16 Partly.** Summarise, suggest reply and triage exist with the "AI suggestion" label, a per-plan daily cap and token logging in `ai_usage_events`, and 27 eval cases in `src/features/chatbot/evals/`. Missing: the eval score recorded in `docs/` (AI-06 still FAIL in the audit).
- **T17 Yes.** Articles with RLS, staff pages, portal Help, the assistant's `search-help-articles` tool and authz cases 90–91.
- **T18 Partly.** The case study is a public page (`/case-study`, `src/app/case-study/page.tsx`), not `docs/case-study.md`. Missing: `@vercel/speed-insights`, Lighthouse results and a fresh k6 run; the newest load result is still 2026-11-05.
- **T19 Yes.** `docs/demo-script.md` gives the ten-step, five-minute demo, and the README links the five role walkthrough videos (`public/*.webm`), which also play on the case study page. They are five short recordings, one per role, rather than one 2–3 minute video.
- **T20 Partly.** The security tracker has been brought in line with the code (uncommitted). Missing: `docs/security-overview.md`.
- **T21 No.** No `docs/images/` screenshots, and the chatbot variables aren't in the README's environment tables.
- **T22 Partly.** `.github/dependabot.yml`, the CI e2e job and the create-and-assign test exist (CI job uncommitted). Missing (repo admin): the `main` ruleset requires no status checks, and there is no `v*` tag ruleset.
- **T23 Yes.** Active-membership write policies, the `resendInvite` rank check, bucket MIME types, and console changes written to the audit table.
- **T24 No.** No `/api/health` route, no request ID in `src/proxy.ts`, and `docs/deployment.md` has no backup, spend-limit or teardown sections.
- **T25 No.** No migration indexing `attachments(ticket_id)`, `attachments(message_id)` or `memberships(user_id)`; no `deno check` in CI; no coverage thresholds; no `docs/adr/`.

## Owner decisions needed

Get these answered before starting the related tasks:

1. **T03:** Should the public demo show a Platform Admin sign-in tile at all? The recommendation is yes, but read-only.
2. **T06:** Which custom domain will the demo use?
3. **T07:** Which licence? For a showcase repository, "all rights reserved" (proprietary) or MIT are the usual choices. Who is named as the operator on the privacy page?
4. **T15:** How does incoming email arrive: Gmail API polling (already used for sending), or an inbound-email service with a webhook?
5. **T16:** Which AI model, and what monthly spend cap per workspace?

---

## Tier 1: Before anyone sees the demo

### T01: Upgrade DOMPurify (SEC-13)

**Why.** DOMPurify 3.4.17, pulled in by jsPDF, has two high-severity advisories (GHSA-hrxw-jjj6-2g2j, and GHSA-qm7q-q8h9-jg8q, published after the audit and fixed only in 3.5.0). `npm run audit` fails, so CI fails on every pull request until this is fixed.

**Do.**

1. Run `npm audit fix`. Check `npm ls dompurify` shows 3.5.0 or later (3.5.1 is current); 3.4.18 fixes only the first advisory. If jsPDF doesn't take it, add an `overrides` entry for `dompurify` at `^3.5.0` in `package.json`.
2. The same `npm audit fix` clears the low `minimatch` advisory (production tree, under `glob`) and the development-only ones (the critical `cross-spawn` and four moderate).
3. Export a report PDF from the Reports page to confirm jsPDF still works.

**Files.** `package.json`, `package-lock.json`.

**Done when.** `node scripts/audit.mjs` exits 0, `npm audit` shows no high or critical issues, and the report export still works.

### T02: Retire the old cron secret (SEC-01)

**Why.** A `CRON_SECRET` value starting `4da9` is in the public git history (commit `2017141`). The code no longer uses it, but nobody has confirmed it was deleted.

**Do.**

1. In the Supabase dashboard for **both** projects, open Edge Functions → Secrets and Vault. Delete any `CRON_SECRET`, and anything else whose value starts `4da9`.
2. Scheduled functions should keep `verify_jwt = true` (`supabase/config.toml:470-476`), so nothing should break. Confirm the next cron run of `email-jobs` succeeds.
3. Record the date and what was removed in `docs/security/security-remediation-tracker.md`.

**Done when.** The secret is gone from both projects, and the tracker records it.

### T03: Demo mode (SEC-16)

**Why.** When demo sign-ins are on, the platform-admin password is built into the browser bundle. Any visitor can sign in to the console and block workspaces, switch on maintenance mode or change plans. Demo users can also change shared passwords, which breaks sign-in for the next visitor.

**Do.**

1. Add a **server-only** flag, `DEMO_MODE=true`. Read it in `src/config/server-env.ts`, add it to `.env.example` and `scripts/ci/sync-env.mjs`, and document it in `docs/deployment.md`.
2. In `scripts/ci/sync-env.mjs`, fail the sync if `DEPLOY_ENV` is `production` and `DEMO_MODE` or any `NEXT_PUBLIC_DEMO_*` value is set.
3. When `DEMO_MODE` is on:
   - Every write action in the platform console refuses with a friendly message: "This action is disabled in the demo." That covers `src/features/platform-admin/actions/*.actions.ts`, including block, soft delete, settings and maintenance, plans, roles, refunds and impersonation. Put one helper, such as `assertNotDemo()`, in `src/lib` and call it at the top of each action.
   - Password and email changes on seeded accounts refuse, in the portal (`src/features/portal/services/portal.service.ts:951`) and on the staff side. Seeded accounts carry the `seed_tenant` tag; see `scripts/seed-tenants.mjs`.
   - Removing the workspace owner, transferring ownership and deleting the workspace refuse.
4. Show a small "Demo: some actions are disabled" banner when the flag is on.

**Files.** `src/config/server-env.ts`, `scripts/ci/sync-env.mjs`, `src/features/platform-admin/actions/*`, `src/features/portal/services/portal.service.ts`, `src/features/auth/services/auth.service.ts`, `docs/deployment.md`.

**Done when.** On a demo build, the Platform Admin tile opens the console, every change there shows the demo message, and a demo customer can't change their password. A unit test covers `assertNotDemo()`. A production sync with `DEMO_MODE` set fails.

### T04: Nightly demo data reset (WF-06)

**Why.** Visitors' changes stay forever, and ticket ages and SLA clocks drift, so after a few weeks the demo looks stale.

**Do.**

1. Add `.github/workflows/demo-reset.yml`, triggered by a nightly `schedule` and by hand with `workflow_dispatch`. Use the **development** GitHub environment. Run:
   - `node scripts/seed-tenants.mjs --clean --project-ref <ref>`
   - `node scripts/seed-tenants.mjs --apply --project-ref <ref>`
2. Take the secrets from that environment (Supabase URL, service role key, `SEED_PASSWORD`). Never run it against production: check `DEPLOY_ENV`, or hard-code the development environment.
3. Make sure the platform admin's password is left alone (the seed already does this) and that `NEXT_PUBLIC_DEMO_PASSWORD` matches `SEED_PASSWORD`.
4. Document it in `docs/deployment.md` and the README "Seed data" section.

**Done when.** A manual run of the workflow rebuilds the demo, sign-in with each tile works afterwards, and the schedule is visible in GitHub Actions.

### T05: Stop demo auth emails reaching real domains (WF-10)

**Why.** Our own mail sender skips demo domains (`supabase/functions/_shared/gmail.ts:347`), but Supabase Auth's invite and password-reset emails don't. "Forgot password" on a demo address can email a real company.

**Do.**

1. In `supabase/functions/email-jobs/index.ts`, call `isDemoEmail(email)` before `inviteUserByEmail` (line 176) and `resetPasswordForEmail` (line 230). For demo addresses, mark the job done and log "skipped demo address".
2. Add the platform-admin domain (`servicedesk-pro.com`) to `supabase/functions/_shared/demo-email-domains.ts`.
3. With T03's `DEMO_MODE` on, refuse invites to any domain that isn't a demo domain.
4. Correct the README sentence "demo actions never email anyone" (`README.md:667`) if anything still can.

**Done when.** A reset requested for `dana.whitfield@northfieldclinic.com` is skipped (check the `email_jobs` row), and an invite to a real address is refused in demo mode.

### T06: Custom domain and "reference build" label (DEP-11, DOC-07)

**Why.** A default `*.vercel.app` address looks unfinished, and the landing page reads like a live commercial product. Clients should know it's a reference build.

**Do.**

1. Assign the chosen domain in Vercel (Settings → Domains), and update `NEXT_PUBLIC_SITE_URL` and `APP_DOMAIN_ALIAS` in the GitHub environment.
2. Add a short line to the landing footer (`src/app/page.tsx:471-552`) and the top of the README: "Reference build: a working demonstration of a multi-tenant help desk. All companies and people in the demo are fictional."
3. Name the demo URL in the README.

**Done when.** The demo opens on the custom domain with a valid certificate, and both the footer and the README carry the label.

### T07: LICENSE, privacy and terms pages (DOC-08, DOC-09, AI-01)

**Why.** The repository is public with no licence, and the site has no privacy or terms pages. UK and US visitors expect both, and a reviewer checks for them first. The chat assistant sends customer messages to an AI provider without saying so.

**Do.**

1. Add `LICENSE` (the owner chooses which), and a `license` field in `package.json`.
2. Add `src/app/privacy/page.tsx` and `src/app/terms/page.tsx`, with plain-English pages. The privacy page should cover:
   - what is collected
   - Sentry error reporting
   - the AI provider receiving chat messages
   - email sending
   - no analytics or advertising cookies (only sign-in cookies)
   - a contact address
3. Link both pages from the landing footer and the portal footer.
4. Change the chat chip from "Automated assistant" to "AI assistant" (`src/features/chatbot/components/portal-chat-widget.tsx:518-521`), and add a one-line note: "AI can make mistakes. Check important details." In the Privacy rule of `src/features/chatbot/lib/prompt.ts:22`, let the assistant say it is an AI assistant when asked. It can keep the model name and its configuration private.

**Done when.** `/privacy` and `/terms` load and are linked from both footers, `gh repo view` shows a licence, and the chat shows the AI label.

### T08: Fix the e2e stack script on macOS (TEST-04)

**Why.** `npm run e2e:stack` fails on a stock Mac: `sed -i -E` at `scripts/e2e-stack.sh:31` reads `-E` as the backup suffix. Nobody can run the browser tests locally on a Mac.

**Do.** Change it to `sed -i.bak -E …` and delete `config.toml.bak` afterwards, or use `perl -pi -e`. Test it on macOS and on Linux (CI).

**Done when.** `npm run e2e:stack && npm run test:e2e` passes on a Mac. If `supabase start` fails because other local Supabase stacks are running, stop those first and add a note to the README.

---

## Tier 2: Make the first five minutes land

### T09: Staff home dashboard (new)

**Why.** Staff currently land on the ticket list. A help desk buyer's first question is "what needs attention right now?" A home screen with live numbers answers it and makes a strong opening for the demo.

**Do.**

1. Add `src/app/(app)/[tenantSlug]/(base-layout)/home/page.tsx`, with `loading.tsx`, plus a service in `src/features/reports/` or a new `src/features/home/`.
2. Show:
   - open tickets, broken down by status
   - tickets at risk of missing their SLA, or already breached
   - average first response time over the last 7 days
   - customer satisfaction over the last 30 days (the data exists; see `summariseCsat` in reports)
   - "My open tickets", the five nearest SLA deadlines with links
3. Aggregate in SQL or an RPC rather than reading every row (see audit PERF-06).
4. Add it to `TENANT_ROUTES`, `SHIPPED_TENANT_ROUTES` and the sidebar (`src/lib/tenancy.ts`, `src/components/shared/layout/app-sidebar.tsx`). Make it the landing page for staff roles. Billing Admins keep their current landing page.
5. Respect plan gates: Free plans may see a reduced version.
6. Follow `ui-guide.md` and use the existing card and skeleton components.

**Done when.** Each staff demo tile lands on Home with real numbers, it loads in under a second locally, and there is an e2e test for "Home shows SLA at-risk tickets".

### T10: Sort the ticket queue by urgency (DES-05)

**Why.** The queue opens sorted by subject A–Z (`src/features/tickets/components/tickets-table.tsx:448`) and can sort only by subject or created date (`src/features/tickets/services/tickets.service.ts:353`).

**Do.**

1. Allow sorting by SLA due, priority, last updated and created date, all done in the database query.
2. Make the default sort SLA due (soonest first), then priority.
3. Make the column headers clickable, and show an "at risk" or "breached" marker.
4. Remember the user's choice in the URL, as the filters already do.

**Done when.** The queue opens with the most urgent ticket at the top, every sortable column works with pagination, and the e2e tests are updated.

### T11: Billing that works in the demo (WF-02)

**Why.** Seeded workspaces have PayPal IDs that don't exist, so changing plan or cancelling errors (`README.md:699`). Tenant Admins and Billing Admins hit a dead end.

**Do.** With `DEMO_MODE` on, make plan change, cancel and payment-method update either:

- **(preferred)** simulate success: update the plan in the database and show the normal success message, labelled "Demo: no payment taken", or
- show a clear explanatory state instead of the PayPal button.

Keep the real PayPal path unchanged when `DEMO_MODE` is off.

**Files.** `src/features/billing/*`, `src/features/billing/services/billing.service.ts`.

**Done when.** The Billing Admin tile can upgrade, downgrade and cancel without an error, and T04's nightly reset puts it back.

### T12: Fix the demo sign-in tiles (WF-05, WF-11)

**Why.** The tiles are the first thing a client reads, and they contain mistakes.

**Do.** In `src/features/auth/demo-accounts.ts`:

1. The Manager tile says "Juniper Ridge Energy" but signs in as a Cedar Health Group manager (line 82). Correct the organisation.
   The tile's account is `brandon.murphy@cedarhealthgroup.com` (line 94).
2. The Manager tile promises "Review the audit log", but Cedar is on the Pro plan, where the audit log is locked. Remove the line, or switch the tile to the Juniper manager (`emily.johnson@juniperridgeenergy.com`, Business plan).
3. Remove promises of features that don't exist: "Knowledge base, macros and templates" (line 110) and "Branding, channels, integrations and security" on the Tenant Admin tile (line 67; keep "Branding", which exists). Bring them back only when T17 or other work ships them.
4. Add a **Billing Admin** tile (`ryan.nguyen@cedarhealthgroup.com` or `ashley.washington@juniperridgeenergy.com`).

**Done when.** Every line on every tile is true when you sign in with it.

### T13: One date format and consistent wording (WF-12, DES-07)

**Why.**

- Dates use `en-US` in 53 places, `en-GB` in 15 (including the customer portal), and the browser locale elsewhere, so an agent and their customer see different formats.
- The interface mixes "organization" and "organisation", "canceled" and "cancelled", "Log in" and "Sign in", and calls the same thing a tenant, a workspace and an organisation.

**Do.**

1. Add one formatter module, such as `src/lib/format-date.ts`, that formats with the **workspace's** locale and time zone. Add a locale setting to the workspace (`en-US` default, `en-GB` option) if one doesn't exist. Replace every hard-coded `toLocale*String("en-US" | "en-GB")` and `Intl.DateTimeFormat` with it.
2. Choose US English for interface text and use it everywhere. Use "Sign in" throughout. Use "workspace" in all customer-facing text, never "tenant".
3. Search with `rg -i "organisation|cancelled|centre|log in|tenant" src -g '*.tsx'`. "tenant" matches many code identifiers: change only text a user can see.

**Done when.** One formatter is used everywhere, a UK workspace shows `14/12/2026` and a US workspace shows `12/14/2026` on every screen, and the search above finds no inconsistencies in user-facing text.

### T14: Phone and tablet check (DES-02)

**Why.** Clients often open demo links on a phone.

**Do.**

1. Check the landing page, sign-in, Home, ticket queue, ticket detail, the portal requests list and detail, and the console tenants list at 375, 768 and 1280 px wide. Fix any horizontal scrolling or overlap.
2. Add a mobile Playwright project (iPhone 13) for the portal and sign-in screens in `playwright.config.ts`, and include it in the visual tests.

**Done when.** No horizontal scroll at 375 px on those screens, and the mobile project passes.

---

## Tier 3: Features buyers expect from a help desk

### T15: Email to ticket (new)

**Why.** The most common question from a help desk buyer: "Can my customers just email support@?" Today they can't. Tickets come only from the portal, guest forms and staff.

**Do (once the owner has chosen how email arrives).**

1. Give each workspace a support address (for example `<slug>@<inbound domain>`), stored on the workspace.
2. For each incoming email:
   - Find or create the customer by sender address, within that workspace only.
   - Create a ticket, or add a reply if the subject carries a ticket reference such as `[#1234]` or the `In-Reply-To` header matches.
   - Store attachments in the private `ticket-attachments` bucket, with the same size and type rules.
3. Put outgoing notification replies in the same thread, with the ticket reference in the subject.
4. Protect it:
   - verify the inbound webhook's signature
   - make processing idempotent on `Message-ID`
   - rate-limit per sender
   - ignore auto-replies (`Auto-Submitted` header)
   - never let one workspace's mail reach another
5. Add authz tests for the cross-workspace cases, and a unit test for the threading.
6. In demo mode, accept mail only for demo workspaces.

**Done when.** An email to a workspace's address creates a ticket, a reply threads onto it, the authz suite covers it, and it's documented in the README and `docs/deployment.md`.

### T16: AI help for agents (new; AI-01, AI-05, AI-06)

**Why.** AI exists only in the customer portal today. Buyers expect AI help for their agents, and it's the strongest answer to "where's the AI?"

**Do.** Reuse the provider setup in `src/features/chatbot/providers/`.

1. **Summarise thread:** a button on the ticket page that gives a 3–5 line summary of the conversation.
2. **Suggest reply:** a draft reply in the editor that the agent edits and sends. It must never send on its own.
3. **Triage suggestion:** a suggested priority and tags for new tickets, which the agent accepts with one click.
4. Label everything "AI suggestion". Send only the ticket's own messages, never other tickets or other workspaces.
5. Add a per-workspace daily cap. Log input and output tokens per workspace (the response's `usage` field).
6. Add a small evaluation set (20–30 cases) in `src/features/chatbot/evals/` with expected outcomes, and record its score in `docs/`.
7. Make it a plan feature, for example Pro and Business.

**Done when.** All three actions work on the demo, every output is labelled and needs an agent's action, token use is logged, and the evaluation score is recorded.

### T17: Simple knowledge base (new; WF-11)

**Why.** The route is already reserved (`TENANT_ROUTES.KNOWLEDGE_BASE`, `src/lib/tenancy.ts:160`), and buyers expect self-service articles. It also gives the portal assistant real content to answer from.

**Do.**

1. Add an `articles` table with RLS by workspace, through a migration plus `supabase/schemas` files. Fields: title, body (markdown), category, status (draft or published) and author.
2. Staff pages to list, create, edit and publish articles. Managers and above can publish.
3. In the portal, show published articles under Help, with search.
4. Give the portal assistant a read-only tool to search published articles.
5. Add authz tests: other workspaces can't read drafts or articles. Seed 5–8 articles for each demo workspace.
6. Add the route to `SHIPPED_TENANT_ROUTES`.

**Done when.** Staff can publish an article, customers can find it in the portal, the assistant can cite it, and the authz suite covers it.

---

## Tier 4: The sales package around the demo

### T18: Fresh measurements and a case study (PERF-01, PERF-05, PERF-09, DOC-04, DOC-05)

**Do.**

1. Install `@vercel/speed-insights` and add it to the root layout.
2. Run Lighthouse (mobile and desktop) on the landing page, sign-in, Home, the ticket queue and the portal. Save the scores with the date in `docs/performance/lighthouse-<date>.md`. Aim for LCP ≤ 2.5 s, INP ≤ 200 ms and CLS ≤ 0.1.
3. Re-run the k6 load test and save it in `docs/load-testing/k6-results-<date>.md`. `scripts/load-test.sh` refuses any non-local Supabase URL by design, so either:
   - run `LOAD_BUILD=1 npm run test:load -- load` on the local e2e stack (after T08), adding write requests to `load/servicedesk.js`, or
   - add an explicit opt-in (for example `LOAD_TARGET=preview`) that accepts a preview URL and still refuses production, then run it against a preview deployment.
     Say which one in the results file.
4. Write `docs/case-study.md`, one page: problem, solution, architecture (link the diagram), the measured results above, and the security proof (266 isolation tests). Label it a reference build.

**Done when.** Dated results are in `docs/`, and the case study cites them.

### T19: Demo script and video (DOC-06)

**Do.**

1. Write `docs/demo-script.md`: a 10-step, 5-minute walkthrough. Suggested order:
   - Home
   - an urgent ticket
   - reply and internal note
   - SLA clock
   - the customer's view in the portal
   - the chat assistant drafts a request
   - AI suggestions for the agent
   - reports
   - branding
   - billing
2. Record a 2–3 minute screen video following it, and link it from the README.

**Done when.** Someone new can give the demo from the script alone.

### T20: Security one-pager

**Do.** Write `docs/security-overview.md` for a client's technical reviewer, in plain language:

- how workspaces are isolated (row-level security in the database)
- the 266-case attack test suite and that it runs on every pull request
- headers, CSP, rate limiting
- signed file links
- the webhook signature check
- the audit log
- what's planned (MFA)

Update `docs/security/security-remediation-tracker.md`: about 13 items marked open are actually fixed (see the note under SEC in the audit).

**Done when.** The one-pager exists and the tracker matches the code.

### T21: README screenshots and diagram (DOC-01, DOC-03)

**Do.**

1. Add 4 screenshots to `docs/images/`: Home, the ticket queue, a ticket, and the portal with the chat. Show them near the top of the README.
2. Update the architecture diagram (`README.md:225-243`) to include the AI provider, Vercel and GitHub Actions.
3. Add the chatbot variables (`CHATBOT_PROVIDER`, `ANTHROPIC_API_KEY`, `CHATBOT_MODEL`) to the README's environment tables.

**Done when.** The README shows the product at a glance, and the diagram matches the code.

### T22: Make CI real protection (CI-03, CI-09, TEST-03)

**Do.** You need repository admin rights for steps 1 and 2.

1. In the "main branch" ruleset, require the three CI checks:
   - "Lint, types, tests, build"
   - "Authorization suite"
   - "Dependency and secret scan"
2. Add the `v*` tag ruleset described in `docs/deployment.md:170-172`.
3. Add `.github/dependabot.yml` for npm and GitHub Actions (weekly, grouped minor and patch updates).
4. Add a Playwright job to `.github/workflows/ci.yml` (after T08), and a staff-side create-and-assign ticket test.

**Done when.** A pull request can't merge with a failing check, Dependabot opens update pull requests, and the e2e tests run on every pull request.

---

## Tier 5: Engineering backlog for a technical reviewer

These don't change what a client sees in the demo, but they close the remaining audit FAILs and the PARTIALs a reviewer is most likely to raise. Do them after Tier 2, in any order.

### T23: Close the open security gaps (SEC-05, SEC-06, SEC-11, SEC-15)

**Do.**

1. Add `is_active_membership()` to the write policies on tickets, messages, tags, SLA and customers (`supabase/schemas/policies/09_tickets.sql` and neighbours), through a migration. Add an authz case that removes a member mid-session and checks their next write fails (tracker SEC-005, SEC-030).
2. In `resendInvite` (`src/features/team/services/team.service.ts:838-860`), apply the same rank check as invite, so a Manager can't resend a Tenant Admin invite.
3. Set `allowed_mime_types` on the `ticket-attachments` and `invoices` buckets (`supabase/schemas/storage/buckets.sql`).
4. Write the console's plan, role and settings changes to the audit table instead of `console.info` (`platform-plans.actions.ts`, `platform-roles.actions.ts`, `platform-settings.actions.ts`).

**Done when.** `npm run test:authz` passes with the new cases, and the four audit items move to PASS.

### T24: Operations basics (OPS-01, OPS-02, OPS-07, DEP-06, DEP-07)

**Do.**

1. Add `src/app/api/health/route.ts`: a database ping returning 200 or 503, plus the deployed tag and commit (`VERCEL_GIT_COMMIT_SHA`). Point an uptime monitor at it (audit section 6, OPS-04).
2. Create a request ID in `src/proxy.ts`, pass it to Edge Functions in a header, and include it in log lines.
3. In `docs/deployment.md`, document the Supabase plan, backup schedule and point-in-time recovery, and record one dated restore into a scratch project.
4. Turn on Vercel Spend Management, the Supabase spend cap and an Anthropic spend limit, and record them in `docs/deployment.md`.
5. Add a teardown section to `docs/deployment.md`: the Vercel project, both Supabase projects, the GitHub environments, the PayPal webhook and the OAuth client.

**Done when.** `/api/health` answers on the demo, and `docs/deployment.md` covers backups, spend limits and teardown.

### T25: Code health (ARCH-03, ARCH-09, ARCH-11, TEST-06)

**Do.**

1. Add a migration with indexes on `attachments(ticket_id)`, `attachments(message_id)` and `memberships(user_id)`.
2. Add `deno check supabase/functions/*/index.ts` to `.github/workflows/ci.yml`.
3. Add `@vitest/coverage-v8` with thresholds on `src/features/billing/lib`, `src/lib` and `src/features/tickets/lib`, and table tests for the SLA business-hours and holiday maths (TEST-01).
4. Add `docs/adr/` with 5–8 short decision records: RLS tenancy, the SLA engine in SQL, the email queue, PayPal, Supabase and the chatbot providers.

**Done when.** CI type-checks the Edge Functions and enforces coverage, and the ADRs exist.

---

## Definition of done for the whole plan

Re-run the showcase audit (`/interloid-audit`). It should report:

- the verdict **Ready**
- no blockers
- every audit item named in this plan either PASS or recorded as an accepted decision
- no FAIL left anywhere in the audit

**Last checked 2026-12-17: not met.** The verdict is still "Ready after fixes": blockers SEC-01 and WF-10 are open, and 10 FAILs remain. See [the re-check in the audit](showcase-audit.md#re-check-2026-12-17).
