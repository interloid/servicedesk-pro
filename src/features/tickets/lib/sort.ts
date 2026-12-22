/**
 * How the ticket queue can be ordered, as carried in `?sort=&sortOrder=`.
 * Shared by the page (which loads the rows) and the table (which draws the
 * headers), so the two always agree on what is sorted and how.
 */

export const TICKET_SORT_KEYS = [
  "sla_due",
  "priority",
  "updated_at",
  "subject",
  // No header sorts by it; kept so an old link with ?sort=created_at works.
  "created_at",
] as const;

export type TicketSortKey = (typeof TICKET_SORT_KEYS)[number];

export type SortDirection = "asc" | "desc";

export type TicketSort = { key: TicketSortKey; direction: SortDirection };

/** The queue opens on what is due: the nearest SLA deadline first. */
export const DEFAULT_TICKET_SORT: TicketSort = {
  key: "sla_due",
  direction: "asc",
};

/** Which way a column sorts the first time it is clicked. */
export function defaultTicketSortDirection(key: TicketSortKey): SortDirection {
  // Deadlines soonest first and subjects A-Z; priority, Updated and Created
  // start with the most urgent or the newest.
  return key === "sla_due" || key === "subject" ? "asc" : "desc";
}

function isTicketSortKey(value: unknown): value is TicketSortKey {
  return (TICKET_SORT_KEYS as readonly unknown[]).includes(value);
}

/** `?sort=&sortOrder=` from the URL; anything unknown is the default order. */
export function parseTicketSort(
  sort: string | null | undefined,
  direction: string | null | undefined,
): TicketSort {
  if (!isTicketSortKey(sort)) {
    return DEFAULT_TICKET_SORT;
  }

  return {
    key: sort,
    direction:
      direction === "asc" || direction === "desc"
        ? direction
        : defaultTicketSortDirection(sort),
  };
}

/** The sort a header click asks for: flip the active one, else start fresh. */
export function nextTicketSort(
  current: TicketSort,
  key: TicketSortKey,
): TicketSort {
  if (current.key === key) {
    return { key, direction: current.direction === "asc" ? "desc" : "asc" };
  }

  return { key, direction: defaultTicketSortDirection(key) };
}

export function isDefaultTicketSort(sort: TicketSort): boolean {
  return (
    sort.key === DEFAULT_TICKET_SORT.key &&
    sort.direction === DEFAULT_TICKET_SORT.direction
  );
}

/** One ORDER BY term, in PostgREST's terms. */
export type TicketOrderTerm = {
  /** A tickets column, or the sla_due_at() computed field. */
  column: string;
  ascending: boolean;
  nullsFirst?: boolean;
};

// Nearest deadline first. Nothing due (resolved, closed, paused, no policy)
// is null, and goes last whichever way the deadlines run.
const BY_DUE: TicketOrderTerm = {
  column: "sla_due_at",
  ascending: true,
  nullsFirst: false,
};
const BY_PRIORITY: TicketOrderTerm = { column: "priority", ascending: false };
// Oldest first among equals: it has waited longest.
const BY_AGE: TicketOrderTerm = { column: "created_at", ascending: true };
// Last, so equal rows keep one order and pages never repeat or skip a ticket.
const BY_ID: TicketOrderTerm = { column: "id", ascending: true };

/**
 * ORDER BY for a sort, most significant first. Priority is the ticket_priority
 * enum, which Postgres orders low < normal < high < urgent, so descending is
 * urgent first.
 */
export function ticketOrderTerms(sort: TicketSort): TicketOrderTerm[] {
  const ascending = sort.direction === "asc";

  switch (sort.key) {
    case "sla_due":
      return [{ ...BY_DUE, ascending }, BY_PRIORITY, BY_AGE, BY_ID];
    case "priority":
      return [{ ...BY_PRIORITY, ascending }, BY_DUE, BY_AGE, BY_ID];
    case "updated_at":
      return [{ column: "updated_at", ascending }, BY_ID];
    case "subject":
      return [{ column: "subject", ascending }, BY_ID];
    case "created_at":
      return [{ column: "created_at", ascending }, BY_ID];
  }
}
