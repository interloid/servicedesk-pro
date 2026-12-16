-- =====================================================
-- File: 41_home_dashboard.sql
-- Description: The staff home screen's figures, aggregated in one call.
-- =====================================================
--
-- The home screen answers "what needs attention right now?". Every figure on
-- it is a count, an average or a short list, so it is worked out here and
-- returned as one jsonb value instead of reading every ticket, clock and
-- rating into the app (audit PERF-06). One round trip, whatever the size of
-- the workspace.
--
-- The rules match the rest of the app:
--   * Open means new, open, pending or on hold, as in Reports' backlog.
--   * A ticket has breached when one of its clocks was marked breached by
--     sla_tick, or a running clock is already past its deadline (the tick
--     marks it on its next 15-minute run). A breach stays a breach after the
--     reply that ends the clock, so it is still listed while the ticket is
--     open.
--   * A ticket is at risk when it has not breached and a running clock is
--     due within p_at_risk_mins. A paused clock (the ticket waits on the
--     customer) can't run out, so it is never at risk.
--   * A first response is the first public, non-blank agent reply after the
--     ticket was raised, as report_first_replies defines it, timed on the
--     business hours of the ticket's first-response clock when it has one
--     and on the wall clock otherwise -- the same clock Reports uses.
--   * CSAT is the mean score, and the share of 4s and 5s, as Reports'
--     summariseCsat works it out.
--   * Categories are tags. Top categories are the four tags on the most
--     open tickets; a ticket with several tags counts under each. "Other" is
--     the open tickets whose tags are all outside the top four, and untagged
--     tickets are counted on their own.
--   * SLA compliance is Reports' attainment: of the SLA clocks (first
--     response and resolution) that closed in the last 30 days, the share
--     completed on time rather than breached; the 30 days before it give the
--     trend.
--
-- SECURITY DEFINER because sla_seconds_between is not executable by
-- `authenticated`. The tenant and the caller come from the JWT, never from an
-- argument, and the caller must be an active staff member of that tenant, so
-- no caller can read another workspace's figures. A failed check raises
-- rather than returning zeros: an empty dashboard would read as a quiet day.
--
-- p_include_insights = false skips first response, CSAT and SLA compliance,
-- which are Reports figures and not on the Free plan; the page decides from
-- the plan.

