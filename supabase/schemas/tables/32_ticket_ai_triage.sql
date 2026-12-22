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
