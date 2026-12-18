-- Demo reset by pg_cron, replacing the GitHub Actions schedule (2026-12-17).
-- Mirrors supabase/schemas/functions/46_demo_reset.sql; see it for the design.

--
-- A demo site (DEMO_MODE=true) lets every visitor change the seeded
-- workspaces, so they are put back on a schedule. demo_enable() copies the
-- seeded workspaces as scripts/seed-tenants.mjs --apply left them into the
-- demo schema, one copy per workspace, then schedules demo.reset() every N
-- hours from 00:00 UTC ('0 */N * * *'), the schedule the banner's countdown
-- shows (src/lib/demo-reset.ts). Nothing schedules it on its own: a project
-- that never calls demo_enable(), production included, never resets.
--
-- Only changed workspaces are reset. Each workspace has a fingerprint, a hash
-- of its rows taken when it was copied or last reset. A scheduled run resets
-- the workspaces whose fingerprint no longer matches and leaves the rest
-- alone, so nobody browsing an untouched workspace is signed out. The run at
-- 00:00 UTC resets every workspace, which keeps ticket ages and SLA timers in
-- the untouched ones from going stale.
--
-- The fingerprint ignores what changes without a visitor doing anything:
-- updated_at, sign-in times, billing reminder stamps, and the tables written
-- by jobs or as a side effect (audit log, notifications, SLA events, queues,
-- AI usage, saved-view preferences). A visitor's change to anything else
-- marks the workspace changed: tickets, messages, customers, team, settings,
-- articles, and the names, emails and passwords of its seeded accounts.
--
-- Resetting a workspace, in one transaction:
--   1. deletes its rows with triggers off, then its seeded accounts with
--      triggers on, so their sessions go too and they are signed out;
--   2. inserts its copy back with triggers off (session_replication_role =
--      replica), so nothing fires twice: no audit rows, no default saved views
--      or categories, no notification mail;
--   3. moves every date forward by the time since the copy was taken, so a
--      ticket that was "2 hours old" at seeding is still 2 hours old.
-- Workspaces and accounts visitors made themselves are left alone.
--
-- The demo schema is not exposed by the API. The public wrappers can only be
-- called with the service role (npm run demo:enable / demo:disable /
-- demo:reset / demo:status, scripts/demo-cron.mjs).

create extension if not exists pg_cron;

create schema if not exists demo;
revoke all on schema demo from public, anon, authenticated;

-- When the copy was taken. One row while the reset is enabled.
create table if not exists demo.snapshot_meta (
    singleton boolean primary key default true check (singleton),
    captured_at timestamptz not null
);

-- One row per seeded workspace: its slug, its seeded accounts, and the
-- fingerprint of its rows as they were after it was copied or last reset.
create table if not exists demo.snapshot_tenants (
    tenant_id uuid primary key,
    slug text not null unique,
    user_ids uuid[] not null,
    fingerprint text not null,
    reset_at timestamptz not null
);

-- Each workspace's rows, one JSON array per table.
create table if not exists demo.snapshot_rows (
    tenant_id uuid not null references demo.snapshot_tenants (tenant_id) on delete cascade,
    table_name text not null,
    rows jsonb not null,
    primary key (tenant_id, table_name)
);

-- Tables copied by tenant_id. Queues are left out so a reset never sends mail
-- again; their rows still go when the workspace is reset.
create or replace function demo.tenant_tables()
returns setof regclass
language sql
stable
set search_path = ''
as $$
    select c.oid::regclass
    from pg_catalog.pg_class c
    join pg_catalog.pg_attribute a
      on a.attrelid = c.oid and a.attname = 'tenant_id' and not a.attisdropped
    where c.relnamespace = 'public'::regnamespace
      and c.relkind in ('r', 'p')
      and not c.relispartition
      and c.relname not in (
          'email_jobs', 'sla_alert_jobs', 'email_sync_jobs',
          'email_inbound_events', 'impersonation_sessions'
      )
    order by c.relname
$$;

-- Fingerprint of one workspace's rows. See the header for what it ignores.
create or replace function demo.fingerprint(p_tenant_id uuid, p_user_ids uuid[])
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
    v_ignore_cols constant text[] := array[
        'updated_at', 'portal_last_login_at', 'renewal_reminder_sent_for',
        'preferred_tenant_id'
    ];
    v_ignore_tables constant text[] := array[
        'audit_logs', 'notifications', 'sla_events', 'ai_usage_events',
        'saved_view_user_preferences'
    ];
    v_table regclass;
    v_part text;
    v_parts text := '';
