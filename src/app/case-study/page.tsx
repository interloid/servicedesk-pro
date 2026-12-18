import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  BellRing,
  Building2,
  ChartLine,
  Clock,
  CreditCard,
  Database,
  Drama,
  FlaskConical,
  Globe,
  LayoutDashboard,
  Radio,
  ServerCog,
  ShieldCheck,
  Ticket,
  Users,
  CloudCog,
  type LucideIcon,
} from "lucide-react";
import type { IconType } from "react-icons";
import {
  SiArgos,
  SiGmail,
  SiNextdotjs,
  SiPaypal,
  SiPostgresql,
  SiRadixui,
  SiReact,
  SiSentry,
  SiShadcnui,
  SiSupabase,
  SiTailwindcss,
  SiTypescript,
  SiVitest,
} from "react-icons/si";

import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";
import {
  VideoWalkthrough,
  type Walkthrough,
} from "@/components/marketing/video-walkthrough";
import { PlatformName } from "@/components/shared/platform-brand";
import { siteConfig } from "@/config/site";
import { getCachedPlatformSettings } from "@/features/platform-admin/services/platform-settings.service";
import { APP_ROUTES } from "@/lib/routes";

/*
 * Every figure on this page comes from a dated result in docs/:
 *   - docs/showcase-audit.md (checks run 2026-12-14 on a fresh clone)
 *   - docs/load-testing/k6-results-2026-11-05.md
 * When those are re-run, update the figures and dates here with them. Don't
 * add a number that no document in docs/ backs up.
 */

const DESCRIPTION =
  "How a multi-tenant help desk keeps every workspace's data apart in Postgres, runs SLA clocks in the database, and what the tests and load runs measured.";

export async function generateMetadata(): Promise<Metadata> {
  const { platformName } = await getCachedPlatformSettings();
  // The root layout's title template adds " | {platformName}" to the tab
  // title; social cards don't get the template, so they carry it themselves.
  const pageTitle = "Case study: building a multi-tenant help desk";
  const title = `${pageTitle} | ${platformName}`;

  return {
    title: pageTitle,
    description: DESCRIPTION,
    alternates: { canonical: APP_ROUTES.CASE_STUDY },
    robots: { index: true, follow: true },
    openGraph: {
      type: "article",
      url: APP_ROUTES.CASE_STUDY,
      siteName: platformName,
      title,
      description: DESCRIPTION,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: DESCRIPTION,
      ...(siteConfig.twitterHandle ? { site: siteConfig.twitterHandle } : {}),
    },
  };
}

const AT_A_GLANCE = [
  { term: "Type", detail: "Reference build" },
  { term: "Surfaces", detail: "Staff app, customer portal, platform console" },
  { term: "Stack", detail: "Next.js 16, React 19, Supabase Postgres" },
  { term: "Hosting", detail: "Vercel and Supabase" },
];

type Headline = { value: string; label: string; source: string };

const HEADLINES: Headline[] = [
  {
    value: "266/266",
    label: "database authorization cases passed",
    source: "SQL suite, 2026-12-14",
  },
  {
    value: "34",
    label: "public tables, every one with row-level security",
    source: "Audit, 2026-12-14",
  },
  {
    value: "0%",
    label: "failed requests at 10 requests/s held for 3 minutes",
    source: "k6, local build, 2026-11-05",
  },
  {
    value: "61 ms",
    label: "p95 for staff pages in that same run",
    source: "k6, local build, 2026-11-05",
  },
];

// Screen recordings in public/, in the order a demo would show them.
const WALKTHROUGHS: Walkthrough[] = [
  {
    src: "/tenant_admin.webm",
    title: "Running a workspace",
    role: "Workspace admin",
    body: "The staff app as a workspace admin: Home, the ticket queue and the team.",
  },
  {
    src: "/tenant_admin_policy.webm",
    title: "Setting SLA policies",
    role: "Workspace admin",
    body: "First-response and resolution targets per priority, with business hours and holidays.",
  },
  {
    src: "/customer_portal.webm",
    title: "The customer portal",
    role: "Customer",
    body: "A customer raises and follows their own requests in the workspace's branded portal.",
  },
  {
    src: "/bill_admin.webm",
    title: "Plans and billing",
    role: "Billing admin",
    body: "The workspace's plan, invoices and payment details.",
  },
  {
    src: "/platform_admin.webm",
    title: "The platform console",
    role: "Platform admin",
    body: "The operator's view across every workspace: its users, plans, billing and audit.",
  },
];

