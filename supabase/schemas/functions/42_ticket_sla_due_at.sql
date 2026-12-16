-- =====================================================
-- File: 42_ticket_sla_due_at.sql
-- Description: When a ticket's SLA next needs attention, for the queue's
--              default "what is due" order.
-- =====================================================

-- A PostgREST computed field: the ticket list selects and orders by
-- `sla_due_at` as if it were a column (fetchTenantTickets). The earliest
-- deadline among the clocks that still need someone to act:
--   * a running clock (pending, not paused), and
--   * a breached clock whose work is still undone. A breached first-response
--     clock stays 'breached' after the late reply (sla_finish_events only
--     finishes pending clocks), so it counts only while first_response_at is
--     still empty.
-- Null for a resolved or closed ticket, a paused one (Pending / On hold, the
-- customer's move) and one with no policy, so they sort after everything due.
--
-- SECURITY INVOKER: it reads sla_events under the caller's own RLS, as the
-- list's SLA badge does.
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