begin
    for v_table in
        select t from demo.tenant_tables() t
        where (select relname from pg_catalog.pg_class where oid = t) <> all(v_ignore_tables)
    loop
        execute format(
            'select %L || '':'' || coalesce(string_agg(h, '''' order by h), '''')
             from (select md5((to_jsonb(x) - $2)::text) h from %s x where x.tenant_id = $1) r',
            v_table::text, v_table
        ) into v_part using p_tenant_id, v_ignore_cols;
        v_parts := v_parts || v_part || ';';
    end loop;

    select v_parts
        || 'tenant:' || coalesce((
            select md5((to_jsonb(t) - v_ignore_cols)::text)
            from public.tenants t where t.id = p_tenant_id), '')
        || ';requests:' || coalesce((
            select string_agg(md5((to_jsonb(m) - v_ignore_cols)::text), '' order by m.id)
            from public.support_request_messages m
            join public.support_requests r on r.id = m.request_id
            where r.tenant_id = p_tenant_id), '')
        || ';users:' || coalesce((
            select string_agg(md5((to_jsonb(u) - v_ignore_cols)::text), '' order by u.id)
            from public.users u where u.id = any(p_user_ids)), '')
        -- Only what a visitor could change, not sign-in times or tokens.
        || ';accounts:' || coalesce((
            select string_agg(
                md5(concat_ws('|', a.id, a.email, a.encrypted_password,
                    a.raw_user_meta_data::text, a.banned_until, a.deleted_at)),
                '' order by a.id)
            from auth.users a where a.id = any(p_user_ids)), '')
    into v_parts;

    return md5(v_parts);
end;
$$;

create or replace function demo.capture()
returns void
language plpgsql
set search_path = ''
as $$
declare
    v_tenant record;
    v_table regclass;
begin
    delete from demo.snapshot_rows where true;
    delete from demo.snapshot_tenants where true;
    delete from demo.snapshot_meta where true;

    -- Seeded workspaces: those named by a seeded account's seed_tenant tag.
    for v_tenant in
        select t.id, t.slug, array_agg(u.id) as user_ids
        from public.tenants t
        join auth.users u on u.raw_user_meta_data ->> 'seed_tenant' = t.slug
        group by t.id, t.slug
    loop
        insert into demo.snapshot_tenants (tenant_id, slug, user_ids, fingerprint, reset_at)
        values (v_tenant.id, v_tenant.slug, v_tenant.user_ids,
                demo.fingerprint(v_tenant.id, v_tenant.user_ids), now());

        insert into demo.snapshot_rows
        select v_tenant.id, 'auth.users', coalesce(jsonb_agg(to_jsonb(x)), '[]')
        from auth.users x where x.id = any(v_tenant.user_ids);

        insert into demo.snapshot_rows
        select v_tenant.id, 'auth.identities', coalesce(jsonb_agg(to_jsonb(x)), '[]')
        from auth.identities x where x.user_id = any(v_tenant.user_ids);

        insert into demo.snapshot_rows
        select v_tenant.id, 'public.users', coalesce(jsonb_agg(to_jsonb(x)), '[]')
        from public.users x where x.id = any(v_tenant.user_ids);

        insert into demo.snapshot_rows
        select v_tenant.id, 'public.tenants', coalesce(jsonb_agg(to_jsonb(x)), '[]')
        from public.tenants x where x.id = v_tenant.id;

        -- No tenant_id of its own: it belongs to a workspace's support request.
        insert into demo.snapshot_rows
        select v_tenant.id, 'public.support_request_messages', coalesce(jsonb_agg(to_jsonb(x)), '[]')
        from public.support_request_messages x
        join public.support_requests r on r.id = x.request_id
        where r.tenant_id = v_tenant.id;

        for v_table in select * from demo.tenant_tables() loop
            execute format(
                'insert into demo.snapshot_rows
                 select $1, %L, coalesce(jsonb_agg(to_jsonb(x)), ''[]'')
                 from %s x where x.tenant_id = $1',
                v_table::text, v_table
            ) using v_tenant.id;
        end loop;
    end loop;

    if not exists (select 1 from demo.snapshot_tenants) then
        raise exception 'demo: no seeded workspaces to copy. Run scripts/seed-tenants.mjs --apply first.';
    end if;

    insert into demo.snapshot_meta (captured_at) values (now());
end;
$$;

