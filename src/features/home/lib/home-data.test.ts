import { describe, expect, it } from "vitest";

import {
  describeDeadline,
  describeSlaCompliance,
  formatResponseMinutes,
  formatWindow,
  parseHomeDashboard,
} from "./home-data";

const RAW = {
  generated_at: "2026-12-15T10:00:00+00:00",
  queue: { new: 4, open: 3, pending: 2, on_hold: 1, unassigned: 5 },
  sla: { breached: 2, at_risk: 1, at_risk_window_mins: 120 },
  my_tickets: {
    total: 7,
    items: [
      {
        id: "t1",
        number: 14,
        subject: "Charged twice",
        status: "open",
        priority: "urgent",
        next_due_at: "2026-12-15T09:00:00+00:00",
        breached: true,
        paused: false,
      },
      { not: "a ticket" },
    ],
  },
  first_response: { avg_minutes: 42.5, tickets: 12 },
  csat: { average: 4.6, positive_rate: 91.7, responses: 24 },
  by_priority: { urgent: 1, high: 3, normal: 5, low: 1 },
  categories: {
    top: [
      { id: "g1", name: "Account & Access", color: null, tickets: 5 },
      { name: "no id" },
    ],
    other: 2,
    untagged: 3,
  },
  sla_compliance: { met: 39, total: 50, prev_met: 36, prev_total: 50 },
};

describe("parseHomeDashboard", () => {
  it("maps the RPC's jsonb onto the page's types", () => {
    const data = parseHomeDashboard(RAW);

    expect(data.queue).toEqual({
      byStatus: { new: 4, open: 3, pending: 2, on_hold: 1 },
      byPriority: { urgent: 1, high: 3, normal: 5, low: 1 },
      total: 10,
      unassigned: 5,
    });
    expect(data.sla).toEqual({ breached: 2, atRisk: 1, atRiskWindowMins: 120 });
    expect(data.myTickets.total).toBe(7);
    expect(data.myTickets.items).toEqual([
      {
        id: "t1",
        number: 14,
        subject: "Charged twice",
        status: "open",
        priority: "urgent",
        nextDueAt: "2026-12-15T09:00:00+00:00",
        breached: true,
        paused: false,
      },
    ]);
    expect(data.firstResponse).toEqual({ avgMinutes: 42.5, tickets: 12 });
    expect(data.csat).toEqual({
      average: 4.6,
      positiveRate: 91.7,
      responses: 24,
    });
    expect(data.categories).toEqual({
      top: [{ id: "g1", name: "Account & Access", tickets: 5 }],
      other: 2,
      untagged: 3,
    });
    expect(data.slaCompliance).toEqual({
      met: 39,
      total: 50,
      prevMet: 36,
      prevTotal: 50,
    });
  });

  it("reads a missing priority or category breakdown as empty", () => {
    const data = parseHomeDashboard({
      ...RAW,
      by_priority: undefined,
      categories: undefined,
    });

    expect(data.categories).toEqual({ top: [], other: 0, untagged: 0 });
    expect(data.queue.byPriority).toEqual({
      urgent: 0,
      high: 0,
      normal: 0,
      low: 0,
    });
  });

  it("keeps a missing average as null, not 0", () => {
    const data = parseHomeDashboard({
      ...RAW,
      first_response: { avg_minutes: null, tickets: 0 },
      csat: { average: null, positive_rate: null, responses: 0 },
    });

    expect(data.firstResponse?.avgMinutes).toBeNull();
    expect(data.csat?.average).toBeNull();
  });

  it("leaves out the insights the plan doesn't include", () => {
    const data = parseHomeDashboard({
      ...RAW,
      first_response: null,
      csat: null,
      sla_compliance: null,
    });

    expect(data.firstResponse).toBeNull();
    expect(data.csat).toBeNull();
    expect(data.slaCompliance).toBeNull();
  });

  it("throws on an unexpected shape rather than showing zeros", () => {
    expect(() => parseHomeDashboard(null)).toThrow();
    expect(() => parseHomeDashboard({ queue: {} })).toThrow();
  });
});

describe("describeSlaCompliance", () => {
  it("gives the rate and its change in points", () => {
    expect(
      describeSlaCompliance({ met: 39, total: 50, prevMet: 36, prevTotal: 50 }),
    ).toEqual({ rate: 78, change: 6 });
  });

  it("shows no change when the earlier period closed no clocks", () => {
    expect(
      describeSlaCompliance({ met: 5, total: 10, prevMet: 0, prevTotal: 0 }),
    ).toEqual({ rate: 50, change: null });
  });

  it("has no rate when nothing closed", () => {
    expect(
      describeSlaCompliance({ met: 0, total: 0, prevMet: 3, prevTotal: 4 }),
    ).toEqual({ rate: null, change: null });
  });
});

describe("describeDeadline", () => {
  const now = Date.parse("2026-12-15T10:00:00Z");
  const at = (mins: number) => new Date(now + mins * 60000).toISOString();

  it("reads a breach by how long ago the deadline passed", () => {
    expect(
      describeDeadline(
        { nextDueAt: at(-90), breached: true, paused: false },
        now,
        120,
      ),
    ).toEqual({ tone: "breached", text: "Breached 1h 30m ago" });
  });

  it("marks a deadline inside the at-risk window as soon", () => {
    expect(
      describeDeadline(
        { nextDueAt: at(45), breached: false, paused: false },
        now,
        120,
      ),
    ).toEqual({ tone: "soon", text: "Due in 45m" });
  });

  it("marks a later deadline as later", () => {
    expect(
      describeDeadline(
        { nextDueAt: at(60 * 26), breached: false, paused: false },
        now,
        120,
      ).tone,
    ).toBe("later");
  });

  it("tells a paused clock from no SLA at all", () => {
    expect(
      describeDeadline(
        { nextDueAt: null, breached: false, paused: true },
        now,
        120,
      ),
    ).toEqual({ tone: "paused", text: "SLA paused" });
    expect(
      describeDeadline(
        { nextDueAt: null, breached: false, paused: false },
        now,
        120,
      ),
    ).toEqual({ tone: "none", text: "No SLA" });
  });
});

describe("formatting", () => {
  it("formats response minutes like Reports", () => {
    expect(formatResponseMinutes(42.4)).toBe("42m");
    expect(formatResponseMinutes(192)).toBe("3.2h");
    expect(formatResponseMinutes(60 * 36)).toBe("1.5d");
  });

  it("formats the at-risk window", () => {
    expect(formatWindow(120)).toBe("2 hours");
    expect(formatWindow(60)).toBe("1 hour");
    expect(formatWindow(90)).toBe("90 minutes");
  });
});