create or replace function public.home_dashboard(
    p_include_insights boolean default true,
    p_at_risk_mins integer default 120,
    p_my_limit integer default 5
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
    v_tenant_id uuid := public.current_tenant_id();
    v_user_id uuid := auth.uid();
    v_now timestamptz := now();
    v_open public.ticket_status[] :=
        array['new', 'open', 'pending', 'on_hold']::public.ticket_status[];
    v_queue jsonb;
    v_priority jsonb;
    v_categories jsonb;
    v_sla jsonb;
    v_mine jsonb;
    v_first_response jsonb := null;
    v_csat jsonb := null;
    v_sla_compliance jsonb := null;
begin
    if v_tenant_id is null
       or v_user_id is null
       or coalesce(public.current_tenant_role(), '') not in ('tenant_admin', 'manager', 'agent')
       or not public.is_active_membership()
    then
        raise exception 'Only active staff can read the home dashboard.'
            using errcode = '42501';
    end if;

    -- Bounded, so a caller can't ask for a scan of every ticket.
    p_at_risk_mins := least(greatest(coalesce(p_at_risk_mins, 120), 1), 1440);
    p_my_limit := least(greatest(coalesce(p_my_limit, 5), 1), 20);

    ----------------------------------------------------------
    -- Open tickets by status and by priority, and how many have
    -- no assignee. One scan for both breakdowns.
    ----------------------------------------------------------
    select
        jsonb_build_object(
            'new', count(*) filter (where t.status = 'new'),
            'open', count(*) filter (where t.status = 'open'),
            'pending', count(*) filter (where t.status = 'pending'),
            'on_hold', count(*) filter (where t.status = 'on_hold'),
            'unassigned', count(*) filter (where t.assignee_user_id is null)
        ),
        jsonb_build_object(
            'urgent', count(*) filter (where t.priority = 'urgent'),
            'high', count(*) filter (where t.priority = 'high'),
            'normal', count(*) filter (where t.priority = 'normal'),
            'low', count(*) filter (where t.priority = 'low')
        )
    into v_queue, v_priority
    from public.tickets t
    where t.tenant_id = v_tenant_id
      and t.status = any (v_open);

    ----------------------------------------------------------
    -- Top categories (tags) by open tickets.
    ----------------------------------------------------------
    with open_tags as (
        select tt.ticket_id, g.id as tag_id, g.name, g.color
        from public.tickets t
        join public.ticket_tags tt
            on tt.ticket_id = t.id and tt.tenant_id = v_tenant_id
        join public.tags g
            on g.id = tt.tag_id and g.tenant_id = v_tenant_id
        where t.tenant_id = v_tenant_id
          and t.status = any (v_open)
    ),
    ranked as (
        select tag_id, name, color, count(distinct ticket_id) as tickets
        from open_tags
        group by tag_id, name, color
        order by tickets desc, name
        limit 4
    )
    select jsonb_build_object(
        'top', coalesce(
            (
                select jsonb_agg(
                    jsonb_build_object('id', r.tag_id, 'name', r.name, 'color', r.color, 'tickets', r.tickets)
                    order by r.tickets desc, r.name
                )
                from ranked r
            ),
            '[]'::jsonb
        ),
        'other', (
            select count(distinct o.ticket_id)
            from open_tags o
            where not exists (
                select 1
                from open_tags o2
                join ranked r on r.tag_id = o2.tag_id
                where o2.ticket_id = o.ticket_id
            )
        ),
        'untagged', (
            select count(*)
            from public.tickets t
            where t.tenant_id = v_tenant_id
              and t.status = any (v_open)
              and not exists (
                  select 1 from public.ticket_tags tt
                  where tt.ticket_id = t.id and tt.tenant_id = v_tenant_id
              )
        )
    )
    into v_categories;

    ----------------------------------------------------------
    -- Open tickets that breached, or are close to it.
    ----------------------------------------------------------
    with per_ticket as (
        select
            e.ticket_id,
            bool_or(
                e.status = 'breached'
                or (e.status = 'pending' and e.paused_at is null and e.due_at <= v_now)
            ) as breached,
            bool_or(
                e.status = 'pending'
                and e.paused_at is null
                and e.due_at > v_now
                and e.due_at <= v_now + make_interval(mins => p_at_risk_mins)
            ) as at_risk
        from public.sla_events e
        join public.tickets t on t.id = e.ticket_id
        where e.tenant_id = v_tenant_id
          and e.status in ('pending', 'breached')
          and t.tenant_id = v_tenant_id
          and t.status = any (v_open)
        group by e.ticket_id
    )
    select jsonb_build_object(
        'breached', count(*) filter (where breached),
        'at_risk', count(*) filter (where at_risk and not breached),
        'at_risk_window_mins', p_at_risk_mins
    )
    into v_sla
    from per_ticket;

    ----------------------------------------------------------
    -- The caller's open tickets, nearest deadline first. A
    -- breached clock's deadline is in the past, so those lead;
    -- tickets with no running clock (no SLA, or paused) follow.
    ----------------------------------------------------------
    with mine as (
        select
            t.id,
            t.number,
            t.subject,
            t.status,
            t.priority,
            t.updated_at,
            clock.next_due_at,
            coalesce(clock.breached, false) as breached,
            coalesce(clock.paused, false) as paused
        from public.tickets t
        left join lateral (
            select
                min(e.due_at) filter (
                    where e.status = 'breached'
                       or (e.status = 'pending' and e.paused_at is null)
                ) as next_due_at,
                bool_or(
                    e.status = 'breached'
                    or (e.status = 'pending' and e.paused_at is null and e.due_at <= v_now)
                ) as breached,
                bool_or(e.status = 'pending' and e.paused_at is not null) as paused
            from public.sla_events e
            where e.ticket_id = t.id
              and e.tenant_id = v_tenant_id
              and e.status in ('pending', 'breached')
        ) clock on true
        where t.tenant_id = v_tenant_id
          and t.assignee_user_id = v_user_id
          and t.status = any (v_open)
    )
    select jsonb_build_object(
        'total', (select count(*) from mine),
        'items', coalesce(
            (
                select jsonb_agg(to_jsonb(m) order by m.breached desc, m.next_due_at asc nulls last, m.updated_at desc, m.id)
                from (
                    select id, number, subject, status, priority, next_due_at, breached, paused, updated_at
                    from mine
                    order by breached desc, next_due_at asc nulls last, updated_at desc, id
                    limit p_my_limit
                ) m
            ),
            '[]'::jsonb
        )
    )
    into v_mine;

    if p_include_insights then
        ----------------------------------------------------------
        -- Average first response over the last 7 days.
        ----------------------------------------------------------
        with raised as (
            select t.id, t.created_at, e.business_hours_id
            from public.tickets t
            left join public.sla_events e
                on e.ticket_id = t.id
               and e.type = 'first_response'
            where t.tenant_id = v_tenant_id
              and t.created_at >= v_now - interval '7 days'
        ),
        answered as (
            select
                r.id,
                public.sla_seconds_between(r.created_at, reply.created_at, r.business_hours_id) / 60.0
                    as minutes
            from raised r
            join lateral (
                select m.created_at
                from public.ticket_messages m
                where m.ticket_id = r.id
                  and m.tenant_id = v_tenant_id
                  and m.author_type = 'agent'
                  and m.visibility = 'public'
                  and m.body !~ '^[[:space:]]*$'
                  and m.created_at > r.created_at
                order by m.created_at, m.id
                limit 1
            ) reply on true
        )
        select jsonb_build_object(
            'avg_minutes', round(avg(minutes)::numeric, 1),
            'tickets', count(*)
        )
        into v_first_response
        from answered;

        ----------------------------------------------------------
        -- Customer satisfaction over the last 30 days.
        ----------------------------------------------------------
        select jsonb_build_object(
            'average', round(avg(c.score)::numeric, 1),
            'positive_rate',
                case when count(*) = 0 then null
                     else round(100.0 * count(*) filter (where c.score >= 4) / count(*), 1)
                end,
            'responses', count(*)
        )
        into v_csat
        from public.csat_ratings c
        where c.tenant_id = v_tenant_id
          and c.created_at >= v_now - interval '30 days';

        ----------------------------------------------------------
        -- SLA compliance: clocks closed in the last 30 days, and
        -- in the 30 before that for the trend.
        ----------------------------------------------------------
        with closed as (
            select e.status, coalesce(e.completed_at, e.breached_at) as closed_at
            from public.sla_events e
            where e.tenant_id = v_tenant_id
              and e.status in ('completed', 'breached')
              and coalesce(e.completed_at, e.breached_at) >= v_now - interval '60 days'
        )
        select jsonb_build_object(
            'met', count(*) filter (where closed_at >= v_now - interval '30 days' and status = 'completed'),
            'total', count(*) filter (where closed_at >= v_now - interval '30 days'),
            'prev_met', count(*) filter (where closed_at < v_now - interval '30 days' and status = 'completed'),
            'prev_total', count(*) filter (where closed_at < v_now - interval '30 days')
        )
        into v_sla_compliance
        from closed;
    end if;

    return jsonb_build_object(
        'generated_at', v_now,
        'queue', v_queue,
        'by_priority', v_priority,
        'categories', v_categories,
        'sla', v_sla,
        'my_tickets', v_mine,
        'first_response', v_first_response,
        'csat', v_csat,
        'sla_compliance', v_sla_compliance
    );
end;
$$;

revoke execute on function public.home_dashboard(boolean, integer, integer) from public, anon;
grant execute on function public.home_dashboard(boolean, integer, integer) to authenticated;
