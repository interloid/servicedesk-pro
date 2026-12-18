-- Knowledge base (2026-12-16): articles staff write and publish, shown in the
-- portal help center and searchable by the portal assistant. Mirrors
-- supabase/schemas/tables/33_kb_articles.sql, functions/44_kb_articles.sql,
-- triggers/kb_articles_guard.sql and policies/32_kb_articles.sql.

-- =====================================================
-- Knowledge base articles
-- =====================================================
--
-- Self-service help articles, one workspace each. Staff write them as drafts;
-- a Workspace Admin or Manager publishes them. Published articles appear in
-- the workspace's portal help center, which is open to signed-out visitors,
-- and the portal assistant can search them (functions/44_kb_articles.sql).
--
-- The table itself is staff-only (policies/32_kb_articles.sql): the portal
-- never reads it directly, only through the published-only functions.

create table if not exists public.kb_articles
(
    id uuid primary key
        default gen_random_uuid(),

    tenant_id uuid
        not null
        references public.tenants(id)
        on delete cascade,

    title text
        not null,

    -- Markdown. Rendered without raw HTML.
    body text
        not null
        default '',

    category text
        not null
        default 'General',

    status text
        not null
        default 'draft',

    -- Who wrote it. Set on insert, never changed (kb_articles_guard).
    author_id uuid
        references public.users(id)
        on delete set null,

    updated_by uuid
        references public.users(id)
        on delete set null,

    -- Set by kb_articles_guard when the article is published, cleared when it
    -- goes back to draft.
    published_at timestamptz,

    published_by uuid
        references public.users(id)
        on delete set null,

    created_at timestamptz
        not null
        default now(),

    updated_at timestamptz
        not null
        default now(),

    -- Title weighs most, then category, then the body.
    search tsvector
        generated always as (
            setweight(to_tsvector('english', coalesce(title, '')), 'A')
            || setweight(to_tsvector('english', coalesce(category, '')), 'B')
            || setweight(to_tsvector('english', coalesce(body, '')), 'C')
        ) stored,

    constraint kb_articles_status_valid
        check (status in ('draft', 'published')),

    constraint kb_articles_title_length
        check (char_length(btrim(title)) between 1 and 160),

    constraint kb_articles_category_length
        check (char_length(btrim(category)) between 1 and 60),

    constraint kb_articles_body_length
        check (char_length(body) <= 50000),

    -- Nothing is published with an empty body.
    constraint kb_articles_published_has_body
        check (status = 'draft' or char_length(btrim(body)) > 0)
);

create index if not exists kb_articles_tenant_status_idx
    on public.kb_articles (tenant_id, status, updated_at desc);

create index if not exists kb_articles_search_idx
    on public.kb_articles using gin (search);

comment on table public.kb_articles is
'Knowledge base articles. Staff-only under RLS; the portal reads published rows through kb_portal_articles and kb_portal_article.';

-- =====================================================
-- Knowledge base: guard trigger and portal reads
-- =====================================================

-- Keeps the bookkeeping columns honest, whatever the client sends: the author,
-- workspace and creation time never change, and published_at / published_by
-- follow the status instead of being written by hand.
create or replace function public.kb_articles_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
    new.title := btrim(new.title);
    new.category := btrim(new.category);
    new.updated_by := coalesce(auth.uid(), new.updated_by, new.author_id);

    if tg_op = 'INSERT' then
        if new.status = 'published' then
            new.published_at := now();
            new.published_by := coalesce(auth.uid(), new.author_id);
        else
            new.published_at := null;
            new.published_by := null;
        end if;

        return new;
    end if;

    new.tenant_id := old.tenant_id;
    new.author_id := old.author_id;
    new.created_at := old.created_at;
    new.updated_at := now();

    if new.status = 'draft' then
        new.published_at := null;
        new.published_by := null;
    elsif old.status = 'draft' then
        new.published_at := now();
        new.published_by := coalesce(auth.uid(), new.updated_by);
    else
        new.published_at := old.published_at;
        new.published_by := old.published_by;
    end if;

    return new;
end;
$$;