type Card = { icon: LucideIcon; title: string; body: string };

const CHALLENGES: Card[] = [
  {
    icon: Building2,
    title: "Many clients, one platform",
    body: "A support provider runs help desks for several clients. Each needs its own queue, customers, SLA targets and portal, and none may ever see another's data.",
  },
  {
    icon: Clock,
    title: "SLAs that respect the working week",
    body: "Targets count business time, not wall-clock time. Clocks have to pause outside working hours and on holidays, in each workspace's own time zone.",
  },
  {
    icon: Users,
    title: "Different people, different reach",
    body: "Admins, managers, agents, billing admins and customers each need a different slice of the same workspace, enforced consistently on every path in.",
  },
];

const SOLUTION: Card[] = [
  {
    icon: Ticket,
    title: "Ticket queues",
    body: "Saved views, priorities, tags, assignment, threaded conversations, internal notes and attachments.",
  },
  {
    icon: Clock,
    title: "SLA policies",
    body: "First-response and resolution targets per priority, with business hours, holidays and time zones.",
  },
  {
    icon: Globe,
    title: "Customer portal",
    body: "Each workspace's branded portal for raising and following requests, with an assistant that can look up a customer's own requests.",
  },
  {
    icon: BellRing,
    title: "Live notifications",
    body: "An in-app bell that updates in real time, plus email alerts that follow each user's preferences.",
  },
  {
    icon: CreditCard,
    title: "Billing per workspace",
    body: "PayPal subscriptions, monthly or annual, with plan changes, invoices, renewals and failed-payment handling.",
  },
  {
    icon: LayoutDashboard,
    title: "Platform console",
    body: "For the operator: workspaces, users, plans, billing, analytics, audit logs, health, maintenance mode and workspace blocking.",
  },
];

type Stage = { title: string; items: string[] };

// The README's architecture diagram, as columns from the browser inwards.
const ARCHITECTURE: Stage[] = [
  {
    title: "Browsers",
    items: ["Staff app", "Customer portal", "Platform console"],
  },
  {
    title: "Next.js proxy",
    items: [
      "Resolves the workspace from the subdomain or path",
      "Checks the session and role",
      "Sets the content security policy",
    ],
  },
  {
    title: "Pages and Server Actions",
    items: [
      "Validate input with Zod",
      "Read and write with the user's own token",
      "Service role only where RLS can't allow it",
    ],
  },
  {
    title: "Supabase",
    items: [
      "Postgres with row-level security",
      "Triggers for SLA clocks, audit and email",
      "Realtime, Storage, pg_cron",
    ],
  },
  {
    title: "Edge Functions",
    items: [
      "Signed PayPal webhooks",
      "Queued email via the Gmail API",
      "Scheduled jobs",
    ],
  },
];

const REQUEST_PATH = [
  "A form validates its input with React Hook Form and Zod.",
  "A Server Action parses the input again on the server.",
  "A service writes through the user's Supabase client, so RLS applies.",
  "Database triggers handle side effects: SLA clocks, audit rows and queued email.",
  "Realtime refreshes every other screen that has the record open.",
];

const DECISIONS: Card[] = [
  {
    icon: Database,
    title: "Isolation lives in Postgres, not only in the app",
    body: "Every public table has row-level security, and foreign keys are tenant-consistent, so a row can't point into another workspace. A bug in a page can't leak data the database refuses to return.",
  },
  {
    icon: ShieldCheck,
    title: "One workspace and one role per session",
    body: "Each sign-in token carries a single workspace and role. Database policies read those claims on every request, and the proxy uses the same role rules to decide where a user may go.",
  },
  {
    icon: Clock,
    title: "SLA clocks run in the database",
    body: "Triggers start, pause and stop the clocks. A ticket gets the same clock whether it arrives through the staff app or the customer portal, because no page code has to remember to start it.",
  },
  {
    icon: ServerCog,
    title: "The service role is fenced off",
    body: "The one client that bypasses RLS is server-only and scopes every query to a workspace itself. Scheduled functions keep gateway token checks on; the PayPal webhook verifies PayPal's signature instead.",
  },
];

