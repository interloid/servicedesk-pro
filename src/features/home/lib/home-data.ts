import {
  TICKET_PRIORITIES,
  isTicketPriority,
  isTicketStatus,
} from "@/features/tickets/types/tickets.types";
import { formatSlaDuration } from "@/features/tickets/lib/sla";
import {
  HOME_OPEN_STATUSES,
  type HomeCategory,
  type HomeCsat,
  type HomeData,
  type HomeFirstResponse,
  type HomeSlaCompliance,
  type HomeTicket,
} from "../types/home.types";

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A count: Postgres bigints arrive as numbers; anything else is a 0. */
function count(value: unknown): number {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : 0;
}

/** A figure that may be missing: null stays null instead of reading as 0. */
function figure(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

function toTicket(row: unknown): HomeTicket | null {
  if (!isObject(row) || typeof row.id !== "string") return null;

  return {
    id: row.id,
    number: count(row.number),
    subject:
      typeof row.subject === "string" && row.subject.trim()
        ? row.subject
        : "(no subject)",
    status: isTicketStatus(row.status) ? row.status : "open",
    priority: isTicketPriority(row.priority) ? row.priority : "normal",
    nextDueAt: typeof row.next_due_at === "string" ? row.next_due_at : null,
    breached: row.breached === true,
    paused: row.paused === true,
  };
}

/**
 * The home_dashboard RPC's jsonb, as the page's types. A shape the page does
 * not expect throws: a dashboard of quiet zeros would read as a quiet day.
 */
export function parseHomeDashboard(raw: unknown): HomeData {
  if (
    !isObject(raw) ||
    !isObject(raw.queue) ||
    !isObject(raw.sla) ||
    !isObject(raw.my_tickets)
  ) {
    throw new Error("[home] home_dashboard returned an unexpected shape");
  }

  const { queue, sla, my_tickets: mine } = raw;

  const byStatus = Object.fromEntries(
    HOME_OPEN_STATUSES.map((status) => [status, count(queue[status])]),
  ) as HomeData["queue"]["byStatus"];

  // Missing on a database without migration 20261216160000: zeros, so the
  // panel says "no open tickets" rather than the whole page failing.
  const priority = isObject(raw.by_priority) ? raw.by_priority : {};
  const byPriority = Object.fromEntries(
    TICKET_PRIORITIES.map((p) => [p, count(priority[p])]),
  ) as HomeData["queue"]["byPriority"];

  const categories = isObject(raw.categories) ? raw.categories : {};
  const topCategories = (Array.isArray(categories.top) ? categories.top : [])
    .map((row): HomeCategory | null =>
      isObject(row) &&
      typeof row.id === "string" &&
      typeof row.name === "string"
        ? { id: row.id, name: row.name, tickets: count(row.tickets) }
        : null,
    )
    .filter((c): c is HomeCategory => c !== null);

  const slaCompliance: HomeSlaCompliance | null = isObject(raw.sla_compliance)
    ? {
        met: count(raw.sla_compliance.met),
        total: count(raw.sla_compliance.total),
        prevMet: count(raw.sla_compliance.prev_met),
        prevTotal: count(raw.sla_compliance.prev_total),
      }
    : null;

  const firstResponse: HomeFirstResponse | null = isObject(raw.first_response)
    ? {
        avgMinutes: figure(raw.first_response.avg_minutes),
        tickets: count(raw.first_response.tickets),
      }
    : null;

  const csat: HomeCsat | null = isObject(raw.csat)
    ? {
        average: figure(raw.csat.average),
        positiveRate: figure(raw.csat.positive_rate),
        responses: count(raw.csat.responses),
      }
    : null;

  return {
    generatedAt:
      typeof raw.generated_at === "string"
        ? raw.generated_at
        : new Date().toISOString(),
    queue: {
      byStatus,
      byPriority,
      total: Object.values(byStatus).reduce((sum, n) => sum + n, 0),
      unassigned: count(queue.unassigned),
    },
    sla: {
      breached: count(sla.breached),
      atRisk: count(sla.at_risk),
      atRiskWindowMins: count(sla.at_risk_window_mins),
    },
    categories: {
      top: topCategories,
      other: count(categories.other),
      untagged: count(categories.untagged),
    },
    myTickets: {
      total: count(mine.total),
      items: (Array.isArray(mine.items) ? mine.items : [])
        .map(toTicket)
        .filter((t): t is HomeTicket => t !== null),
    },
    firstResponse,
    csat,
    slaCompliance,
  };
}

/** A whole percentage; null when there is nothing to divide by. */
export function percentOf(part: number, whole: number): number | null {
  return whole > 0 ? Math.round((part / whole) * 100) : null;
}

/**
 * The compliance rate and its change in percentage points from the 30 days
 * before. No change is shown when either period closed no clocks.
 */
export function describeSlaCompliance(c: HomeSlaCompliance): {
  rate: number | null;
  change: number | null;
} {
  const rate = percentOf(c.met, c.total);
  const prev = percentOf(c.prevMet, c.prevTotal);
  return { rate, change: rate === null || prev === null ? null : rate - prev };
}

/** "45m", "3.2h", "1.5d": the same rounding as the Reports figures. */
export function formatResponseMinutes(minutes: number): string {
  if (minutes < 60) return `${Math.max(0, Math.round(minutes))}m`;
  const hours = minutes / 60;
  if (hours < 24) return `${Math.round(hours * 10) / 10}h`;
  return `${Math.round((hours / 24) * 10) / 10}d`;
}

/** "2 hours", "90 minutes", "1 hour". */
export function formatWindow(minutes: number): string {
  if (minutes >= 60 && minutes % 60 === 0) {
    const hours = minutes / 60;
    return `${hours} hour${hours === 1 ? "" : "s"}`;
  }
  return `${minutes} minute${minutes === 1 ? "" : "s"}`;
}

export type DeadlineTone = "breached" | "soon" | "later" | "paused" | "none";

/**
 * A ticket's nearest deadline, for the "My open tickets" list: how it reads and
 * which colour it takes. `soon` is the dashboard's at-risk window.
 */
export function describeDeadline(
  ticket: Pick<HomeTicket, "nextDueAt" | "breached" | "paused">,
  nowMs: number,
  soonMins: number,
): { tone: DeadlineTone; text: string } {
  const dueMs = ticket.nextDueAt ? Date.parse(ticket.nextDueAt) : NaN;

  if (ticket.breached) {
    return Number.isNaN(dueMs) || dueMs > nowMs
      ? { tone: "breached", text: "Breached" }
      : {
          tone: "breached",
          text: `Breached ${formatSlaDuration(nowMs - dueMs)} ago`,
        };
  }

  if (Number.isNaN(dueMs)) {
    return ticket.paused
      ? { tone: "paused", text: "SLA paused" }
      : { tone: "none", text: "No SLA" };
  }

  const leftMs = dueMs - nowMs;
  return {
    tone: leftMs <= soonMins * 60000 ? "soon" : "later",
    text: `Due in ${formatSlaDuration(leftMs)}`,
  };
}