-- A workspace whose portal may show articles: not deleted or blocked.
create or replace function public.kb_portal_open(p_tenant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
    select exists (
        select 1
        from public.tenants t
        where t.id = p_tenant_id
          and t.deleted_at is null
          and t.status <> 'suspended'
    );
$$;

revoke all on function public.kb_portal_open(uuid) from public, anon, authenticated;

-- Published articles of one workspace, for its portal help center and the
-- portal assistant. Published articles are public: the help center is open to
-- signed-out visitors, so this is granted to anon. A draft is never returned.
--
-- With p_query, matches any of its words (title first, then category, then
-- body) or the text anywhere in the title or category, best match first.
-- Without it, the newest first. preview is the start of the body.
create or replace function public.kb_portal_articles(
    p_tenant_id uuid,
    p_query text default null,
    p_limit integer default 100
)
returns table (
    id uuid,
    title text,
    category text,
    preview text,
    published_at timestamptz,
    updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
    v_query text := nullif(btrim(coalesce(p_query, '')), '');
    v_limit integer := least(greatest(coalesce(p_limit, 100), 1), 200);
    v_ts tsquery;
    v_like text;
begin
    if not public.kb_portal_open(p_tenant_id) then
        return;
    end if;

    if v_query is null then
        return query
            select a.id, a.title, a.category, left(a.body, 2000),
                   a.published_at, a.updated_at
            from public.kb_articles a
            where a.tenant_id = p_tenant_id
              and a.status = 'published'
            order by a.published_at desc nulls last, a.title
            limit v_limit;
        return;
    end if;

    v_query := left(v_query, 200);
    -- Any word, not every word: a question in the customer's own words still
    -- finds the article that answers it. Ranking puts the fuller match first.
    v_ts := nullif(replace(plainto_tsquery('english', v_query)::text, ' & ', ' | '), '')::tsquery;
    v_like := '%' || replace(replace(replace(v_query, '\', '\\'), '%', '\%'), '_', '\_') || '%';

    return query
        select a.id, a.title, a.category, left(a.body, 2000),
               a.published_at, a.updated_at
        from public.kb_articles a
        where a.tenant_id = p_tenant_id
          and a.status = 'published'
          and (
              (v_ts is not null and a.search @@ v_ts)
              or a.title ilike v_like
              or a.category ilike v_like
          )
        order by
            (a.title ilike v_like) desc,
            case when v_ts is null then 0 else ts_rank(a.search, v_ts) end desc,
            a.published_at desc nulls last
        limit v_limit;
end;
$$;

-- One published article, whole. Null (no row) for a draft, an article of
-- another workspace, or one that doesn't exist.
create or replace function public.kb_portal_article(
    p_tenant_id uuid,
    p_article_id uuid
)
returns table (
    id uuid,
    title text,
    category text,
    body text,
    published_at timestamptz,
    updated_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
    select a.id, a.title, a.category, a.body, a.published_at, a.updated_at
    from public.kb_articles a
    where a.id = p_article_id
      and a.tenant_id = p_tenant_id
      and a.status = 'published'
      and public.kb_portal_open(p_tenant_id);
$$;

revoke all on function public.kb_portal_articles(uuid, text, integer) from public;
revoke all on function public.kb_portal_article(uuid, uuid) from public;
grant execute on function public.kb_portal_articles(uuid, text, integer) to anon, authenticated, service_role;
grant execute on function public.kb_portal_article(uuid, uuid) to anon, authenticated, service_role;

-- Bookkeeping columns on knowledge base articles (functions/44_kb_articles.sql).
drop trigger if exists kb_articles_guard on public.kb_articles;

create trigger kb_articles_guard
before insert or update on public.kb_articles
for each row
execute function public.kb_articles_guard();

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

-- Blocking at the data layer, as policies/30_workspace_block.sql does for
-- every table with a tenant_id (that loop covers this table when re-run).
drop policy if exists workspace_not_blocked on public.kb_articles;
create policy workspace_not_blocked on public.kb_articles
    as restrictive for all to authenticated
    using ((select public.current_workspace_block()) is null)
    with check ((select public.current_workspace_block()) is null);
