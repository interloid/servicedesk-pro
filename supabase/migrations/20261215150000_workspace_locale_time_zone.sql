-- Workspace locale and time zone (2026-12-15). Mirrors
-- supabase/schemas/tables/03_tenants.sql, functions/provision_tenant.sql and
-- functions/09_get_tenant_by_slug.sql.
--
-- Every date in the staff app, the customer portal and billing email follows
-- the workspace's locale and time zone (src/lib/datetime.ts), so an agent and
-- their customer read the same date the same way.

alter table public.tenants
    add column if not exists locale text not null default 'en-US',
    add column if not exists time_zone text not null default 'UTC';

alter table public.tenants
    drop constraint if exists chk_tenants_locale,
    add constraint chk_tenants_locale
        check (locale in ('en-US', 'en-GB', 'en-IN', 'en-AU', 'en-CA', 'en-IE', 'en-NZ', 'en-SG', 'en-ZA'));

alter table public.tenants
    drop constraint if exists chk_tenants_time_zone,
    add constraint chk_tenants_time_zone
        check (time_zone ~ '^[A-Za-z_]+(/[A-Za-z0-9_+-]+)*$');

comment on column public.tenants.locale is
'How dates and times read across the workspace (src/lib/datetime.ts). English locales only: the UI is English.';
comment on column public.tenants.time_zone is
'IANA zone the workspace shows dates in. Set from the first business hours at sign-up.';

-- Existing workspaces: the zone of their oldest business hours, which is the
-- one set up at sign-up. Workspaces without any keep UTC.
update public.tenants t
set time_zone = first_hours.code
from (
    select distinct on (bh.tenant_id) bh.tenant_id, tz.code
    from public.business_hours bh
    join public.timezones tz on tz.id = bh.timezone_id
    order by bh.tenant_id, bh.created_at, bh.id
) first_hours
where first_hours.tenant_id = t.id
  and t.time_zone = 'UTC'
  and first_hours.code ~ '^[A-Za-z_]+(/[A-Za-z0-9_+-]+)*$';

