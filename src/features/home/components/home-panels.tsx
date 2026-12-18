import { ArrowDown, ArrowUp, Flag, Lock, ShieldCheck, Tag } from "lucide-react";

import Link from "@/components/shared/hover-prefetch-link";
import {
  DashboardEmpty,
  DashboardPanel,
} from "@/components/shared/dashboard-ui";
import {
  TICKET_PRIORITIES,
  TICKET_PRIORITY_LABELS,
  type TicketPriority,
} from "@/features/tickets/types/tickets.types";
import { TENANT_ROUTES, tenantPath } from "@/lib/tenancy";
import { cn } from "@/lib/utils";
import { describeSlaCompliance, percentOf } from "../lib/home-data";
import { SLA_COMPLIANCE_TARGET_PCT, type HomeData } from "../types/home.types";

/** Legend dots and donut arcs share one colour per priority. */
const PRIORITY_COLOR: Record<TicketPriority, { dot: string; stroke: string }> =
  {
    urgent: { dot: "bg-red-500", stroke: "stroke-red-500" },
    high: { dot: "bg-amber-500", stroke: "stroke-amber-500" },
    normal: { dot: "bg-emerald-500", stroke: "stroke-emerald-500" },
    low: { dot: "bg-slate-400", stroke: "stroke-slate-400" },
  };

const DONUT_RADIUS = 15.9155; // circumference 100, so an arc's length is its percentage
const DONUT_GAP = 0.8; // a hairline of white between segments

