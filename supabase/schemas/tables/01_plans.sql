-- =====================================================
-- File: 01_plans.sql
-- Description: Subscription Plans
-- =====================================================

create table if not exists public.plans
(
    id uuid primary key default gen_random_uuid(),

    code text not null unique,

    -- The seed's conflict key: `code` changes when the bootstrap writes the
    -- PayPal plan id into it (migration 20261114120000).
    name text not null
        constraint plans_name_key unique,

    description text,

    -- What PayPal charges every billing_interval.
    price_amount numeric(10,2) not null default 0,

    -- 'month' or 'year'. A PayPal billing plan has one frequency, so an annual
    -- price is its own row (and its own PayPal plan under the same product).
    billing_interval text not null default 'month',

    -- Groups the monthly and annual rows of one offering ('free', 'pro',
    -- 'business'). Both rows share features_json and the limits.
    tier text not null,

    -- The monthly equivalent, for ranking plans across intervals and for MRR.
    -- Never charge this: charge price_amount.
    price_month numeric(10,2) generated always as (
        round(price_amount / case billing_interval when 'year' then 12 else 1 end, 2)
    ) stored,

    seat_limit integer not null,

    ticket_limit integer,

    storage_limit_mb integer default 1024,

    features_json jsonb not null default '{}'::jsonb,

    is_active boolean not null default true,

    sort_order integer not null default 0,

    paypal_product_id text,

    created_at timestamptz not null default now(),

    updated_at timestamptz not null default now(),

    constraint chk_plan_price
        check (price_amount >= 0),

    constraint plans_billing_interval_check
        check (billing_interval in ('month', 'year')),

    -- Free is monthly only: `price_month = 0` identifies the Free plan.
    constraint chk_annual_is_paid
        check (billing_interval = 'month' or price_amount > 0),

    constraint plans_tier_interval_key
        unique (tier, billing_interval),

    constraint chk_seat_limit
        check (seat_limit >= 1),

    constraint chk_storage_limit
        check (storage_limit_mb >= 0)
);

comment on table plans is
'Master subscription plans';

comment on column plans.code is
'FREE, PRO, BUSINESS';

comment on column plans.features_json is
'Feature flags for UI';

comment on column plans.paypal_product_id is
'PayPal catalog product of this plan''s billing plan (code). Null for Free. Every paid plan must share one product.';
