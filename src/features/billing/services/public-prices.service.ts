import "server-only";

import { unstable_cache } from "next/cache";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/** What each tier costs, for the public pricing section. */
export type PublicTierPrices = Record<
  string,
  {
    /** Charged every month. */
    monthly: number;
    /** Charged once a year, or null when the tier has no annual price on offer. */
    annual: number | null;
  }
>;

export const PLAN_PRICES_TAG = "plan-prices";

async function readPublicPrices(): Promise<PublicTierPrices> {
  const { data, error } = await createSupabaseAdminClient()
    .from("plans")
    .select("tier, billing_interval, price_amount")
    .eq("is_active", true);

  if (error) {
    throw new Error(`[pricing] plans read failed: ${error.message}`);
  }

  const prices: PublicTierPrices = {};

  for (const row of data ?? []) {
    const entry = (prices[row.tier] ??= { monthly: 0, annual: null });
    if (row.billing_interval === "year") {
      entry.annual = Number(row.price_amount);
    } else {
      entry.monthly = Number(row.price_amount);
    }
  }

  return prices;
}

const readCachedPrices = unstable_cache(readPublicPrices, [PLAN_PRICES_TAG], {
  tags: [PLAN_PRICES_TAG],
  revalidate: 300,
});

/**
 * The live prices, cached for the landing page. Null when they can't be read:
 * the section then falls back to its built-in monthly prices and hides the
 * annual option rather than inventing a discount.
 */
export async function getPublicTierPrices(): Promise<PublicTierPrices | null> {
  try {
    return await readCachedPrices();
  } catch (error) {
    console.error("[pricing] cached plan prices read failed:", error);
    return null;
  }
}
