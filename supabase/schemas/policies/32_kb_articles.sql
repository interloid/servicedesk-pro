-- =====================================================
-- Knowledge base articles RLS
-- =====================================================
--
-- Staff of the workspace only. Portal customers and signed-out visitors never
-- read this table: they get published articles through kb_portal_articles and
-- kb_portal_article (functions/44_kb_articles.sql), which can't return a draft.
--
-- SELECT: Workspace Admins, Managers and Agents.
-- INSERT: the same, as the author. Only Admins and Managers may insert a
--         published article.
-- UPDATE: Admins and Managers, any article. Agents, drafts only, and the row
--         must stay a draft: publishing, editing or unpublishing a live
--         article is for Admins and Managers.
-- DELETE: Admins and Managers, any article. Agents, their own drafts.

alter table public.kb_articles enable row level security;

drop policy if exists "kb_articles_select" on public.kb_articles;
drop policy if exists "kb_articles_insert" on public.kb_articles;
drop policy if exists "kb_articles_update" on public.kb_articles;
drop policy if exists "kb_articles_delete" on public.kb_articles;

create policy "kb_articles_select"
on public.kb_articles
for select
to authenticated
using (
    tenant_id = public.current_tenant_id()
    and public.is_active_membership()
    and public.current_tenant_role() in ('tenant_admin', 'manager', 'agent')
);

create policy "kb_articles_insert"
on public.kb_articles
for insert
to authenticated
with check (
    tenant_id = public.current_tenant_id()
    and public.is_active_membership()
    and public.current_tenant_role() in ('tenant_admin', 'manager', 'agent')
    and author_id = auth.uid()
    and (
        status = 'draft'
        or public.current_tenant_role() in ('tenant_admin', 'manager')
    )
);

create policy "kb_articles_update"
on public.kb_articles
for update
to authenticated
using (
    tenant_id = public.current_tenant_id()
    and public.is_active_membership()
    and (
        public.current_tenant_role() in ('tenant_admin', 'manager')
        or (public.current_tenant_role() = 'agent' and status = 'draft')
    )
)
with check (
    tenant_id = public.current_tenant_id()
    and public.is_active_membership()
    and (
        public.current_tenant_role() in ('tenant_admin', 'manager')
        or (public.current_tenant_role() = 'agent' and status = 'draft')
    )
);

create policy "kb_articles_delete"
on public.kb_articles
for delete
to authenticated
using (
    tenant_id = public.current_tenant_id()
    and public.is_active_membership()
    and (
        public.current_tenant_role() in ('tenant_admin', 'manager')
        or (
            public.current_tenant_role() = 'agent'
            and status = 'draft'
            and author_id = auth.uid()
        )
    )
);

revoke all on public.kb_articles from anon;
grant select, insert, update, delete on public.kb_articles to authenticated;