CREATE OR REPLACE FUNCTION public.provision_tenant(
    p_user_id uuid,
    p_email text,
    p_full_name text,
    p_organization_name text,
    p_portal_slug text,
    p_plan_id uuid,
    p_timezone_id uuid,
    p_working_days jsonb,
    p_day_start time,
    p_day_end time,
    p_sla jsonb
)
RETURNS TABLE (
    tenant_id uuid,
    tenant_name text,
    tenant_slug text,
    business_hours_id uuid,
    plan_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_tenant_id uuid;
    v_business_hours_id uuid;
    v_sla_policy_id uuid;
BEGIN

    IF EXISTS (
        SELECT 1
        FROM public.tenants
        WHERE slug = p_portal_slug
    ) THEN
        RAISE EXCEPTION 'Portal address is already taken.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.users
        WHERE email = p_email
    ) THEN
        RAISE EXCEPTION 'Email address is already registered.';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.timezones
        WHERE id = p_timezone_id
    ) THEN
        RAISE EXCEPTION 'Invalid timezone selected.';
    END IF;


    IF NOT EXISTS (
        SELECT 1
        FROM public.plans
        WHERE id = p_plan_id
    ) THEN
        RAISE EXCEPTION 'Invalid subscription plan.';
    END IF;

    INSERT INTO public.tenants (
        name,
        slug,
        status,
        plan_id,
        time_zone
    )
    VALUES (
        p_organization_name,
        p_portal_slug,
        'active',
        p_plan_id,
        -- The workspace shows dates in the zone its business hours count in.
        (SELECT code FROM public.timezones WHERE id = p_timezone_id)
    )
    RETURNING id
    INTO v_tenant_id;

    INSERT INTO public.subscriptions (
        tenant_id,
        plan_id,
        paypal_subscription_id,
        status,
        current_period_start,
        current_period_end,
        seats
    )
    VALUES (
        v_tenant_id,
        p_plan_id,
        -- A trial has no PayPal agreement; NULL is how "no agreement" is
        -- recorded everywhere since 20260920120000.
        NULL,
        'trialing',
        now(),
        now() + interval '15 days',
        (SELECT seat_limit FROM public.plans WHERE id = p_plan_id)
    );

    INSERT INTO public.users (
        id,
        email,
        full_name,
        avatar_url
    )
    VALUES (
        p_user_id,
        p_email,
        p_full_name,
        NULL
    );


    -- The person signing up owns the workspace. is_primary is guarded by
    -- protect_primary_membership(); this transaction-local setting is what
    -- lets the founding row carry it.
    PERFORM set_config('app.ownership_change', 'on', true);

    INSERT INTO public.memberships (
        tenant_id,
        user_id,
        role,
        status,
        is_primary
    )
    VALUES (
        v_tenant_id,
        p_user_id,
        'tenant_admin',
        'active',
        true
    );

    PERFORM set_config('app.ownership_change', 'off', true);

    INSERT INTO public.business_hours (
        tenant_id,
        name,
        timezone_id,
        schedule_json
    )
    VALUES (
        v_tenant_id,
        'Default Business Hours',
        p_timezone_id,
        jsonb_build_object(
            'working_days', p_working_days,
            'day_start', p_day_start,
            'day_end', p_day_end
        )
    )
    RETURNING id
    INTO v_business_hours_id;

    INSERT INTO public.sla_policies (
        tenant_id,
        business_hours_id,
        name,
        is_default,
        status,
        applies_to,
        notify_before_breach,
        escalate_on_breach
    )
    VALUES (
        v_tenant_id,
        v_business_hours_id,
        'Default SLA',
        true,
        'active',
        'All customers',
        true,
        false
    )
    RETURNING id
    INTO v_sla_policy_id;

    INSERT INTO public.sla_policy_targets (
        tenant_id,
        policy_id,
        priority_scope,
        first_response_mins,
        resolution_mins,
        first_response_business,
        resolution_business
    )
    SELECT
        v_tenant_id,
        v_sla_policy_id,
        lower(rule->>'priority')::public.ticket_priority,
        (rule->>'first_response_mins')::integer,
        (rule->>'resolution_mins')::integer,
        false,
        false
    FROM jsonb_array_elements(p_sla) AS rule;

    RETURN QUERY
    SELECT
        v_tenant_id,
        p_organization_name,
        p_portal_slug,
        v_business_hours_id,
        p_plan_id;

END;
$$;

-- Service role only. SECURITY DEFINER and it takes the plan and owner as
-- arguments, so any other caller could create a paid workspace for free.
-- SEC-031, migration 20261112120000.
REVOKE ALL ON FUNCTION public.provision_tenant(
    uuid, text, text, text, text, uuid, uuid, jsonb, time, time, jsonb
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.provision_tenant(
    uuid, text, text, text, text, uuid, uuid, jsonb, time, time, jsonb
) TO service_role;

create or replace function public.get_tenant_by_slug(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
    select
        jsonb_build_object(
            'id',          t.id,
            'name',        t.name,
            'slug',        t.slug,
            'primary_color', t.branding_json ->> 'primary_color',
            'secondary_color', t.branding_json ->> 'secondary_color',
            'text_color',      t.branding_json ->> 'text_color',
            'background_color', t.branding_json ->> 'background_color',
            'logo_url',      t.branding_json ->> 'logo_url',
            -- How the portal writes dates, the same as the staff app.
            'locale',        t.locale,
            'time_zone',     t.time_zone,
            -- Read only when it is a real JSON boolean, so a hand-edited value
            -- can't make the cast fail and take the whole lookup down with it.
            -- Missing means shown, the branding editor's default.
            'show_logo_on_portal',
                case
                    when jsonb_typeof(t.branding_json -> 'show_logo_on_portal') = 'boolean'
                        then (t.branding_json -> 'show_logo_on_portal')::boolean
                    else true
                end
        )
    from public.tenants t
    where t.slug = lower(p_slug)
      and p_slug ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$'
    limit 1;
$$;

comment on function public.get_tenant_by_slug(text) is
'Resolve a portal subdomain slug to its public branding fields. Granted to anon so the login/portal can render before sign-in. Never exposes non-public tenant data.';

grant execute
on function public.get_tenant_by_slug(text)
to anon, authenticated;

revoke execute
on function public.get_tenant_by_slug(text)
from public;