type Result = {
  check: string;
  result: string;
  date: string;
  notes: string;
};

const RESULTS: Result[] = [
  {
    check: "Database authorization suite",
    result: "266 of 266 passed",
    date: "2026-12-14",
    notes:
      "Attacks and controls as the real API roles, plus a generated cross-tenant sweep over every tenant table. Runs in CI.",
  },
  {
    check: "Unit tests (Vitest)",
    result: "227 passed in 21 files",
    date: "2026-12-14",
    notes: "On a fresh clone, with lint, type check and production build.",
  },
  {
    check: "Lint, type check, production build",
    result: "All pass",
    date: "2026-12-14",
    notes: "ESLint, Prettier, tsc and next build on a fresh clone.",
  },
  {
    check: "Load: 10 requests/s for 3 minutes",
    result: "2,252 requests, 0% failed",
    date: "2026-11-05",
    notes:
      "p95 of 61 ms for staff pages, 74 ms for the portal and 11 ms signed out. Reads only.",
  },
  {
    check: "Stress: 20 doubling to 320 requests/s",
    result: "Failures from about 39 requests/s",
    date: "2026-11-05",
    notes:
      "Traced to a connection limit of the local Auth stack, not the app. To be re-run.",
  },
];

const NEXT_STEPS = [
  "Re-run the stress and spike tests on a staging project, with write traffic and more data.",
  "Measure page speed (Lighthouse) on the landing page, sign-in, Home, the queue and the portal.",
  "Report a temporary lookup failure as an error to retry, not as “not found”.",
];

type StackItem = { name: string; icon: IconType | LucideIcon };

// Brand logos from Simple Icons (react-icons/si). Lucide stands in where there
// is no logo: Recharts, Playwright (its theatre masks), and the parts that
// aren't products of their own.
const STACK: { area: string; items: StackItem[] }[] = [
  {
    area: "App",
    items: [
      { name: "Next.js 16", icon: SiNextdotjs },
      { name: "React 19", icon: SiReact },
      { name: "TypeScript", icon: SiTypescript },
    ],
  },
  {
    area: "UI",
    items: [
      { name: "Tailwind CSS 4", icon: SiTailwindcss },
      { name: "shadcn/ui", icon: SiShadcnui },
      { name: "Radix UI", icon: SiRadixui },
      { name: "Recharts", icon: ChartLine },
    ],
  },
  {
    area: "Backend",
    items: [
      { name: "Postgres + RLS", icon: SiPostgresql },
      { name: "Supabase Auth", icon: SiSupabase },
      { name: "Realtime", icon: Radio },
      { name: "Edge Functions", icon: CloudCog },
    ],
  },
  {
    area: "Payments and email",
    items: [
      { name: "PayPal", icon: SiPaypal },
      { name: "Gmail API", icon: SiGmail },
    ],
  },
  {
    area: "Quality",
    items: [
      { name: "Vitest", icon: SiVitest },
      { name: "SQL authz suite", icon: ShieldCheck },
      { name: "Playwright", icon: Drama },
      { name: "Argos", icon: SiArgos },
      { name: "Sentry", icon: SiSentry },
    ],
  },
];

const CONTAINER = "mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8";
const EYEBROW =
  "font-mono text-xs font-medium tracking-wider text-brand-accent uppercase";
const H2 =
  "mt-3 text-3xl font-bold tracking-tight text-balance text-foreground sm:text-4xl";
const LEAD = "mt-4 text-base leading-relaxed text-slate-600 sm:text-lg";
const ICON_TILE =
  "flex shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 ring-1 ring-brand-100";
const GRID_PANEL =
  "grid gap-px overflow-hidden rounded-xl border border-border bg-border";

function SectionIntro({
  id,
  eyebrow,
  title,
  lead,
}: {
  id: string;
  eyebrow: string;
  title: string;
  lead?: React.ReactNode;
}) {
  return (
    <div className="mb-10 max-w-2xl sm:mb-12">
      <p className={EYEBROW}>{eyebrow}</p>
      <h2 id={id} className={H2}>
        {title}
      </h2>
      {lead && <p className={LEAD}>{lead}</p>}
    </div>
  );
}

