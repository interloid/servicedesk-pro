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

    -- One of the workspace's categories (kb_articles_category_fk in
    -- tables/34_kb_categories.sql).
    category text
        not null,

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
