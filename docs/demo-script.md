# Demo script

A 10-step, five-minute walkthrough of the reference build for a prospective client. Follow it on the demo site, or on a local stack seeded with `scripts/seed-tenants.mjs`. Recorded walkthroughs of the same screens are listed at the end.

## Before you start

- **Demo mode is on.** The demo site runs with `DEMO_MODE=true` and `NEXT_PUBLIC_DEMO_LOGINS=true`, so the sign-in page shows one-click tiles for each role. Console writes, password changes on seeded accounts and moving or deleting a workspace are refused, and plan changes apply without a payment.
- **The data resets itself.** Workspaces you change are restored every hour, and every workspace is restored at 00:00 UTC. Reply, add notes and change plans freely.
- **The assistants need a provider.** The portal chat assistant and the agent's AI suggestions only appear when `CHATBOT_PROVIDER` and its API key are set. Check them before the call.
- **Use Cedar Health Group** (`/cedar`, Pro plan) for steps 1–9: most sign-in tiles belong to it. Juniper Ridge Energy (`/juniper`, Business plan) has every feature on, including the audit log, if the client asks.
- **Open two windows:** one for the staff app, and a private window for the customer, so you don't have to sign out between steps.

## Script

Timings are a guide. The whole script runs about five minutes.

### 1. Home (30 s)

Sign in with the **Agent** tile (Stephanie Mitchell, Cedar Health Group). You land on **Home**.

- Point out the summary cards: open tickets, SLA breached, at risk of breaching, average first response and customer satisfaction.
- Show **Tickets by priority**, **SLA compliance** and **Top categories**, then **My open tickets**.
- **Say:** "This is the agent's morning view: what's due, what's late and what's theirs."

### 2. An urgent ticket (30 s)

Open **Tickets**. The queue is sorted by urgency, so the most pressing ticket is at the top. Open it.

- Point out the priority, status, assignee, customer and tags.
- **Say:** "Each client of yours gets a workspace like this one. Cedar's agents never see another workspace's tickets, and the database enforces that, not just the page."

### 3. Reply and internal note (40 s)

On the same ticket:

- Write a short reply to the customer and send it.
- Switch to **Add internal note**, write a note for a colleague, and save it.
- **Say:** "Customers see replies. Notes stay with the team, and the customer never sees them."

### 4. The SLA clock (25 s)

Still on the ticket, show the SLA timers for first response and resolution.

- **Say:** "Targets are set per priority, and the clock counts business hours only. It pauses outside opening times and on holidays, in the workspace's own time zone."
- Optional: open **SLA** in the sidebar to show the policy behind the targets.

### 5. The customer's view in the portal (30 s)

In the private window, sign in with the **Customer** tile (Dana Whitfield, Northfield Family Clinic). You land on the Cedar support portal.

- Show **Your requests**, then open one request to show the same conversation from the customer's side, without the internal note.
- **Say:** "This is Cedar's portal, in Cedar's branding. Dana sees only her own requests."

### 6. The chat assistant drafts a request (40 s)

Still in the portal, open the chat assistant and describe a problem in a sentence or two, for example: "Since this morning our front desk can't print appointment letters."

- The assistant asks what it needs, then shows a **draft request** with Confirm and Edit buttons.
- **Say:** "The assistant drafts, the customer decides. Nothing is filed until Dana confirms, and it can only look up Dana's own requests."
- Confirm the draft, then go back to the staff window: the new request appears in the queue.

### 7. AI suggestions for the agent (40 s)

In the staff window, open the request Dana just created.

- Show the **Triage** suggestion: a priority and tags, with **Accept** and **Dismiss**.
- Click **Summarize** in the conversation header for a short summary of the thread.
- Click **Suggest reply**: a draft goes into the editor for the agent to edit and send.
- **Say:** "Every suggestion is labelled and needs the agent's action. Nothing is sent on its own, and only this ticket's messages are sent to the model."

### 8. Reports (25 s)

Open **Reports** in the sidebar.

- Show **Support Ticket Performance**, **SLA Attainment by Priority** and the agent performance table, then **Export PDF**.
- **Say:** "A manager can see where targets slip and who is carrying the load."

### 9. Branding (30 s)

Sign out, and sign in with the **Workspace Admin** tile (Nicole Sanders). Open **Settings → Branding**.

- Show the logo and brand colour, and the portal they apply to.
- **Say:** "Each client's portal carries its own brand, on its own address."

### 10. Billing (30 s)

Sign out, and sign in with the **Billing Admin** tile (Ryan Nguyen). You land on **Billing**.

- Show the current plan, seats in use, the next payment and the invoice list.
- Open **Plans** and change the plan. In the demo it changes at once, with no payment, and the next reset puts it back.
- **Say:** "Billing has its own role. Ryan sees plans and invoices, and no tickets or customers."

## Close (15 s)

- **Say:** "Everything you saw is one platform, with every workspace kept apart in the database. The case study has the architecture and the test results."
- Share the case study page (`/case-study`) and offer the **Platform Admin** tile to show the operator's console across all workspaces.

## Likely questions

| Question                               | Short answer                                                                                                                                   |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| How do you know workspaces can't leak? | Row-level security in Postgres on every public table, and an authorization suite of 266 attack and control cases that runs in CI.              |
| Which AI model is used?                | The provider is configurable (`CHATBOT_PROVIDER`). AI help is a Pro and Business feature, with a daily cap per workspace and token use logged. |
| Can customers email in instead?        | Yes. Each workspace can connect a support address, and emails become tickets; replies to the same thread are filed on the same ticket.         |
| Is there a knowledge base?             | Yes. Staff write and publish articles, customers search them in the portal, and the chat assistant can answer from published articles.         |
| Where does the data live?              | Supabase (Postgres) and Vercel. Details are in the case study and `docs/deployment.md`.                                                        |

## If something goes wrong

- **No sign-in tiles:** `NEXT_PUBLIC_DEMO_LOGINS` or `NEXT_PUBLIC_DEMO_PASSWORD` isn't set on the deployment.
- **No chat assistant or AI buttons:** the chatbot provider or its API key isn't set, or the workspace's plan doesn't include AI help (Free doesn't).
- **The data looks wrong after a previous demo:** wait for the next hourly reset, or reset by hand as described in the README's [Seed data](../README.md#seed-data) section.
- **"This action is disabled in the demo."** Expected for console writes, password changes and moving or deleting a workspace. Move on.

## Recorded walkthroughs

Screen recordings of the same screens, one per role. They play on the case study page (`/case-study`) and are served from `public/`:

| Recording                                                  | Role            | Covers                                   |
| ---------------------------------------------------------- | --------------- | ---------------------------------------- |
| [Running a workspace](../public/tenant_admin.webm)         | Workspace Admin | Home, the ticket queue and the team      |
| [Setting SLA policies](../public/tenant_admin_policy.webm) | Workspace Admin | SLA targets, business hours and holidays |
| [The customer portal](../public/customer_portal.webm)      | Customer        | Raising and following requests           |
| [Plans and billing](../public/bill_admin.webm)             | Billing Admin   | Plan, invoices and payment details       |
| [The platform console](../public/platform_admin.webm)      | Platform Admin  | Workspaces, plans, billing and audit     |