-- Inserts a copied table's rows, dates moved forward by p_shift. Generated
-- columns are recomputed; identity values are kept.
create or replace function demo.restore_table(
    p_table regclass,
    p_rows jsonb,
    p_shift interval
)
returns void
language plpgsql
set search_path = ''
as $$
declare
    v_cols text;
    v_exprs text;
begin
    if jsonb_array_length(p_rows) = 0 then
        return;
    end if;

    select
        string_agg(quote_ident(a.attname), ', ' order by a.attnum),
        string_agg(
            case
                when a.atttypid in ('timestamptz'::regtype, 'timestamp'::regtype)
                    then format('%I + %L::interval', a.attname, p_shift)
                when a.atttypid = 'date'::regtype
                    then format('(%I + %L::interval)::date', a.attname, p_shift)
                else quote_ident(a.attname)
            end,
            ', ' order by a.attnum
        )
    into v_cols, v_exprs
    from pg_catalog.pg_attribute a
    where a.attrelid = p_table
      and a.attnum > 0
      and not a.attisdropped
      and a.attgenerated = '';

    execute format(
        'insert into %s (%s) overriding system value
         select %s from jsonb_populate_recordset(null::%s, $1)',
        p_table, v_cols, v_exprs, p_table
    ) using p_rows;
end;
$$;

-- Workspaces whose rows differ from their fingerprint, or that are missing.
create or replace function demo.changed_slugs()
returns text[]
language sql
stable
set search_path = ''
as $$
    select coalesce(array_agg(s.slug order by s.slug), '{}')
    from demo.snapshot_tenants s
    left join public.tenants t on t.id = s.tenant_id
    where t.id is null
       or demo.fingerprint(s.tenant_id, s.user_ids) <> s.fingerprint
$$;

-- Resets the changed workspaces, or every workspace when p_all. Returns the
-- slugs it reset.
create or replace function demo.reset(p_all boolean default false)
returns text[]
language plpgsql
set search_path = ''
as $$
declare
    v_captured_at timestamptz;
    v_shift interval;
    v_slugs text[];
    v_snap_ids uuid[];
    v_tenants uuid[];
    v_users uuid[];
    v_row demo.snapshot_rows;
    v_table regclass;
begin
    select captured_at into v_captured_at from demo.snapshot_meta;
    if not found then
        raise notice 'demo: nothing to reset; demo_enable() has not been run.';
        return '{}';
    end if;

    -- One reset at a time (a manual one landing on the scheduled one).
    perform pg_advisory_xact_lock(hashtext('demo.reset'));

    v_slugs := case
        when p_all then (select array_agg(slug order by slug) from demo.snapshot_tenants)
        else demo.changed_slugs()
    end;
    if cardinality(v_slugs) = 0 then
        return '{}';
    end if;

    v_shift := now() - v_captured_at;

    select array_agg(tenant_id) into v_snap_ids
    from demo.snapshot_tenants where slug = any(v_slugs);

    -- What is there now as well as what the copy covers: a re-seed since the
    -- copy has new ids under the same slugs and addresses.
    select coalesce(array_agg(t.id), '{}') into v_tenants
    from public.tenants t
    where t.id = any(v_snap_ids) or t.slug = any(v_slugs);

    select coalesce(array_agg(distinct u), '{}') into v_users
    from (
        select unnest(user_ids) from demo.snapshot_tenants where slug = any(v_slugs)
        union
        select id from auth.users where raw_user_meta_data ->> 'seed_tenant' = any(v_slugs)
    ) x(u);

    -- A visitor's own account may have last used one of these workspaces.
    update public.users
    set preferred_tenant_id = null
    where preferred_tenant_id = any(v_tenants)
      and not (id = any(v_users));

    -- Triggers off (FK cascades included) while the workspaces are emptied
    -- table by table: with them on, the audit trigger warns once for every
    -- row the cascade removes. A SET statement, not set_config(): Supabase's
    -- supautils lets postgres change this parameter only through SET.
    set local session_replication_role = replica;

    delete from public.support_request_messages m
    using public.support_requests r
    where r.id = m.request_id and r.tenant_id = any(v_tenants);

    -- Every table with a tenant_id, the queues included.
    for v_table in
        select c.oid::regclass
        from pg_catalog.pg_class c
        join pg_catalog.pg_attribute a
          on a.attrelid = c.oid and a.attname = 'tenant_id' and not a.attisdropped
        where c.relnamespace = 'public'::regnamespace
          and c.relkind in ('r', 'p')
          and not c.relispartition
    loop
        execute format('delete from %s where tenant_id = any($1)', v_table)
        using v_tenants;
    end loop;

    delete from public.tenants where id = any(v_tenants);

    -- Triggers on for the accounts, so the cascade takes their sessions (which
    -- signs them out), identities and public.users rows with them.
    set local session_replication_role = origin;
    delete from auth.users where id = any(v_users);

    -- Triggers off for the copy, which already holds what they would add.
    set local session_replication_role = replica;

    for v_row in
        select * from demo.snapshot_rows
        where tenant_id = any(v_snap_ids)
        order by tenant_id, table_name
    loop
        perform demo.restore_table(
            v_row.table_name::regclass,
            v_row.rows,
            case when v_row.table_name like 'auth.%' then interval '0' else v_shift end
        );
    end loop;

    set local session_replication_role = origin;

    -- The restored rows, dates moved, are the new baseline.
    update demo.snapshot_tenants s
    set fingerprint = demo.fingerprint(s.tenant_id, s.user_ids),
        reset_at = now()
    where s.tenant_id = any(v_snap_ids);

    return v_slugs;
