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
