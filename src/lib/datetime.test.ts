import { describe, expect, it } from "vitest";

import {
  closestWorkspaceLocale,
  createDateFormatter,
  NO_DATE,
  toDateSettings,
} from "./datetime";

// 2026-12-15 20:30 UTC: still the 15th in New York, already the 16th in Kolkata.
const AT = "2026-12-15T20:30:00Z";

const us = createDateFormatter({
  locale: "en-US",
  timeZone: "America/New_York",
});
const gb = createDateFormatter({ locale: "en-GB", timeZone: "Europe/London" });
const india = createDateFormatter({
  locale: "en-IN",
  timeZone: "Asia/Kolkata",
});

// Intl separates a time from AM/PM with a narrow no-break space.
const plain = (s: string) => s.replace(/[  ]/g, " ");

describe("createDateFormatter", () => {
  it("writes the date in the workspace's locale", () => {
    expect(us.date(AT)).toBe("Dec 15, 2026");
    expect(gb.date(AT)).toBe("15 Dec 2026");
  });

  it("puts the date on the workspace's day, not the viewer's", () => {
    expect(us.dayKey(AT)).toBe("2026-12-15");
    expect(india.dayKey(AT)).toBe("2026-12-16");
    expect(india.date(AT)).toBe("16 Dec 2026");
  });

  it("uses the locale's clock", () => {
    expect(plain(us.time(AT))).toBe("3:30 PM");
    expect(gb.time(AT)).toBe("20:30");
    expect(plain(us.dateTime(AT))).toBe("Dec 15, 2026, 3:30 PM");
  });

  it("never shifts a calendar day", () => {
    for (const f of [us, gb, india]) {
      expect(f.calendarDate("2027-01-01")).toContain("2027");
      expect(f.calendarDate("2027-01-01")).toMatch(/\b1\b/);
    }
    expect(us.calendarDate("2027-01-01", "long")).toBe("January 1, 2027");
    expect(gb.calendarDate("2027-01-01")).toBe("1 Jan 2027");
  });

  it("names the zone", () => {
    expect(us.timeZoneName(AT)).toBe("EST");
    expect(gb.timeZoneName(AT)).toBe("GMT");
  });

  it("labels chat days relative to now, in the workspace's zone", () => {
    const now = Date.parse("2026-12-16T15:00:00Z");
    expect(us.chatDay(AT, now)).toBe("Yesterday");
    expect(india.chatDay(AT, now)).toBe("Today");
    expect(us.chatDay("2026-12-11T15:00:00Z", now)).toBe("Friday");
    expect(us.chatDay("2026-11-02T15:00:00Z", now)).toBe("Nov 2");
    expect(us.chatDay("2025-11-02T15:00:00Z", now)).toBe("Nov 2, 2025");
  });

  it("shows a dash for nothing or nonsense", () => {
    for (const value of [null, undefined, "", "not a date"]) {
      expect(us.date(value)).toBe(NO_DATE);
    }
    expect(us.calendarDate("2027-13")).toBe(NO_DATE);
  });

  it("is one instance per locale and zone", () => {
    expect(
      createDateFormatter({ locale: "en-US", timeZone: "America/New_York" }),
    ).toBe(us);
  });
});

describe("toDateSettings", () => {
  it("keeps good values", () => {
    expect(toDateSettings("en-GB", "Europe/London")).toEqual({
      locale: "en-GB",
      timeZone: "Europe/London",
    });
  });

  it("falls back for unknown locales and zones", () => {
    expect(toDateSettings("de-DE", "Mars/Olympus")).toEqual({
      locale: "en-US",
      timeZone: "UTC",
    });
  });
});

describe("closestWorkspaceLocale", () => {
  it("takes the first supported language", () => {
    expect(closestWorkspaceLocale(["fr-FR", "en-GB", "en-US"])).toBe("en-GB");
    expect(closestWorkspaceLocale("en-in")).toBe("en-IN");
  });

  it("defaults to en-US", () => {
    expect(closestWorkspaceLocale(["en", "de-DE"])).toBe("en-US");
    expect(closestWorkspaceLocale(undefined)).toBe("en-US");
  });
});
