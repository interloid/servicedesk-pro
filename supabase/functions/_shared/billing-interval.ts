// Monthly vs annual billing: pure rules, no Deno or Supabase imports, so the
// same file is unit-tested with Vitest (billing-interval.test.ts).
//
// A plan row is one tier at one interval. Two prices matter:
//   price_amount  what PayPal charges every interval (charge this)
//   price_month   the generated monthly equivalent (rank and compare by this)

export type BillingInterval = "month" | "year";

export type IntervalPlan = {
  id?: string | null;
  tier?: string | null;
  billing_interval?: string | null;
  price_amount?: number | string | null;
  price_month?: number | string | null;
};

export function intervalOf(
  plan: IntervalPlan | null | undefined,
): BillingInterval {
  return plan?.billing_interval === "year" ? "year" : "month";
}

/** What PayPal charges each interval. */
export function chargeOf(plan: IntervalPlan | null | undefined): number {
  const amount = plan?.price_amount ?? plan?.price_month ?? 0;
  return Number(amount) || 0;
}

/** Monthly equivalent, for ranking plans across intervals. */
export function monthlyEquivalentOf(
  plan: IntervalPlan | null | undefined,
): number {
  if (plan?.price_month !== undefined && plan?.price_month !== null) {
    return Number(plan.price_month) || 0;
  }
  const charge = chargeOf(plan);
  return intervalOf(plan) === "year" ? round2(charge / 12) : charge;
}

/**
 * Annual billing is a fixed discount on twelve monthly payments. The annual
 * plan's price (and the yearly PayPal plan behind it) is always derived from
 * the monthly price with this, never typed in.
 */
export const ANNUAL_DISCOUNT_PERCENT = 20;

/**
 * 12 x monthly, less ANNUAL_DISCOUNT_PERCENT, rounded UP to the next whole
 * price ending in 9: Pro $29/mo -> $278.40 -> $279/yr, Business $59/mo ->
 * $566.40 -> $569/yr. Rounding up keeps the discount at or just under the
 * advertised 20% ("save up to 20%"), never over it. Free stays $0.
 */
export function annualPriceFor(monthlyPrice: number): number {
  if (!(monthlyPrice > 0)) return 0;
  const discounted = monthlyPrice * 12 * (1 - ANNUAL_DISCOUNT_PERCENT / 100);
  return Math.ceil((round2(discounted) + 1) / 10) * 10 - 1;
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export type PlanChangeKind =
  // Free/trial -> paid, or no agreement PayPal can still act on.
  | "create"
  // Paid -> Free.
  | "cancel"
  // Same interval, costs more: pay the difference now, revise now.
  | "upgrade"
  // Same interval, costs less: revise now, takes effect at period end.
  | "downgrade"
  // Other interval (any tier): revise now, takes effect at period end, the
  // new price is charged on the next billing date. Nothing is charged today.
  | "interval-switch"
  // Nothing to collect and no paid time to protect: revise and apply now.
  | "immediate";

/**
 * Which flow a paid plan change takes. Mirrors the branches in
 * supabase/functions/subscription/index.ts; that function is the authority,
 * this exists so the decision table is testable.
 */
export function classifyPlanChange(params: {
  current: IntervalPlan | null;
  target: IntervalPlan;
  hasLiveAgreement: boolean;
  hasPaidTime: boolean;
}): PlanChangeKind {
  const { current, target, hasLiveAgreement, hasPaidTime } = params;
  const targetRank = monthlyEquivalentOf(target);
  const currentRank = monthlyEquivalentOf(current);

  if (targetRank === 0) return "cancel";
  if (!hasLiveAgreement) return "create";

  // Changing cadence never takes a one-time payment: the agreement simply
  // bills the new plan from its next billing date.
  if (current && intervalOf(current) !== intervalOf(target)) {
    return hasPaidTime ? "interval-switch" : "immediate";
  }
  if (hasPaidTime && targetRank < currentRank) return "downgrade";
  if (upgradeAmount({ current, target, now: null }) > 0) return "upgrade";
  return "immediate";
}

/**
 * The one-time charge for an upgrade within one interval.
 *
 * Monthly: the plain difference (Pro $29 -> Business $59 is $30), the rule
 * this product has always used -- no proration on a month.
 *
 * Annual: the difference PRORATED over what is left of the paid year. A
 * customer three months from renewal pays a quarter of the yearly
 * difference, not all of it. Without a usable period it falls back to the
 * full difference, which never under-collects.
 */
export function upgradeAmount(params: {
  current: IntervalPlan | null;
  target: IntervalPlan;
  periodStart?: string | null;
  periodEnd?: string | null;
  /** null: only the sign matters (used by classifyPlanChange). */
  now: Date | null;
}): number {
  const { current, target } = params;
  const difference = chargeOf(target) - chargeOf(current);
  if (difference <= 0) return 0;

  if (intervalOf(target) !== "year" || params.now === null) {
    return round2(difference);
  }

  const start = params.periodStart ? Date.parse(params.periodStart) : NaN;
  const end = params.periodEnd ? Date.parse(params.periodEnd) : NaN;
  const now = params.now.getTime();

  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return round2(difference);
  }

  const remaining = Math.min(Math.max(end - now, 0), end - start);
  const amount = round2((difference * remaining) / (end - start));

  // PayPal will not take an order under one cent; a sub-cent remainder at
  // the very end of a year is simply not collected.
  return amount >= 0.01 ? amount : 0;
}

/** "monthly" / "annual", for messages. */
export function intervalAdjective(interval: BillingInterval): string {
  return interval === "year" ? "annual" : "monthly";
}
