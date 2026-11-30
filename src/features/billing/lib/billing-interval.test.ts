import { describe, expect, it } from "vitest";

import {
  chargeOf,
  classifyPlanChange,
  monthlyEquivalentOf,
  upgradeAmount,
} from "./billing-interval";
import { yearlySaving, yearlySavingPercent } from "./billing-interval";

const free = {
  id: "free",
  billing_interval: "month",
  price_amount: 0,
  price_month: 0,
};
const proMonthly = {
  id: "pro",
  tier: "pro",
  billing_interval: "month",
  price_amount: 29,
  price_month: 29,
};
const proAnnual = {
  id: "pro-y",
  tier: "pro",
  billing_interval: "year",
  price_amount: 290,
  price_month: 24.17,
};
const businessMonthly = {
  id: "biz",
  tier: "business",
  billing_interval: "month",
  price_amount: 59,
  price_month: 59,
};
const businessAnnual = {
  id: "biz-y",
  tier: "business",
  billing_interval: "year",
  price_amount: 590,
  price_month: 49.17,
};

describe("charge vs monthly equivalent", () => {
  it("charges the interval price and ranks by the monthly equivalent", () => {
    expect(chargeOf(proAnnual)).toBe(290);
    expect(monthlyEquivalentOf(proAnnual)).toBe(24.17);
    expect(chargeOf(proMonthly)).toBe(29);
  });

  it("derives the monthly equivalent when the row has none", () => {
    expect(
      monthlyEquivalentOf({ billing_interval: "year", price_amount: 120 }),
    ).toBe(10);
  });
});

describe("classifyPlanChange", () => {
  const live = { hasLiveAgreement: true, hasPaidTime: true };

  it("creates an agreement for a tenant without one", () => {
    expect(
      classifyPlanChange({
        current: free,
        target: proAnnual,
        hasLiveAgreement: false,
        hasPaidTime: false,
      }),
    ).toBe("create");
  });

  it("treats Free as a cancellation", () => {
    expect(
      classifyPlanChange({ current: proAnnual, target: free, ...live }),
    ).toBe("cancel");
  });

  it("schedules monthly -> annual of the same tier, never charging today", () => {
    expect(
      classifyPlanChange({ current: proMonthly, target: proAnnual, ...live }),
    ).toBe("interval-switch");
  });

  it("schedules annual -> monthly of the same tier", () => {
    expect(
      classifyPlanChange({ current: proAnnual, target: proMonthly, ...live }),
    ).toBe("interval-switch");
  });

  it("schedules a cross-tier, cross-interval move too", () => {
    expect(
      classifyPlanChange({
        current: proMonthly,
        target: businessAnnual,
        ...live,
      }),
    ).toBe("interval-switch");
  });

  it("upgrades and downgrades within one interval", () => {
    expect(
      classifyPlanChange({
        current: proAnnual,
        target: businessAnnual,
        ...live,
      }),
    ).toBe("upgrade");
    expect(
      classifyPlanChange({
        current: businessAnnual,
        target: proAnnual,
        ...live,
      }),
    ).toBe("downgrade");
    expect(
      classifyPlanChange({
        current: proMonthly,
        target: businessMonthly,
        ...live,
      }),
    ).toBe("upgrade");
  });

  it("applies a cadence change at once when no paid time is left", () => {
    expect(
      classifyPlanChange({
        current: proMonthly,
        target: proAnnual,
        hasLiveAgreement: true,
        hasPaidTime: false,
      }),
    ).toBe("immediate");
  });
});

describe("upgradeAmount", () => {
  const start = "2026-01-01T00:00:00.000Z";
  const end = "2027-01-01T00:00:00.000Z";

  it("charges the plain difference on monthly plans", () => {
    expect(
      upgradeAmount({
        current: proMonthly,
        target: businessMonthly,
        periodStart: "2026-06-01T00:00:00Z",
        periodEnd: "2026-07-01T00:00:00Z",
        now: new Date("2026-06-20T00:00:00Z"),
      }),
    ).toBe(30);
  });

  it("prorates the yearly difference over what is left of the year", () => {
    // Halfway through a 365-day year: about half of $300.
    const amount = upgradeAmount({
      current: proAnnual,
      target: businessAnnual,
      periodStart: start,
      periodEnd: end,
      now: new Date("2026-07-02T12:00:00Z"),
    });
    expect(amount).toBeGreaterThan(149);
    expect(amount).toBeLessThan(151);
  });

  it("charges the whole difference at the start of the year", () => {
    expect(
      upgradeAmount({
        current: proAnnual,
        target: businessAnnual,
        periodStart: start,
        periodEnd: end,
        now: new Date(start),
      }),
    ).toBe(300);
  });

  it("charges nothing once the year is over", () => {
    expect(
      upgradeAmount({
        current: proAnnual,
        target: businessAnnual,
        periodStart: start,
        periodEnd: end,
        now: new Date("2027-02-01T00:00:00Z"),
      }),
    ).toBe(0);
  });

  it("falls back to the full difference without a usable period", () => {
    expect(
      upgradeAmount({
        current: proAnnual,
        target: businessAnnual,
        periodStart: null,
        periodEnd: end,
        now: new Date("2026-07-01T00:00:00Z"),
      }),
    ).toBe(300);
  });

  it("is never negative", () => {
    expect(
      upgradeAmount({
        current: businessAnnual,
        target: proAnnual,
        periodStart: start,
        periodEnd: end,
        now: new Date("2026-03-01T00:00:00Z"),
      }),
    ).toBe(0);
  });
});

describe("yearly saving", () => {
  it("is twelve months less the annual price", () => {
    expect(yearlySaving(29, 290)).toBe(58);
    expect(yearlySavingPercent(29, 290)).toBe(17);
  });

  it("is never negative", () => {
    expect(yearlySaving(29, 400)).toBe(0);
    expect(yearlySavingPercent(29, 400)).toBe(0);
  });
});

describe("fixed annual discount", () => {
  it("is 20% off twelve monthly payments, rounded up to a price ending in 9", async () => {
    const { ANNUAL_DISCOUNT_PERCENT, annualPriceFor } =
      await import("./billing-interval");
    expect(ANNUAL_DISCOUNT_PERCENT).toBe(20);
    expect(annualPriceFor(29)).toBe(279);
    expect(annualPriceFor(59)).toBe(569);
    expect(annualPriceFor(0)).toBe(0);
    expect(annualPriceFor(29) / 12).toBeCloseTo(23.25, 2);
    expect(annualPriceFor(59) / 12).toBeCloseTo(47.42, 2);
    expect(yearlySavingPercent(29, annualPriceFor(29))).toBe(20);
  });
});
