-- Ticket queue ordering (2026-12-15). Mirrors
-- supabase/schemas/functions/42_ticket_sla_due_at.sql and the index in
-- supabase/schemas/tables/10_tickets.sql.
--
-- The queue opens on what is due: sla_due_at() is a PostgREST computed field
-- the list orders by, then priority. "Updated" gets its own index.

create or replace function public.sla_due_at(t public.tickets)
returns timestamptz
language sql
stable
security invoker
set search_path = ''
as $$
    select min(e.due_at)
    from public.sla_events e
    where e.ticket_id = t.id
      and e.tenant_id = t.tenant_id
      and t.status not in ('resolved', 'closed')
      and e.paused_at is null
      and (
          e.status = 'pending'
          or (
              e.status = 'breached'
              and (e.type <> 'first_response' or t.first_response_at is null)
          )
      );
$$;

comment on function public.sla_due_at(public.tickets) is
'The earliest deadline among a ticket''s clocks that still need action; null when nothing is due (resolved, closed, paused or no policy). A PostgREST computed field: the ticket queue sorts by it.';

revoke execute on function public.sla_due_at(public.tickets) from public, anon;
grant execute on function public.sla_due_at(public.tickets) to authenticated, service_role;

create index if not exists idx_ticket_tenant_updated
on public.tickets(tenant_id, updated_at desc);
