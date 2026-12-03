import { describe, expect, it } from "vitest";

import { isBillingPath } from "./workspace-status";

describe("isBillingPath", () => {
  it("matches the billing pages and anything under them", () => {
    expect(isBillingPath("/account/billing")).toBe(true);
    expect(isBillingPath("/account/plans")).toBe(true);
    expect(isBillingPath("/account/billing/x")).toBe(true);
  });

  it("matches whole path segments only", () => {
    expect(isBillingPath("/account/billingx")).toBe(false);
    expect(isBillingPath("/tickets")).toBe(false);
  });
});
