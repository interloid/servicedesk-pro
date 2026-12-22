-- =====================================================
-- Knowledge base categories RLS
-- =====================================================
--
-- SELECT: the workspace's Workspace Admins, Managers and Agents (agents pick a
--         category for their drafts).
-- INSERT / UPDATE / DELETE: Workspace Admins and Managers.
--
-- The portal reads categories through kb_portal_categories, never this table.

alter table public.kb_categories enable row level security;

drop policy if exists "kb_categories_select" on public.kb_categories;
drop policy if exists "kb_categories_insert" on public.kb_categories;
drop policy if exists "kb_categories_update" on public.kb_categories;
drop policy if exists "kb_categories_delete" on public.kb_categories;

create policy "kb_categories_select"
on public.kb_categories
for select
to authenticated
using (
    tenant_id = public.current_tenant_id()
    and public.is_active_membership()
    and public.current_tenant_role() in ('tenant_admin', 'manager', 'agent')
);

create policy "kb_categories_insert"
on public.kb_categories
for insert
to authenticated
with check (
    tenant_id = public.current_tenant_id()
    and public.is_active_membership()
    and public.current_tenant_role() in ('tenant_admin', 'manager')
);

create policy "kb_categories_update"
on public.kb_categories
for update
to authenticated
using (
    tenant_id = public.current_tenant_id()
    and public.is_active_membership()
    and public.current_tenant_role() in ('tenant_admin', 'manager')
)
with check (
    tenant_id = public.current_tenant_id()
    and public.is_active_membership()
    and public.current_tenant_role() in ('tenant_admin', 'manager')
);

create policy "kb_categories_delete"
on public.kb_categories
for delete
to authenticated
using (
    tenant_id = public.current_tenant_id()
    and public.is_active_membership()
    and public.current_tenant_role() in ('tenant_admin', 'manager')
);

revoke all on public.kb_categories from anon;
grant select, insert, update, delete on public.kb_categories to authenticated;