function CardGrid({ cards, columns }: { cards: Card[]; columns: string }) {
  return (
    <ul className={`${GRID_PANEL} ${columns}`}>
      {cards.map(({ icon: Icon, title, body }) => (
        <li key={title} className="bg-white p-6">
          <span className={`${ICON_TILE} size-10`}>
            <Icon className="size-5" aria-hidden />
          </span>
          <h3 className="mt-4 text-base font-semibold text-foreground">
            {title}
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            {body}
          </p>
        </li>
      ))}
    </ul>
  );
}

export default async function CaseStudyPage() {
  const { supportEmail } = await getCachedPlatformSettings();

  return (
    <div
      data-landing
      className="flex min-h-dvh flex-col justify-between bg-white font-sans text-foreground selection:bg-brand-accent/20 selection:text-brand-accent"
    >
      <SiteHeader />

      <main className="flex-1">
        {/* Hero */}
        <section className="relative isolate overflow-hidden bg-white">
          <div
            aria-hidden
            className="absolute inset-x-0 top-0 -z-10 h-[36rem]"
            style={{
              backgroundImage:
                "radial-gradient(rgba(15,23,42,0.12) 1px, transparent 1px)",
              backgroundSize: "22px 22px",
              maskImage:
                "linear-gradient(to bottom, black 0%, rgba(0,0,0,0.6) 45%, transparent 100%)",
              WebkitMaskImage:
                "linear-gradient(to bottom, black 0%, rgba(0,0,0,0.6) 45%, transparent 100%)",
            }}
          />
          <div className={`${CONTAINER} pt-16 pb-14 sm:pt-24 sm:pb-20`}>
            <div className="grid gap-12 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-8">
                <p className={EYEBROW}>Case study · Reference build</p>
                <h1 className="mt-4 max-w-3xl text-4xl leading-[1.05] font-bold tracking-tight text-balance text-foreground sm:text-5xl">
                  A multi-tenant help desk where the database keeps every
                  workspace apart.
                </h1>
                <p className="mt-6 max-w-2xl text-lg leading-relaxed text-slate-600">
                  How <PlatformName /> gives each client its own queue, portal
                  and SLA policy on one platform, why isolation is enforced in
                  Postgres rather than in page code, and what the tests and load
                  runs measured.
                </p>
              </div>

              <dl className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:col-span-4">
                {AT_A_GLANCE.map(({ term, detail }) => (
                  <div key={term} className="flex gap-4 px-5 py-3.5">
                    <dt className="w-20 shrink-0 text-sm font-medium text-slate-500">
                      {term}
                    </dt>
                    <dd className="text-sm leading-snug text-foreground">
                      {detail}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <dl className={`${GRID_PANEL} mt-12 sm:grid-cols-2 lg:grid-cols-4`}>
              {HEADLINES.map(({ value, label, source }) => (
                <div key={label} className="flex flex-col bg-white p-6">
                  <dt className="order-2 mt-2 text-sm leading-snug text-slate-600">
                    {label}
                  </dt>
                  <dd className="order-1 text-3xl font-bold tracking-tight text-foreground tabular-nums">
                    {value}
                  </dd>
                  <dd className="order-3 mt-3 font-mono text-[11px] tracking-wide text-slate-400 uppercase">
                    {source}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Video walkthrough */}
        <section
          aria-labelledby="walkthrough"
          className="border-t border-border py-16 sm:py-24 lg:py-28"
        >
          <div className={CONTAINER}>
            <SectionIntro
              id="walkthrough"
              eyebrow="Video walkthrough"
              title="See each role at work"
              lead="Short screen recordings of the reference build, one for each kind of user. The data in them is fictional demo data."
            />
            <VideoWalkthrough videos={WALKTHROUGHS} />
          </div>
        </section>

        {/* Challenge */}
        <section
          aria-labelledby="challenge"
          className="border-t border-border bg-[#F8FAFC] py-16 sm:py-24 lg:py-28"
        >
          <div className={CONTAINER}>
            <SectionIntro
              id="challenge"
              eyebrow="The challenge"
              title="Support for many clients, without a shared inbox"
              lead="Teams that outgrow a shared inbox need queues and targets. Teams that serve several clients also need a hard wall between them."
            />
            <CardGrid cards={CHALLENGES} columns="md:grid-cols-3" />
          </div>
        </section>

        {/* Solution */}
        <section
          aria-labelledby="solution"
          className="border-t border-border py-16 sm:py-24 lg:py-28"
        >
          <div className={CONTAINER}>
            <SectionIntro
              id="solution"
              eyebrow="The solution"
              title="One workspace per client, with everything a support team uses"
              lead="Each workspace is a complete help desk on its own address: team, tickets, customers, SLA policies and portal."
            />
            <CardGrid
              cards={SOLUTION}
              columns="sm:grid-cols-2 lg:grid-cols-3"
            />
          </div>
        </section>

        {/* Architecture */}
        <section
          aria-labelledby="architecture"
          className="border-t border-border bg-[#F8FAFC] py-16 sm:py-24 lg:py-28"
        >
          <div className={CONTAINER}>
            <SectionIntro
              id="architecture"
              eyebrow="Architecture"
              title="From the browser to the row"
              lead="Pages and Server Actions use the signed-in user's own token, so the database applies row-level security to every read and write."
            />

            <ol className="grid gap-3 xl:grid-cols-5 xl:gap-0">
              {ARCHITECTURE.map((stage, index) => (
                <li
                  key={stage.title}
                  className="flex flex-col items-stretch xl:flex-row"
                >
                  <div className="flex-1 rounded-xl border border-border bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:grid md:grid-cols-[12rem_1fr] md:gap-x-8 xl:block">
                    <div>
                      <p className="font-mono text-[11px] font-medium tracking-wider text-brand-accent uppercase">
                        {String(index + 1).padStart(2, "0")}
                      </p>
                      <h3 className="mt-1 text-sm font-semibold text-foreground">
                        {stage.title}
                      </h3>
                    </div>
                    <ul className="mt-3 space-y-1.5 md:mt-0 xl:mt-3">
                      {stage.items.map((item) => (
                        <li
                          key={item}
                          className="text-sm leading-snug text-slate-600"
                        >
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                  {index < ARCHITECTURE.length - 1 && (
                    <span
                      aria-hidden
                      className="flex items-center justify-center py-1 text-brand-400 xl:px-1.5 xl:py-0"
                    >
                      <ArrowDown className="size-4 xl:hidden" />
                      <ArrowRight className="hidden size-4 xl:block" />
                    </span>
                  )}
                </li>
              ))}
            </ol>

            <div className="mt-12 grid gap-8 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <h3 className="text-lg font-semibold text-foreground">
                  The path of one change
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  What happens when an agent replies, reassigns or changes a
                  priority.
                </p>
              </div>
              <ol className="space-y-3 lg:col-span-8">
                {REQUEST_PATH.map((step, index) => (
                  <li key={step} className="flex gap-4">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700 tabular-nums ring-1 ring-brand-200">
                      {index + 1}
                    </span>
                    <p className="pt-0.5 text-sm leading-relaxed text-slate-700">
                      {step}
                    </p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* Decisions */}
        <section
          aria-labelledby="decisions"
          className="border-t border-border py-16 sm:py-24 lg:py-28"
        >
          <div className={CONTAINER}>
            <SectionIntro
              id="decisions"
              eyebrow="Key decisions"
              title="Put the rules where every path has to pass them"
            />
            <CardGrid cards={DECISIONS} columns="md:grid-cols-2" />
          </div>
        </section>

        {/* Results */}
        <section
          aria-labelledby="results"
          className="border-t border-border bg-[#F8FAFC] py-16 sm:py-24 lg:py-28"
        >
          <div className={CONTAINER}>
            <SectionIntro
              id="results"
              eyebrow="Results"
              title="What was measured, and when"
              lead="Each result is dated. Load figures come from a local production build on one machine: they compare builds and find weak points, and are not production capacity."
            />

            <ul className="space-y-3 md:hidden">
              {RESULTS.map((row) => (
                <li
                  key={row.check}
                  className="rounded-xl border border-border bg-white p-5"
                >
                  <p className="text-sm font-medium text-foreground">
                    {row.check}
                  </p>
                  <p className="mt-2 text-lg font-semibold text-foreground tabular-nums">
                    {row.result}
                  </p>
                  <p className="mt-1 font-mono text-[11px] tracking-wide text-slate-400 uppercase tabular-nums">
                    {row.date}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600">
                    {row.notes}
                  </p>
                </li>
              ))}
            </ul>

            <div className="hidden overflow-x-auto rounded-xl border border-border bg-white md:block">
              <table className="w-full min-w-[42rem] text-left text-sm">
                <caption className="sr-only">
                  Test and load results with their dates
                </caption>
                <thead className="border-b border-border bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th scope="col" className="px-5 py-3">
                      Check
                    </th>
                    <th scope="col" className="px-5 py-3">
                      Result
                    </th>
                    <th scope="col" className="px-5 py-3">
                      Date
                    </th>
                    <th scope="col" className="px-5 py-3">
                      Notes
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {RESULTS.map((row) => (
                    <tr key={row.check} className="align-top">
                      <th
                        scope="row"
                        className="px-5 py-4 font-medium text-foreground"
                      >
                        {row.check}
                      </th>
                      <td className="px-5 py-4 font-medium whitespace-nowrap text-foreground tabular-nums">
                        {row.result}
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap text-slate-500 tabular-nums">
                        {row.date}
                      </td>
                      <td className="px-5 py-4 leading-relaxed text-slate-600">
                        {row.notes}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-12 grid gap-8 lg:grid-cols-12">
              <div className="flex items-start gap-4 lg:col-span-4">
                <span className={`${ICON_TILE} size-10`}>
                  <FlaskConical className="size-5" aria-hidden />
                </span>
                <div>
                  <h3 className="text-lg font-semibold text-foreground">
                    Next measurements
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    Open items, so the figures above aren&apos;t read as more
                    than they are.
                  </p>
                </div>
              </div>
              <ul className="space-y-3 lg:col-span-8">
                {NEXT_STEPS.map((step) => (
                  <li
                    key={step}
                    className="rounded-lg border border-border bg-white px-4 py-3 text-sm leading-relaxed text-slate-700"
                  >
                    {step}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Stack */}
        <section
          aria-labelledby="stack"
          className="border-t border-border py-16 sm:py-24 lg:py-28"
        >
          <div className={CONTAINER}>
            <SectionIntro id="stack" eyebrow="Tech stack" title="Built with" />
            <dl className={`${GRID_PANEL} sm:grid-cols-2 lg:grid-cols-5`}>
              {STACK.map(({ area, items }) => (
                <div key={area} className="bg-white p-5">
                  <dt className="text-sm font-semibold text-foreground">
                    {area}
                  </dt>
                  <dd className="mt-3 flex flex-wrap gap-1.5">
                    {items.map(({ name, icon: Icon }) => (
                      <span
                        key={name}
                        className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700"
                      >
                        <Icon
                          className="size-3.5 shrink-0 text-slate-500"
                          aria-hidden
                        />
                        {name}
                      </span>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-6 max-w-3xl text-sm leading-relaxed text-slate-500">
              This is a reference build, not a client deployment. The demo
              workspaces, customers and tickets are fictional.
            </p>
          </div>
        </section>

        {/* Closing call to action */}
        <section className={`${CONTAINER} pb-16 sm:pb-24 lg:pb-28`}>
          <div className="relative isolate flex flex-col items-start justify-between gap-6 overflow-hidden rounded-2xl bg-brand-950 p-8 text-white ring-1 ring-brand-800 sm:p-10 lg:flex-row lg:items-center">
            <div
              aria-hidden
              className="absolute inset-0 -z-10 opacity-60"
              style={{
                backgroundImage:
                  "radial-gradient(rgba(255,255,255,0.09) 1px, transparent 1px)",
                backgroundSize: "20px 20px",
                maskImage: "linear-gradient(to left, black, transparent 70%)",
                WebkitMaskImage:
                  "linear-gradient(to left, black, transparent 70%)",
              }}
            />
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                See it for yourself
              </h2>
              <p className="mt-2 text-base text-brand-100/80">
                Set up a workspace in a few minutes. The Free plan has no time
                limit.
              </p>
            </div>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <Link
                href={APP_ROUTES.SETUP}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-white px-5 text-sm font-semibold text-brand-900 transition-colors hover:bg-brand-50 hover:text-brand-900"
              >
                Create your workspace
                <ArrowRight className="size-4" aria-hidden />
              </Link>
              <Link
                href={APP_ROUTES.LOGIN}
                className="inline-flex h-11 items-center justify-center rounded-lg bg-white/5 px-5 text-sm font-semibold text-white ring-1 ring-white/25 transition-colors hover:bg-white/10 hover:text-white"
              >
                Sign in
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter supportEmail={supportEmail} />
    </div>
  );
}
