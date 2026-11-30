-- Writes the sandbox PayPal ids from paypal-sandbox.mjs into public.plans.
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction \
--     -v product_id=... -v pro=... -v business=... \
--     -v pro_annual=... -v business_annual=... -f paypal-plans.sql
--
-- pro_annual / business_annual may be empty (no annual rows yet): those rows
-- are then left alone. An annual row is switched ON once, at the moment its
-- PAYPAL-PENDING placeholder is replaced by a real plan (and only while its
-- monthly plan is on sale). A later deploy never touches is_active, so an
-- annual price hidden on purpose stays hidden.
--
-- A plan's code is only replaced while no PayPal agreement depends on it:
-- an agreement on the old plan can't be revised onto a plan of another
-- product, so swapping the code under a live subscriber would break their
-- upgrades and downgrades. That case stops the run for a person to decide.

-- psql variables don't reach inside DO blocks; transaction-local settings do.
select set_config('bootstrap.product_id', :'product_id', true) as product,
       set_config('bootstrap.pro', :'pro', true) as pro,
       set_config('bootstrap.business', :'business', true) as business,
       set_config('bootstrap.pro_annual', :'pro_annual', true) as pro_annual,
       set_config('bootstrap.business_annual', :'business_annual', true) as business_annual \gset bootstrap_

-- One writer at a time; app reads continue.
lock table public.plans in share row exclusive mode;

do $$
declare
    v_product text := current_setting('bootstrap.product_id');
    v_plan record;
    v_new_code text;
    v_live integer;
begin
    if v_product !~ '^[A-Za-z0-9_-]{6,50}$' then
        raise exception 'Invalid PayPal product id %', v_product;
    end if;

    for v_plan in
        select id, name, code
        from public.plans
        where name in ('Pro', 'Business', 'Pro Annual', 'Business Annual')
        for update
    loop
        v_new_code := case v_plan.name
            when 'Pro' then current_setting('bootstrap.pro')
            when 'Business' then current_setting('bootstrap.business')
            when 'Pro Annual' then current_setting('bootstrap.pro_annual')
            else current_setting('bootstrap.business_annual')
        end;

        -- No yearly plan was provisioned for this annual row.
        if v_plan.name like '% Annual' and coalesce(v_new_code, '') = '' then
            continue;
        end if;

        if v_new_code !~ '^P-[A-Z0-9]{10,}$' then
            raise exception 'Invalid PayPal plan id % for %', v_new_code, v_plan.name;
        end if;

        if v_plan.code <> v_new_code then
            select count(*)
            into v_live
            from public.subscriptions s
            where (s.plan_id = v_plan.id
                   or s.next_plan_id = v_plan.id
                   or s.pending_plan_id = v_plan.id)
              and (s.paypal_subscription_id is not null
                   or s.pending_paypal_subscription_id is not null)
              and s.status not in ('cancelled', 'expired');

            if v_live > 0 then
                raise exception
                    '% has % PayPal subscription(s) on plan %; not replacing it with %. Resolve them first.',
                    v_plan.name, v_live, v_plan.code, v_new_code;
            end if;

            raise notice 'plans.%: code % -> %', v_plan.name, v_plan.code, v_new_code;
        end if;

        update public.plans p
        set code = v_new_code,
            paypal_product_id = v_product,
            is_active = case
                when v_plan.name like '% Annual'
                     and v_plan.code like 'PAYPAL-PENDING-%'
                     and exists (
                         select 1 from public.plans m
                         where m.tier = p.tier
                           and m.billing_interval = 'month'
                           and m.is_active
                     )
                then true
                else p.is_active
            end,
            updated_at = now()
        where p.id = v_plan.id
          and (p.code is distinct from v_new_code
               or p.paypal_product_id is distinct from v_product);
    end loop;

    if (select count(*) from public.plans where name in ('Pro', 'Business')) <> 2 then
        raise exception 'public.plans must have exactly one Pro and one Business row';
    end if;
end;
$$;
