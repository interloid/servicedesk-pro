-- =====================================================
-- Annual billing
--
-- * plans.price_amount: what PayPal charges each billing_interval.
-- * plans.billing_interval: 'month' or 'year'. A PayPal plan has one
--   frequency, so an annual price is its own row under the same PayPal
--   product (a paid -> paid change revises the agreement, and PayPal only
--   revises within one product).
-- * plans.tier: groups the monthly and annual rows of one offering.
-- * plans.price_month: now GENERATED as the monthly equivalent, so every
--   existing reader (ordering, `price_month = 0` for Free, MRR) keeps its
--   meaning. Money is charged from price_amount.
-- * Annual rows for Pro and Business are added INACTIVE: the platform admin
--   sets the price and the bootstrap creates the PayPal plan first.
-- =====================================================

alter table public.plans
    add column if not exists price_amount numeric(10,2),
    add column if not exists billing_interval text not null default 'month',
    add column if not exists tier text;

update public.plans
set price_amount = price_month
where price_amount is null;

update public.plans
set tier = lower(regexp_replace(name, '\s+annual$', '', 'i'))
where tier is null;

alter table public.plans
    alter column price_amount set not null,
    alter column price_amount set default 0,
    alter column tier set not null;

alter table public.plans drop constraint if exists chk_plan_price;
alter table public.plans drop column price_month;

alter table public.plans
    add column price_month numeric(10,2) generated always as (
        round(price_amount / case billing_interval when 'year' then 12 else 1 end, 2)
    ) stored;

alter table public.plans
    add constraint chk_plan_price check (price_amount >= 0),
    add constraint plans_billing_interval_check
        check (billing_interval in ('month', 'year')),
    add constraint chk_annual_is_paid
        check (billing_interval = 'month' or price_amount > 0),
    add constraint plans_tier_interval_key unique (tier, billing_interval);

comment on column public.plans.price_amount is
'Amount PayPal charges every billing_interval.';
comment on column public.plans.price_month is
'Monthly equivalent (generated). For ranking and MRR only; charge price_amount.';
comment on column public.plans.tier is
'Groups the monthly and annual rows of one offering; they share features and limits.';

