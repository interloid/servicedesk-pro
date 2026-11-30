// The monthly / annual billing rules, shared with the Edge Functions so the
// app shows exactly what the subscription function charges (the annual
// upgrade proration in particular). The source has no imports of its own,
// which is what lets both runtimes use it.
export {
  ANNUAL_DISCOUNT_PERCENT,
  annualPriceFor,
  chargeOf,
  classifyPlanChange,
  intervalAdjective,
  intervalOf,
  monthlyEquivalentOf,
  round2,
  upgradeAmount,
  type BillingInterval,
  type IntervalPlan,
  type PlanChangeKind,
} from "../../../../supabase/functions/_shared/billing-interval";

import type { BillingInterval } from "../../../../supabase/functions/_shared/billing-interval";

/** Per year, what paying yearly saves over twelve monthly charges. */
export function yearlySaving(monthlyCharge: number, annualCharge: number) {
  return Math.max(
    0,
    Math.round((monthlyCharge * 12 - annualCharge) * 100) / 100,
  );
}

/** That saving as a whole percentage of twelve monthly charges. */
export function yearlySavingPercent(
  monthlyCharge: number,
  annualCharge: number,
) {
  const full = monthlyCharge * 12;
  return full > 0
    ? Math.max(0, Math.round(((full - annualCharge) / full) * 100))
    : 0;
}

export function intervalShort(interval: BillingInterval): "mo" | "yr" {
  return interval === "year" ? "yr" : "mo";
}
