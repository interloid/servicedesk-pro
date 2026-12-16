import type {
  TicketPriority,
  TicketStatus,
} from "@/features/tickets/types/tickets.types";

/** The open statuses, in the order the queue moves through them. */
export const HOME_OPEN_STATUSES = [
  "new",
  "open",
  "pending",
  "on_hold",
] as const satisfies readonly TicketStatus[];

export type HomeOpenStatus = (typeof HOME_OPEN_STATUSES)[number];

export interface HomeQueue {
  byStatus: Record<HomeOpenStatus, number>;
  /** The same open tickets, split by priority. */
  byPriority: Record<TicketPriority, number>;
  total: number;
  unassigned: number;
}

export interface HomeSla {
  /** Open tickets with a clock that ran out. */
  breached: number;
  /** Open tickets, not breached, with a running clock due within the window. */
  atRisk: number;
  atRiskWindowMins: number;
}

export interface HomeTicket {
  id: string;
  number: number;
  subject: string;
  status: TicketStatus;
  priority: TicketPriority;
  /** The nearest deadline of a running or breached clock; null for none. */
  nextDueAt: string | null;
  breached: boolean;
  /** A clock is paused while the ticket waits on the customer. */
  paused: boolean;
}

export interface HomeFirstResponse {
  /** Mean minutes to the first public reply, on the SLA's clock. */
  avgMinutes: number | null;
  tickets: number;
}

export interface HomeCsat {
  average: number | null;
  positiveRate: number | null;
  responses: number;
}

/** A tag, as a category, with how many open tickets carry it. */
export interface HomeCategory {
  id: string;
  name: string;
  tickets: number;
}

/**
 * Open tickets by category (tag): the four biggest, then tickets whose tags
 * are all outside those, then tickets with no tag. A ticket with several tags
 * counts under each.
 */
export interface HomeCategories {
  top: HomeCategory[];
  other: number;
  untagged: number;
}

/**
 * SLA clocks (first response and resolution) that closed in the last 30 days,
 * and in the 30 days before: Reports' attainment, on the same rule.
 */
export interface HomeSlaCompliance {
  met: number;
  total: number;
  prevMet: number;
  prevTotal: number;
}

/** The share of clocks met that the SLA compliance panel measures against. */
export const SLA_COMPLIANCE_TARGET_PCT = 90;

export interface HomeData {
  /** The database's `now()` for this read: every relative time is from it. */
  generatedAt: string;
  queue: HomeQueue;
  sla: HomeSla;
  categories: HomeCategories;
  myTickets: { total: number; items: HomeTicket[] };
  /** Null when the plan leaves Reports figures out (Free). */
  firstResponse: HomeFirstResponse | null;
  csat: HomeCsat | null;
  /** Null when the plan leaves Reports figures out (Free). */
  slaCompliance: HomeSlaCompliance | null;
}
