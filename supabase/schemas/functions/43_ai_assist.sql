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
