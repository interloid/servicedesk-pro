import { ComponentType } from "react";

export interface DbPlan {
  id: string;
  code: string;
  name: string;
  description: string | null;
  tier: string;
  billing_interval: string;
  /** Charged every billing_interval. */
  price_amount: string;
  /** Generated monthly equivalent. */
  price_month: string;
  seat_limit: number;
  ticket_limit: number;
  storage_limit_mb: number;
  features_json: Record<string, unknown> | string;
  is_active: boolean;
  sort_order: number;
}

export interface FormattedFeature {
  label: string;
  value: string | boolean;
}

export interface FormattedPlan {
  id: string;
  code: string;
  name: string;
  /** Groups a tier's monthly and annual plans ("pro"). */
  tier: string;
  interval: "month" | "year";
  /** What is charged each interval, formatted: "$290". */
  price: string;
  /**
   * The MONTHLY EQUIVALENT: plans are ranked by it (upgrade vs downgrade)
   * across intervals, and Free is 0.
   */
  priceValue: number;
  /** Charged each interval (a year's price for an annual plan). */
  chargeValue: number;
  priceSuffix: string;
  description: string;
  seatLimit: number;
  seatLimitText: string;
  ticketLimitText: string;
  storageLimitText: string;
  features: FormattedFeature[];
}

export type IconType = ComponentType<{ className?: string }>;
export type PillTone = "emerald" | "sky" | "amber" | "red" | "slate";
