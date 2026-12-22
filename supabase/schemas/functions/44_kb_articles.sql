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
declare
    v_category text;
begin
    new.title := btrim(new.title);
    new.category := btrim(new.category);

    -- Renaming a category renames it on its articles (the foreign key's
    -- cascade, one trigger level down). That isn't an edit of the article:
    -- keep who changed it last, and when.
    if tg_op = 'UPDATE'
       and pg_trigger_depth() > 1
       and new.title = old.title
       and new.body = old.body
       and new.status = old.status
    then
        new.tenant_id := old.tenant_id;
        new.author_id := old.author_id;
        new.created_at := old.created_at;
        new.updated_at := old.updated_at;
        new.updated_by := old.updated_by;
        new.published_at := old.published_at;
        new.published_by := old.published_by;
        return new;
    end if;

    -- The category as the workspace spells it, whatever the case typed.
    select c.name into v_category
    from public.kb_categories c
    where c.tenant_id = coalesce(old.tenant_id, new.tenant_id)
      and lower(c.name) = lower(new.category);

    if v_category is not null then
        new.category := v_category;
    end if;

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