-- Annual rows, inactive until priced and backed by a PayPal plan.
insert into public.plans (
    code, name, description, tier, billing_interval, price_amount,
    seat_limit, ticket_limit, storage_limit_mb, features_json, is_active,
    sort_order, paypal_product_id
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
    m.sort_order,
    m.paypal_product_id
from public.plans m
where m.billing_interval = 'month'
  and m.price_amount > 0
on conflict do nothing;

-- Audit: a switch between the monthly and annual row of one tier reads as a
-- billing switch, not a plan change.
create or replace function public.audit_subscriptions()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    v_old_plan public.plans;
    v_new_plan public.plans;
    v_next_plan public.plans;
    v_related jsonb;
begin
    v_related := jsonb_strip_nulls(jsonb_build_object(
        'paypal_subscription_id', new.paypal_subscription_id
    ));

    -- A webhook or cron applying a change has no user: attribute it to the
    -- Tenant Admin or Billing Admin who last changed billing.
    perform set_config(
        'app.audit_fallback_actor',
        coalesce(new.billing_actor_id::text, ''),
        true
    );

    if tg_op = 'INSERT' then
        select * into v_new_plan from public.plans where id = new.plan_id;
        perform public.audit_record(
            new.tenant_id,
            'create',
            'subscription',
            new.id,
            jsonb_build_object(
                'summary', format('Started the %s plan', coalesce(v_new_plan.name, 'new')),
                'related', v_related
            )
        );
        perform set_config('app.audit_fallback_actor', '', true);
        return null;
    end if;

    if new.plan_id is distinct from old.plan_id then
        select * into v_old_plan from public.plans where id = old.plan_id;
        select * into v_new_plan from public.plans where id = new.plan_id;

        perform public.audit_record(
            new.tenant_id,
            'update',
            'subscription',
            new.id,
            jsonb_build_object(
                'summary',
                case
                    -- Same tier, other cadence: a billing switch, not a plan change.
                    when v_old_plan.tier = v_new_plan.tier
                         and v_old_plan.billing_interval is distinct from v_new_plan.billing_interval
                        then format(
                            'Switched to %s billing (%s)',
                            case v_new_plan.billing_interval when 'year' then 'annual' else 'monthly' end,
                            coalesce(v_new_plan.name, 'unknown')
                        )
                    else format(
                        'Changed plan from %s to %s',
                        coalesce(v_old_plan.name, 'unknown'),
                        coalesce(v_new_plan.name, 'unknown')
                    )
                end,
                'changes', jsonb_build_object(
                    'plan', jsonb_build_object('from', v_old_plan.name, 'to', v_new_plan.name),
                    'billing_interval', jsonb_build_object('from', v_old_plan.billing_interval, 'to', v_new_plan.billing_interval),
                    'seat_limit', jsonb_build_object('from', v_old_plan.seat_limit, 'to', v_new_plan.seat_limit),
                    'price_amount', jsonb_build_object('from', v_old_plan.price_amount, 'to', v_new_plan.price_amount)
                ),
                'related', v_related
            )
        );
    end if;

    if new.cancel_at_period_end is distinct from old.cancel_at_period_end then
        perform public.audit_record(
            new.tenant_id,
            'update',
            'subscription',
            new.id,
            jsonb_build_object(
                'summary',
                case when new.cancel_at_period_end
                    then 'Cancelled the subscription at the end of the billing period'
                    else 'Resumed the subscription'
                end,
                'related', v_related
            )
        );
    end if;

    if new.next_plan_id is distinct from old.next_plan_id
       and new.next_plan_id is not null
       and not new.cancel_at_period_end then
        select * into v_next_plan from public.plans where id = new.next_plan_id;
        select * into v_old_plan from public.plans where id = new.plan_id;
        perform public.audit_record(
            new.tenant_id,
            'update',
            'subscription',
            new.id,
            jsonb_build_object(
                'summary',
                case
                    when v_old_plan.tier = v_next_plan.tier
                         and v_old_plan.billing_interval is distinct from v_next_plan.billing_interval
                        then format(
                            'Scheduled a switch to %s billing (%s)',
                            case v_next_plan.billing_interval when 'year' then 'annual' else 'monthly' end,
                            coalesce(v_next_plan.name, 'new')
                        )
                    else format(
                        'Scheduled a change to the %s plan',
                        coalesce(v_next_plan.name, 'new')
                    )
                end,
                'effective_at', new.next_plan_effective_at,
                'related', v_related
            )
        );
    end if;

    if new.seats is distinct from old.seats then
        perform public.audit_record(
            new.tenant_id,
            'update',
            'subscription',
            new.id,
            jsonb_build_object(
                'summary', format('Changed seats from %s to %s', old.seats, new.seats),
                'changes', jsonb_build_object(
                    'seats', jsonb_build_object('from', old.seats, 'to', new.seats)
                ),
                'related', v_related
            )
        );
    end if;

    -- Subscription status: the payment outcome a workspace sees.
    if new.status is distinct from old.status then
        perform public.audit_record(
            new.tenant_id,
            'update',
            'subscription',
            new.id,
            jsonb_strip_nulls(jsonb_build_object(
                'summary',
                case
                    when old.status = 'past_due' and new.status = 'active'
                        then 'Payment recovered: the subscription is active again'
                    when new.status = 'past_due'
                        then 'Payment failed: the subscription is past due'
                    when old.status = 'trialing' and new.status = 'active'
                        then 'Trial ended: the subscription is now paid'
                    when new.status = 'cancelled'
                        then 'Subscription cancelled'
                    when new.status = 'expired'
                        then 'Subscription expired'
                    else format(
                        'Subscription status changed from %s to %s',
                        public.audit_billing_status_label(old.status::text),
                        public.audit_billing_status_label(new.status::text)
                    )
                end,
                'changes', jsonb_build_object('status', jsonb_build_object(
                    'from', public.audit_billing_status_label(old.status::text),
                    'to', public.audit_billing_status_label(new.status::text)
                )),
                'grace_period_ends_at', new.grace_period_ends_at,
                'related', v_related
            ))
        );
    -- PayPal's collection state on its own (the status row above covers it
    -- when both move together).
    elsif new.payment_status is distinct from old.payment_status
          and new.payment_status is not null then
        perform public.audit_record(
            new.tenant_id,
            'update',
            'subscription',
            new.id,
            jsonb_build_object(
                'summary',
                case new.payment_status
                    when 'paid' then 'Payment received'
                    when 'failed' then 'Payment failed'
                    else format(
                        'Payment status changed to %s',
                        public.audit_billing_status_label(new.payment_status)
                    )
                end,
                'changes', jsonb_build_object('payment_status', jsonb_build_object(
                    'from', public.audit_billing_status_label(old.payment_status),
                    'to', public.audit_billing_status_label(new.payment_status)
                )),
                'related', v_related
            )
        );
    end if;

    perform set_config('app.audit_fallback_actor', '', true);
    return null;
end;
$$;
