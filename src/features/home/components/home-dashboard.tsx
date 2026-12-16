import {
  AlarmClock,
  ArrowRight,
  Clock,
  House,
  Inbox,
  ListTodo,
  Lock,
  Star,
  TriangleAlert,
  UserRound,
} from "lucide-react";

import Link from "@/components/shared/hover-prefetch-link";
import {
  DASHBOARD_BUTTON,
  DASHBOARD_CARD,
  DASHBOARD_STAT_GRID,
  DashboardEmpty,
  DashboardPageHeader,
  DashboardPanel,
  StatCard,
} from "@/components/shared/dashboard-ui";
import { Button } from "@/components/ui/button";
import { REPORT_STAT_GRID } from "@/features/reports/components/styles";
import {
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_LABELS,
} from "@/features/tickets/types/tickets.types";
import { TENANT_ROUTES, tenantPath } from "@/lib/tenancy";
import { cn } from "@/lib/utils";
import {
  describeDeadline,
  formatResponseMinutes,
  formatWindow,
  type DeadlineTone,
} from "../lib/home-data";
import {
  HOME_OPEN_STATUSES,
  type HomeData,
  type HomeOpenStatus,
  type HomeTicket,
} from "../types/home.types";
import {
  PriorityBreakdown,
  SlaCompliancePanel,
  TopCategories,
} from "./home-panels";
import { QuickActions } from "./quick-actions";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The queue's status colours (tickets-table STATUS_BADGE), as bar fills. */
const STATUS_BAR: Record<HomeOpenStatus, string> = {
  new: "bg-teal-500",
  open: "bg-sky-500",
  pending: "bg-amber-500",
  on_hold: "bg-violet-500",
};

/** Same tones as the queue's SLA pill. */
const DEADLINE_PILL: Record<DeadlineTone, string> = {
  breached: "bg-red-50 text-red-700 ring-red-600/15",
  soon: "bg-amber-50 text-amber-800 ring-amber-600/20",
  later: "bg-sky-50 text-sky-700 ring-sky-600/15",
  paused: "bg-slate-100 text-slate-600 ring-slate-500/15",
  none: "bg-slate-100 text-slate-600 ring-slate-500/15",
};

const PRIORITY_DOT: Record<HomeTicket["priority"], string> = {
  urgent: "bg-red-500",
  high: "bg-amber-500",
  normal: "bg-sky-500",
  low: "bg-slate-400",
};

interface HomeDashboardProps {
  data: HomeData;
  tenantSlug: string;
  /** Free plan: first response and CSAT are left out. */
  includeInsights: boolean;
  /** Only a Workspace Admin can open the plans page. */
  canSeePlans: boolean;
  /** Only a Workspace Admin can invite customers (Quick actions). */
  canAddCustomer: boolean;
}

export function HomeDashboard({
  data,
  tenantSlug,
  includeInsights,
  canSeePlans,
  canAddCustomer,
}: HomeDashboardProps) {
  const queueHref = tenantPath(tenantSlug, TENANT_ROUTES.TICKETS);

  return (
    <div className="h-full overflow-x-hidden overflow-y-auto p-4 text-foreground sm:p-6 lg:p-8">
      <div className="mx-auto flex flex-col gap-6">
        <DashboardPageHeader
          eyebrow="Workspace"
          icon={House}
          title="Home"
          description="What needs your team's attention right now."
          action={
            <Button
              asChild
              variant="outline"
              className={cn(DASHBOARD_BUTTON, "gap-2 bg-card px-3.5")}
            >
              <Link href={queueHref}>
                Open ticket queue
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </Button>
          }
        />

        <HomeStats
          data={data}
          tenantSlug={tenantSlug}
          includeInsights={includeInsights}
          canSeePlans={canSeePlans}
          canAddCustomer={canAddCustomer}
        />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 xl:grid-cols-3">
          <PriorityBreakdown data={data} tenantSlug={tenantSlug} />
          <SlaCompliancePanel
            data={data}
            tenantSlug={tenantSlug}
            canSeePlans={canSeePlans}
          />
          <QuickActions
            tenantSlug={tenantSlug}
            canAddCustomer={canAddCustomer}
            className="lg:col-span-2 xl:col-span-1"
          />
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
          <div className="flex min-w-0 flex-col gap-6 xl:col-span-2">
            <StatusBreakdown data={data} />
            <TopCategories data={data} />
          </div>
          <MyTickets
            data={data}
            tenantSlug={tenantSlug}
            queueHref={queueHref}
            className="xl:col-span-3"
          />
        </div>
      </div>
    </div>
  );
}

