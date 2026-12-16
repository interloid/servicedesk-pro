import { describe, expect, it } from "vitest";

import {
  DEFAULT_TICKET_SORT,
  isDefaultTicketSort,
  nextTicketSort,
  parseTicketSort,
  ticketOrderTerms,
} from "./sort";

describe("parseTicketSort", () => {
  it("opens on the nearest SLA deadline", () => {
    expect(parseTicketSort(undefined, undefined)).toEqual({
      key: "sla_due",
      direction: "asc",
    });
  });

  it.each(["bogus", "", "sla_due_at", "assignee"])(
    "falls back to the default for %j",
    (sort) => {
      expect(parseTicketSort(sort, "desc")).toEqual(DEFAULT_TICKET_SORT);
    },
  );

  it("starts each column its own way when no direction is given", () => {
    expect(parseTicketSort("priority", null).direction).toBe("desc");
    expect(parseTicketSort("updated_at", null).direction).toBe("desc");
    expect(parseTicketSort("subject", null).direction).toBe("asc");
  });

  it("keeps an explicit direction, and ignores a malformed one", () => {
    expect(parseTicketSort("priority", "asc").direction).toBe("asc");
    expect(parseTicketSort("priority", "sideways").direction).toBe("desc");
  });

  it("still reads an old ?sort=created_at link", () => {
    expect(parseTicketSort("created_at", undefined)).toEqual({
      key: "created_at",
      direction: "desc",
    });
  });
});

describe("nextTicketSort", () => {
  it("flips the active column", () => {
    expect(nextTicketSort(DEFAULT_TICKET_SORT, "sla_due")).toEqual({
      key: "sla_due",
      direction: "desc",
    });
  });

  it("starts another column in its own direction", () => {
    expect(nextTicketSort(DEFAULT_TICKET_SORT, "priority")).toEqual({
      key: "priority",
      direction: "desc",
    });
  });

  it("knows the default when it comes back round", () => {
    const flipped = nextTicketSort(DEFAULT_TICKET_SORT, "sla_due");
    expect(isDefaultTicketSort(flipped)).toBe(false);
    expect(isDefaultTicketSort(nextTicketSort(flipped, "sla_due"))).toBe(true);
  });
});

describe("ticketOrderTerms", () => {
  const columns = (sort: Parameters<typeof ticketOrderTerms>[0]) =>
    ticketOrderTerms(sort).map((t) => t.column);

  it("orders by deadline, then priority, then age", () => {
    expect(ticketOrderTerms(DEFAULT_TICKET_SORT)).toEqual([
      { column: "sla_due_at", ascending: true, nullsFirst: false },
      { column: "priority", ascending: false },
      { column: "created_at", ascending: true },
      { column: "id", ascending: true },
    ]);
  });

  it("keeps tickets with nothing due last, whichever way deadlines run", () => {
    const [due] = ticketOrderTerms({ key: "sla_due", direction: "desc" });
    expect(due).toEqual({
      column: "sla_due_at",
      ascending: false,
      nullsFirst: false,
    });
  });

  it("breaks a priority tie by deadline", () => {
    expect(columns({ key: "priority", direction: "desc" })).toEqual([
      "priority",
      "sla_due_at",
      "created_at",
      "id",
    ]);
  });

  it("ends every order on id, so pages are stable", () => {
    for (const key of [
      "sla_due",
      "priority",
      "updated_at",
      "subject",
      "created_at",
    ] as const) {
      expect(columns({ key, direction: "asc" }).at(-1)).toBe("id");
    }
  });
});