end;
$$;

-- The scheduled run: every workspace at 00:00 UTC, the changed ones otherwise.
create or replace function demo.scheduled_reset()
returns text[]
language sql
set search_path = ''
as $$
    select demo.reset(extract(hour from now() at time zone 'UTC') = 0)
$$;

revoke all on all functions in schema demo from public, anon, authenticated;
revoke all on all tables in schema demo from public, anon, authenticated;

-- Service-role entry points (scripts/demo-cron.mjs).

-- Copies the seeded workspaces as they are now and resets to that copy every
-- p_hours hours from 00:00 UTC. Run again after re-seeding.
create or replace function public.demo_enable(p_hours integer default 1)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_schedule text;
begin
    if p_hours is null or p_hours < 1 or p_hours > 24 then
        raise exception 'demo: hours must be a whole number from 1 to 24.';
    end if;

    perform demo.capture();

    v_schedule := format('0 */%s * * *', p_hours);
    if exists (select 1 from cron.job where jobname = 'demo-reset') then
        perform cron.unschedule('demo-reset');
    end if;
    perform cron.schedule('demo-reset', v_schedule, 'select demo.scheduled_reset()');

    return jsonb_build_object(
        'schedule', v_schedule,
        'workspaces', (select count(*) from demo.snapshot_tenants),
        'accounts', (select sum(cardinality(user_ids)) from demo.snapshot_tenants)
    );
end;
$$;

-- Stops the resets and drops the copy. The data stays as it is.
create or replace function public.demo_disable()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    if exists (select 1 from cron.job where jobname = 'demo-reset') then
        perform cron.unschedule('demo-reset');
    end if;
    delete from demo.snapshot_rows where true;
    delete from demo.snapshot_tenants where true;
    delete from demo.snapshot_meta where true;
end;
$$;

-- Resets now: every workspace, or only the changed ones when p_all is false.
-- Returns the slugs it reset.
create or replace function public.demo_reset_now(p_all boolean default true)
returns text[]
language sql
security definer
set search_path = ''
as $$
    select demo.reset(p_all)
$$;

-- When the copy was taken, the schedule, the last run, and which workspaces
-- the next run would reset.
create or replace function public.demo_status()
returns jsonb
language sql
security definer
set search_path = ''
as $$
    select jsonb_build_object(
        'enabled', exists (select 1 from demo.snapshot_meta),
        'captured_at', (select captured_at from demo.snapshot_meta),
        'workspaces', (select count(*) from demo.snapshot_tenants),
        'changed', demo.changed_slugs(),
        'schedule', (select schedule from cron.job where jobname = 'demo-reset'),
        'last_run', (
            select jsonb_build_object('status', d.status, 'start', d.start_time, 'message', d.return_message)
            from cron.job_run_details d
            join cron.job j on j.jobid = d.jobid
            where j.jobname = 'demo-reset'
            order by d.start_time desc
            limit 1
        )
    )
$$;

revoke all on function public.demo_enable(integer) from public, anon, authenticated;
revoke all on function public.demo_disable() from public, anon, authenticated;
revoke all on function public.demo_reset_now(boolean) from public, anon, authenticated;
revoke all on function public.demo_status() from public, anon, authenticated;
grant execute on function public.demo_enable(integer) to service_role;
grant execute on function public.demo_disable() to service_role;
grant execute on function public.demo_reset_now(boolean) to service_role;
grant execute on function public.demo_status() to service_role;