function HomeStats({
  data,
  tenantSlug,
  includeInsights,
  canSeePlans,
}: HomeDashboardProps) {
  const { queue, sla, firstResponse, csat } = data;
  const atRiskWindow = formatWindow(sla.atRiskWindowMins);

  return (
    <div className={includeInsights ? REPORT_STAT_GRID : DASHBOARD_STAT_GRID}>
      <StatCard
        icon={Inbox}
        iconClassName="bg-brand-50 text-brand-700"
        label="Open tickets"
        value={String(queue.total)}
        hint={
          queue.total === 0
            ? "The queue is clear"
            : queue.unassigned === 0
              ? "All assigned"
              : `${queue.unassigned} unassigned`
        }
      />
      <StatCard
        icon={TriangleAlert}
        iconClassName={
          sla.breached > 0
            ? "bg-red-50 text-red-600"
            : "bg-slate-100 text-slate-500"
        }
        label="SLA breached"
        value={String(sla.breached)}
        hint={
          sla.breached === 0
            ? "No open ticket is past its SLA"
            : `${plural(sla.breached, "open ticket")} past an SLA target`
        }
      />
      <StatCard
        icon={AlarmClock}
        iconClassName={
          sla.atRisk > 0
            ? "bg-amber-50 text-amber-600"
            : "bg-slate-100 text-slate-500"
        }
        label="At risk of breaching"
        value={String(sla.atRisk)}
        hint={`Due within ${atRiskWindow}`}
      />

      {includeInsights ? (
        <>
          <StatCard
            icon={Clock}
            iconClassName="bg-sky-50 text-sky-600"
            label="Avg. first response"
            value={
              firstResponse?.avgMinutes == null
                ? "—"
                : formatResponseMinutes(firstResponse.avgMinutes)
            }
            hint={
              !firstResponse || firstResponse.tickets === 0
                ? "No replies in the last 7 days"
                : `Last 7 days · ${plural(firstResponse.tickets, "ticket")}`
            }
          />
          <StatCard
            icon={Star}
            iconClassName="bg-amber-50 text-amber-600"
            label="Customer satisfaction"
            value={csat?.average == null ? "—" : `${csat.average} / 5`}
            hint={
              !csat || csat.responses === 0
                ? "No ratings in the last 30 days"
                : `Last 30 days · ${plural(csat.responses, "rating")} · ${csat.positiveRate}% positive`
            }
          />
        </>
      ) : (
        <InsightsOnPaidPlans
          tenantSlug={tenantSlug}
          canSeePlans={canSeePlans}
        />
      )}
    </div>
  );
}

/**
 * Stands in for the first response and CSAT tiles on the Free plan. Nothing
 * is fetched for it. No "upgrade" wording: the e2e suite keeps that for the
 * fully locked screens.
 */
