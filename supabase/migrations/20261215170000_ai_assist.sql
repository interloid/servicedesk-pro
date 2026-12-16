-- AI assist for agents (2026-12-15): summarize a thread, suggest a reply,
-- and triage a new ticket. Mirrors supabase/schemas/tables/31_ai_usage_events.sql,
-- tables/32_ticket_ai_triage.sql and functions/43_ai_assist.sql.
--
-- A plan feature: Pro and Business (monthly and annual) get `ai_assist` and a
-- per-workspace daily cap, `ai_assist_daily_limit`. A platform admin can
-- change either on the plan; other keys in features_json are kept.

-- =====================================================
-- AI assist usage
-- =====================================================
--
-- One row per agent assist call (summarize a thread, suggest a reply, triage
-- a new ticket): who asked, on which ticket, which model answered, and the
-- input and output tokens from the response's usage field. The per-workspace
-- daily cap counts these rows (ai_reserve_call), so a call is recorded
-- *before* the model is asked, as 'pending', and finished as 'ok' or
-- 'failed'. Failed calls don't count against the cap.
--
-- Written only by the service role. Workspace Admins and Managers can read
-- their own workspace's rows.

create table if not exists public.ai_usage_events
(
    id uuid primary key
        default gen_random_uuid(),

    tenant_id uuid
        not null
        references public.tenants(id)
        on delete cascade,

    user_id uuid
        references public.users(id)
        on delete set null,

    ticket_id uuid
        references public.tickets(id)
        on delete set null,

    action text
        not null,

    status text
        not null
        default 'pending',

    provider text,
    model text,

    input_tokens integer
        not null
        default 0,

    output_tokens integer
        not null
        default 0,

    created_at timestamptz
        not null
        default now(),

    finished_at timestamptz,

    constraint chk_ai_usage_action
        check (action in ('summarize', 'suggest_reply', 'triage')),

    constraint chk_ai_usage_status
        check (status in ('pending', 'ok', 'failed')),

    constraint chk_ai_usage_tokens
        check (input_tokens >= 0 and output_tokens >= 0)
);

create index if not exists idx_ai_usage_tenant_created
    on public.ai_usage_events (tenant_id, created_at desc);

alter table public.ai_usage_events enable row level security;

drop policy if exists "ai_usage_events_select" on public.ai_usage_events;
create policy "ai_usage_events_select"
on public.ai_usage_events
for select
to authenticated
using (
    tenant_id = public.current_tenant_id()
    and public.current_tenant_role() in ('tenant_admin', 'manager')
);

comment on table public.ai_usage_events is
'One row per AI assist call, with the tokens it used. Counted for the per-workspace daily cap. Service role writes only.';

-- =====================================================
-- AI triage suggestions
-- =====================================================
--
-- The suggested priority and tags for a new ticket, made once and kept, so
-- every agent who opens the ticket sees the same suggestion and the model is
-- asked only once. Nothing is applied until an agent accepts it; `decision`
-- records whether one did.
--
-- Written only by the service role, after the server has checked the caller
-- may work the ticket. Staff read their own workspace's rows.

create table if not exists public.ticket_ai_triage
(
    ticket_id uuid primary key
        references public.tickets(id)
        on delete cascade,

    tenant_id uuid
        not null
        references public.tenants(id)
        on delete cascade,

    priority public.ticket_priority
        not null,

    tags text[]
        not null
        default '{}',

    reason text
        not null
        default '',

    created_at timestamptz
        not null
        default now(),

    decision text,

    decided_by uuid
        references public.users(id)
        on delete set null,

    decided_at timestamptz,

    constraint chk_ticket_ai_triage_decision
        check (decision is null or decision in ('accepted', 'dismissed')),

    constraint chk_ticket_ai_triage_tags
        check (cardinality(tags) <= 5)
);

create index if not exists idx_ticket_ai_triage_tenant
    on public.ticket_ai_triage (tenant_id);

alter table public.ticket_ai_triage enable row level security;

drop policy if exists "ticket_ai_triage_select" on public.ticket_ai_triage;
create policy "ticket_ai_triage_select"
on public.ticket_ai_triage
for select
to authenticated
using (
    tenant_id = public.current_tenant_id()
    and public.current_tenant_role() in ('tenant_admin', 'manager', 'agent')
);

comment on table public.ticket_ai_triage is
'A new ticket''s AI-suggested priority and tags. Applied only when an agent accepts. Service role writes only.';

-- Reserve one AI assist call for a workspace, or refuse when its daily cap is
-- reached. The count and the insert happen under a per-workspace lock, so two
-- agents clicking at once can't both take the last call. p_since is the start
-- of the workspace's day, in its own time zone (worked out by the server).
-- Failed calls don't count.
create or replace function public.ai_reserve_call(
    p_tenant_id uuid,
    p_user_id uuid,
    p_ticket_id uuid,
    p_action text,
    p_limit integer,
    p_since timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_used integer;
    v_id uuid;
begin
    perform pg_advisory_xact_lock(hashtextextended('ai_assist:' || p_tenant_id::text, 0));

    select count(*)
      into v_used
      from public.ai_usage_events e
     where e.tenant_id = p_tenant_id
       and e.created_at >= p_since
       and e.status <> 'failed';

    if v_used >= p_limit then
        return null;
    end if;

    insert into public.ai_usage_events (tenant_id, user_id, ticket_id, action)
    values (p_tenant_id, p_user_id, p_ticket_id, p_action)
    returning id into v_id;

    return v_id;
end;
$$;

revoke execute on function public.ai_reserve_call(uuid, uuid, uuid, text, integer, timestamptz)
    from public, anon, authenticated;
grant execute on function public.ai_reserve_call(uuid, uuid, uuid, text, integer, timestamptz)
    to service_role;

-- Plans: only rows that don't already say, so a platform admin's choice stands.
update public.plans
   set features_json = features_json
         || jsonb_build_object('ai_assist', true)
         || case when features_json ? 'ai_assist_daily_limit' then '{}'::jsonb
                 else jsonb_build_object('ai_assist_daily_limit', case tier when 'business' then 500 else 100 end)
            end,
       updated_at = now()
 where tier in ('pro', 'business')
   and not (features_json ? 'ai_assist');
