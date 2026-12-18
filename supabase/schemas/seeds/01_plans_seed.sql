-- =====================================================
-- Subscription plans
-- =====================================================
--
-- `code` is the PayPal BILLING PLAN id for a paid plan (Free has no PayPal
-- plan, so it carries a synthetic id).
--
-- EVERY PAID PLAN MUST SIT UNDER ONE PAYPAL PRODUCT.
-- A paid -> paid plan change revises the tenant's existing agreement, and
-- PayPal only revises between plans of the SAME product -- a cross-product
-- revise fails with PLAN_PRODUCT_NOT_COMPATIBLE and the upgrade cannot
-- complete. plans.paypal_product_id records that product.
--
-- Pro and Business start with PAYPAL-PENDING-* placeholder codes. No real
-- PayPal id is committed here:
--   * development: the bootstrap workflow creates the sandbox product and
--     plans once and writes their ids into `code` and `paypal_product_id`
--     (scripts/ci/bootstrap/paypal-sandbox.mjs);
--   * production: replace the placeholders with the live plan ids
--     (docs/deployment.md, section 3.D).
--
-- Keyed on `name`, not `code`, and DO NOTHING: re-running the seed never
-- overwrites an existing plan's price, limits or PayPal ids, and never inserts
-- a second row for a plan whose code has since been replaced. Change an
-- existing plan with a migration.

INSERT INTO plans (
    code,
    name,
    description,
    tier,
    billing_interval,
    price_amount,
    seat_limit,
    ticket_limit,
    storage_limit_mb,
    features_json,
    is_active,
    sort_order
)
VALUES
(
    'F-15e70eec-7094-403f-b70e-8126fd7c062a',
    'Free',
    'For small teams getting started with help desk essentials.',
    'free',
    'month',
    0.00,
    2,
    50,
    1024,
    '{
        "core_ticketing": true,
        "customer_portal": true,
        "email_notifications": true,
        "sla_policies": 1
    }'::jsonb,
    true,
    1
),
(
    'PAYPAL-PENDING-PRO',
    'Pro',
    'For growing teams that need SLA policies, shared views, and reporting.',
    'pro',
    'month',
    29.00,
    15,
    999999,
    10240,
    '{
        "core_ticketing": true,
        "customer_portal": true,
        "email_notifications": true,
        "sla_policies": -1,
        "business_hours": true,
        "saved_shared_views": true,
        "branding": true,
        "priority_support": true,
        "ai_assist": true,
        "ai_assist_daily_limit": 100
    }'::jsonb,
    true,
    2
),
(
    'PAYPAL-PENDING-BUSINESS',
    'Business',
    'Advanced governance, AI automation, and scale for larger teams.',
    'business',
    'month',
    59.00,
    100,
    999999,
    51200,
    '{
        "core_ticketing": true,
        "customer_portal": true,
        "email_notifications": true,
        "sla_policies": -1,
        "business_hours": true,
        "saved_shared_views": true,
        "branding": true,
        "priority_support": true,
        "audit_logs": true,
        "advanced_roles": true,
        "ai_automation": true,
        "ai_assist": true,
        "ai_assist_daily_limit": 500
    }'::jsonb,
    true,
    3
)
on conflict (name) do nothing;

-- =====================================================
-- Annual prices
-- =====================================================
--
-- One row per tier billed yearly, sharing the monthly row's features and
-- limits (copied below, so the two never drift at seed time). They start
-- INACTIVE. The price is fixed at 20% off twelve monthly payments; the
-- bootstrap (or the platform admin, for live PayPal) creates the yearly
-- PayPal plan at that price under the same product and writes its id into
-- `code`, and only then can the row be activated.

INSERT INTO plans (
    code,
    name,
    description,
    tier,
    billing_interval,
    price_amount,
    seat_limit,
    ticket_limit,
    storage_limit_mb,
    features_json,
    is_active,
    sort_order
)
select
    'PAYPAL-PENDING-' || upper(m.tier) || '-ANNUAL',
    m.name || ' Annual',
    m.description,
    m.tier,
    'year',
    -- 20% off twelve monthly payments, rounded up to a price ending in 9
    -- (annualPriceFor): Pro $29 -> $279, Business $59 -> $569.
    ceil((round(m.price_amount * 12 * 0.8, 2) + 1) / 10) * 10 - 1,
    m.seat_limit,
    m.ticket_limit,
    m.storage_limit_mb,
    m.features_json,
    false,
    m.sort_order
from plans m
where m.billing_interval = 'month'
  and m.tier in ('pro', 'business')
on conflict (name) do nothing;