/** Open tickets split by priority: a donut with the total, and a legend. */
export function PriorityBreakdown({
  data,
  tenantSlug,
  className,
}: {
  data: HomeData;
  tenantSlug: string;
  className?: string;
}) {
  const { byPriority, total } = data.queue;
  const shown = TICKET_PRIORITIES.filter((p) => byPriority[p] > 0);

  // Each arc starts where the ones before it end.
  const shares = shown.map((p) => (byPriority[p] / total) * 100);
  const arcs = shown.map((priority, i) => ({
    priority,
    length: shown.length > 1 ? Math.max(shares[i] - DONUT_GAP, 0) : shares[i],
    offset: shares.slice(0, i).reduce((sum, n) => sum + n, 0),
  }));

  return (
    <DashboardPanel
      icon={Flag}
      title="Tickets by priority"
      description="Open tickets"
      className={className}
    >
      {total === 0 ? (
        <DashboardEmpty icon={Flag}>No open tickets right now.</DashboardEmpty>
      ) : (
        <div className="flex flex-wrap items-center gap-6">
          <div className="relative size-28 shrink-0">
            <svg
              viewBox="0 0 36 36"
              className="size-full -rotate-90"
              role="img"
              aria-label={`${total} open tickets by priority`}
            >
              <circle
                cx="18"
                cy="18"
                r={DONUT_RADIUS}
                fill="none"
                className="stroke-slate-100"
                strokeWidth="4.5"
              />
              {arcs.map((arc) => (
                <circle
                  key={arc.priority}
                  cx="18"
                  cy="18"
                  r={DONUT_RADIUS}
                  fill="none"
                  className={PRIORITY_COLOR[arc.priority].stroke}
                  strokeWidth="4.5"
                  strokeDasharray={`${arc.length} ${100 - arc.length}`}
                  strokeDashoffset={-arc.offset}
                />
              ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-heading text-2xl leading-none font-bold tabular-nums">
                {total}
              </span>
              <span className="mt-1 text-[11px] text-slate-500">
                {total === 1 ? "Ticket" : "Tickets"}
              </span>
            </div>
          </div>

          <ul className="flex min-w-36 flex-1 flex-col gap-2.5">
            {TICKET_PRIORITIES.map((priority) => {
              const n = byPriority[priority];
              return (
                <li key={priority}>
                  <Link
                    href={`${tenantPath(tenantSlug, TENANT_ROUTES.TICKETS)}?priority=${priority}`}
                    className="flex items-center justify-between gap-3 rounded-md text-sm outline-none hover:text-brand-ink focus-visible:ring-2 focus-visible:ring-ring/50"
                  >
                    <span className="flex items-center gap-2 font-medium text-slate-700">
                      <span
                        aria-hidden
                        className={cn(
                          "size-2 rounded-full",
                          PRIORITY_COLOR[priority].dot,
                        )}
                      />
                      {TICKET_PRIORITY_LABELS[priority]}
                    </span>
                    <span className="tabular-nums">
                      <span className="font-semibold text-foreground">{n}</span>{" "}
                      <span className="text-xs text-slate-500">
                        ({percentOf(n, total)}%)
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </DashboardPanel>
  );
}

/**
 * The share of SLA clocks met in the last 30 days, its change from the 30
 * before, and how far it is from the target. A Reports figure, so the Free
 * plan gets a note instead (nothing is computed for it).
 */
export function SlaCompliancePanel({
  data,
  tenantSlug,
  canSeePlans,
  className,
}: {
  data: HomeData;
  tenantSlug: string;
  canSeePlans: boolean;
  className?: string;
}) {
  const compliance = data.slaCompliance;

  if (!compliance) {
    return (
      <DashboardPanel
        icon={ShieldCheck}
        title="SLA compliance"
        className={className}
      >
        <div className="flex h-full items-start gap-3 rounded-lg border border-dashed border-border p-4">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500">
            <Lock className="size-4" strokeWidth={1.9} aria-hidden />
          </span>
          <div className="flex flex-col gap-1">
            <p className="text-sm leading-snug text-slate-600">
              SLA compliance is on the Pro plan and above.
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
      </DashboardPanel>
    );
  }

  const { rate, change } = describeSlaCompliance(compliance);
  const target = SLA_COMPLIANCE_TARGET_PCT;

  return (
    <DashboardPanel
      icon={ShieldCheck}
      title="SLA compliance"
      description="Last 30 days"
      className={className}
      action={
        change === null ? null : (
          <span
            className={cn(
              "inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-semibold tabular-nums",
              change > 0 && "bg-emerald-50 text-emerald-700",
              change < 0 && "bg-red-50 text-red-700",
              change === 0 && "bg-slate-100 text-slate-600",
            )}
            title="Change from the 30 days before"
          >
            {change > 0 && <ArrowUp className="size-3.5" aria-hidden />}
            {change < 0 && <ArrowDown className="size-3.5" aria-hidden />}
            {change === 0
              ? "No change"
              : `${change > 0 ? "+" : "−"}${Math.abs(change)}%`}
          </span>
        )
      }
    >
      {rate === null ? (
        <DashboardEmpty icon={ShieldCheck}>
          No SLA targets came due in the last 30 days.
        </DashboardEmpty>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex items-end justify-between gap-3">
            <div className="flex flex-col">
              <span className="font-heading text-3xl leading-none font-bold tabular-nums">
                {rate}%
              </span>
              <span className="mt-1.5 text-xs text-slate-500">
                {compliance.met} of {compliance.total} SLA targets met
              </span>
            </div>
            <span className="text-xs text-slate-500">Target: {target}%</span>
          </div>
          <div
            className="relative h-2.5 rounded-full bg-slate-100"
            role="meter"
            aria-label="SLA compliance"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={rate}
          >
            <div
              className="h-full rounded-full bg-brand-600"
              style={{ width: `${rate}%` }}
            />
            <span
              aria-hidden
              title={`Target ${target}%`}
              className="absolute -top-1 h-4.5 w-0.5 rounded-full bg-slate-400"
              style={{ left: `${target}%` }}
            />
          </div>
        </div>
      )}
    </DashboardPanel>
  );
}

/**
 * Open tickets by category (tag). Each bar is its share of all open tickets;
 * a ticket with several tags counts under each, so the bars can add up to
 * more than the total.
 */
export function TopCategories({
  data,
  className,
}: {
  data: HomeData;
  className?: string;
}) {
  const { categories, queue } = data;
  const rows = [
    ...categories.top.map((c) => ({ key: c.id, name: c.name, n: c.tickets })),
    ...(categories.other > 0
      ? [{ key: "other", name: "Other", n: categories.other }]
      : []),
  ];

  return (
    <DashboardPanel
      icon={Tag}
      title="Top categories"
      description="By open tickets"
      className={className}
    >
      {rows.length === 0 ? (
        <DashboardEmpty icon={Tag}>
          {queue.total === 0
            ? "No open tickets right now."
            : "No open ticket has a tag yet. Tag tickets to see what they're about."}
        </DashboardEmpty>
      ) : (
        <div className="flex flex-col gap-3">
          <ul className="flex flex-col gap-2.5">
            {rows.map((row) => (
              <li
                key={row.key}
                className="grid grid-cols-[minmax(0,10rem)_1fr_2rem] items-center gap-4 text-sm"
              >
                <span className="truncate text-slate-700" title={row.name}>
                  {row.name}
                </span>
                <span
                  aria-hidden
                  className="h-2 overflow-hidden rounded-full bg-slate-100"
                >
                  <span
                    className="block h-full rounded-full bg-brand-600"
                    style={{
                      width: `${queue.total > 0 ? Math.min((row.n / queue.total) * 100, 100) : 0}%`,
                    }}
                  />
                </span>
                <span className="text-right font-semibold text-foreground tabular-nums">
                  {row.n}
                </span>
              </li>
            ))}
          </ul>
          {categories.untagged > 0 && (
            <p className="text-xs text-slate-500">
              {categories.untagged} open{" "}
              {categories.untagged === 1 ? "ticket has" : "tickets have"} no
              tag.
            </p>
          )}
        </div>
      )}
    </DashboardPanel>
  );
}
