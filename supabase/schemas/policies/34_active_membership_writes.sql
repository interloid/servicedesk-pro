-- Writes need a live membership, not just a token (SEC-005, SEC-030).
--
-- Every table's own policies read tenant_id and tenant_role off the JWT. A
-- token outlives the membership it was minted from: a member who is removed,
-- disabled or demoted keeps those claims until the token expires (up to an
-- hour), and with them the writes their old role allowed.
--
-- Restrictive: combined with AND on top of each table's own INSERT, UPDATE and
-- DELETE policies, the same way workspace_not_blocked is. is_active_membership()
-- (functions/06_tenant_check_helper.sql) requires an active membership row in
-- the token's tenant with the token's role, so a removal, a disable or a role
-- change takes effect on the next write. Customers have memberships too, so the
-- portal's direct writes are covered the same way. The service role bypasses
-- RLS, so email ingest, the portal's admin client and jobs are unaffected.
--
-- Wrapped in a sub-select so it is evaluated once per statement, not per row.
--
-- memberships needs nothing here: it has no INSERT, UPDATE or DELETE policy
-- for authenticated at all (team changes go through the service role), which
-- is what closed SEC-030's re-grant path.
do $block$
declare
    v_table text;
    v_rule constant text := '(select public.is_active_membership())';
begin
    foreach v_table in array array[
        'tickets', 'ticket_messages', 'tags', 'ticket_tags', 'customers',
        'business_hours', 'sla_policies', 'sla_policy_targets', 'sla_policy_customers'
    ]
    loop
        execute format('drop policy if exists active_membership_insert on public.%I', v_table);
        execute format('drop policy if exists active_membership_update on public.%I', v_table);
        execute format('drop policy if exists active_membership_delete on public.%I', v_table);

        execute format(
            'create policy active_membership_insert on public.%I as restrictive for insert to authenticated with check (%s)',
            v_table, v_rule
        );
        execute format(
            'create policy active_membership_update on public.%I as restrictive for update to authenticated using (%s) with check (%s)',
            v_table, v_rule, v_rule
        );
        execute format(
            'create policy active_membership_delete on public.%I as restrictive for delete to authenticated using (%s)',
            v_table, v_rule
        );
    end loop;
end;
$block$;
