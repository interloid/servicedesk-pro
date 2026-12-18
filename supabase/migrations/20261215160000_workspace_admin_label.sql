-- "Workspace", not "tenant", in what people read: the tenant_admin role is
-- shown as "Workspace Admin". The key and every stored role code stay
-- tenant_admin; only the display name changes.

-- The system row only: a platform admin who has already renamed it keeps
-- their name.
update public.roles
   set name = 'Workspace Admin'
 where key = 'tenant_admin'
   and is_system
   and name = 'Tenant Admin';

-- The role name written into new audit entries. Existing entries keep the
-- name they were recorded with.
create or replace function public.audit_role_label(p_role text)
returns text
language sql
immutable
as $$
    select case p_role
        when 'tenant_admin' then 'Workspace Admin'
        when 'manager' then 'Manager'
        when 'agent' then 'Agent'
        when 'billing_admin' then 'Billing Admin'
        when 'customer' then 'Customer'
        when 'platform_admin' then 'Platform Admin'
        else coalesce(p_role, 'Unknown')
    end;
$$;