function InsightsOnPaidPlans({
  tenantSlug,
  canSeePlans,
}: {
  tenantSlug: string;
  canSeePlans: boolean;
}) {
  return (
    <div
      className={cn(
        DASHBOARD_CARD,
        "flex min-w-0 flex-col justify-between gap-3 border-dashed p-4 sm:p-5",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 pt-1 text-[13px] leading-snug font-medium text-slate-500">
          First response &amp; CSAT
        </p>
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500">
          <Lock className="size-4" strokeWidth={1.9} aria-hidden />
        </span>
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-sm leading-snug text-slate-600">
          Response times and ratings are on the Pro plan and above.
        </p>
        {canSeePlans ? (
          <Link
            href={tenantPath(tenantSlug, TENANT_ROUTES.ACCOUNT.PLANS)}
            className="w-fit text-xs font-semibold text-brand-ink hover:underline"
          >
            Compare plans
          </Link>
        ) : (
          <p className="text-xs text-slate-400">
            Ask a workspace admin about plans.
          </p>
        )}
      </div>
    </div>
  );
}

function StatusBreakdown({
  data,
  className,
}: {
  data: HomeData;
  className?: string;
}) {
  const { queue } = data;

  return (
    <DashboardPanel
      icon={ListTodo}
      title="Open tickets by status"
      description={
        queue.total === 0
          ? "Nothing open right now"
          : `${plural(queue.total, "ticket")} open · ${queue.unassigned} unassigned`
      }
      className={className}
    >
      {queue.total === 0 ? (
        <DashboardEmpty>No open tickets. The queue is clear.</DashboardEmpty>
      ) : (
        <ul className="flex flex-col gap-4">
          {HOME_OPEN_STATUSES.map((status) => {
            const n = queue.byStatus[status];
            const pct = queue.total === 0 ? 0 : (n / queue.total) * 100;
            return (
              <li key={status} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="flex items-center gap-2 font-medium text-slate-700">
                    <span
                      aria-hidden
                      className={cn("size-2 rounded-full", STATUS_BAR[status])}
                    />
                    {TICKET_STATUS_LABELS[status]}
                  </span>
                  <span className="font-semibold text-foreground tabular-nums">
                    {n}
                  </span>
                </div>
                <div
                  aria-hidden
                  className="h-2 overflow-hidden rounded-full bg-slate-100"
                >
                  <div
                    className={cn("h-full rounded-full", STATUS_BAR[status])}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </DashboardPanel>
  );
}

function MyTickets({
  data,
  tenantSlug,
  queueHref,
  className,
}: {
  data: HomeData;
  tenantSlug: string;
  queueHref: string;
  className?: string;
}) {
  const { myTickets, sla } = data;
  const nowMs = Date.parse(data.generatedAt);
  const shown = myTickets.items.length;

  return (
    <DashboardPanel
      icon={UserRound}
      title="My open tickets"
      description={
        myTickets.total === 0
          ? "Nothing assigned to you"
          : myTickets.total > shown
            ? `The ${shown} nearest SLA deadlines of ${myTickets.total} assigned to you`
            : "Nearest SLA deadline first"
      }
      action={
        <Link
          href={queueHref}
          className="text-xs font-semibold text-brand-ink hover:underline"
        >
          View queue
        </Link>
      }
      className={className}
      bodyClassName="px-2 pb-2 pt-3"
    >
      {shown === 0 ? (
        <DashboardEmpty icon={UserRound}>
          No open tickets are assigned to you right now.
        </DashboardEmpty>
      ) : (
        <ul className="flex flex-col">
          {myTickets.items.map((ticket) => {
            const deadline = describeDeadline(
              ticket,
              nowMs,
              sla.atRiskWindowMins,
            );
            return (
              <li key={ticket.id}>
                <Link
                  href={tenantPath(
                    tenantSlug,
                    `${TENANT_ROUTES.TICKETS}/${ticket.id}`,
                  )}
                  className="flex items-center gap-3 rounded-lg px-3 py-3 transition-colors outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {ticket.subject}
                    </p>
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                      <span className="font-mono tabular-nums">
                        #{ticket.number}
                      </span>
                      <span aria-hidden>·</span>
                      <span>{TICKET_STATUS_LABELS[ticket.status]}</span>
                      <span aria-hidden>·</span>
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          aria-hidden
                          className={cn(
                            "size-1.5 rounded-full",
                            PRIORITY_DOT[ticket.priority],
                          )}
                        />
                        {TICKET_PRIORITY_LABELS[ticket.priority]}
                      </span>
                    </p>
                  </div>
                  <span
                    className={cn(
                      "inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset",
                      DEADLINE_PILL[deadline.tone],
                    )}
                  >
                    {deadline.text}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </DashboardPanel>
  );
}
