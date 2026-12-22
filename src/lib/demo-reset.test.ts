import { describe, expect, it } from "vitest";

import {
  describeResetPeriod,
  formatCountdown,
  nextResetAt,
  parseResetHours,
} from "./demo-reset";

const at = (iso: string) => Date.parse(iso);

describe("parseResetHours", () => {
  it("accepts whole hours from 1 to 24", () => {
    expect(parseResetHours("1")).toBe(1);
    expect(parseResetHours(" 6 ")).toBe(6);
    expect(parseResetHours("24")).toBe(24);
  });

  it("treats anything else as no schedule", () => {
    for (const value of [undefined, "", "0", "25", "1.5", "-1", "abc"]) {
      expect(parseResetHours(value)).toBeNull();
    }
  });
});

describe("nextResetAt", () => {
  it("is the next top of the hour for an hourly reset", () => {
    expect(nextResetAt(at("2026-12-16T10:26:44Z"), 1)).toBe(
      at("2026-12-16T11:00:00Z"),
    );
  });

  it("moves on when it is exactly reset time", () => {
    expect(nextResetAt(at("2026-12-16T11:00:00Z"), 1)).toBe(
      at("2026-12-16T12:00:00Z"),
    );
  });

  it("counts from midnight UTC, as the workflow does", () => {
    expect(nextResetAt(at("2026-12-16T13:05:00Z"), 6)).toBe(
      at("2026-12-16T18:00:00Z"),
    );
    // 5 doesn't divide 24: the last slot is 20:00, then midnight.
    expect(nextResetAt(at("2026-12-16T21:00:00Z"), 5)).toBe(
      at("2026-12-17T00:00:00Z"),
    );
    expect(nextResetAt(at("2026-12-16T09:00:00Z"), 24)).toBe(
      at("2026-12-17T00:00:00Z"),
    );
  });
});

describe("labels", () => {
  it("describes the period", () => {
    expect(describeResetPeriod(1)).toBe("every hour");
    expect(describeResetPeriod(6)).toBe("every 6 hours");
  });

  it("formats the countdown", () => {
    expect(formatCountdown(33 * 60_000 + 16_000)).toBe("33:16");
    expect(formatCountdown(5 * 3_600_000 + 61_000)).toBe("5:01:01");
    expect(formatCountdown(-5)).toBe("00:00");
  });
});
