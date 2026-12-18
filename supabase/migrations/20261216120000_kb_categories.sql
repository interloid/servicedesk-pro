-- Knowledge base categories (2026-12-16): each workspace manages its own list
-- of article categories. Mirrors supabase/schemas/tables/34_kb_categories.sql,
-- functions/44_kb_articles.sql (kb_articles_guard), functions/45_kb_categories.sql,
-- triggers/kb_categories_guard.sql, triggers/tenants_seed_kb_categories.sql and
-- policies/33_kb_categories.sql.

-- =====================================================
-- Knowledge base categories
-- =====================================================
--
-- Each workspace's own list of article categories. Workspace Admins and
-- Managers add, rename, describe, reorder and delete them; every article
-- belongs to one (kb_articles_category_fk below). A new workspace starts with
-- a default set (functions/45_kb_categories.sql), which it can then change.
--
-- An article stores its category by name, so search and the portal need no
-- join. The foreign key keeps the two in step: renaming a category renames it
-- on its articles, and a category with articles can't be deleted.

create table if not exists public.kb_categories
(
    id uuid primary key
        default gen_random_uuid(),

    tenant_id uuid
        not null
        references public.tenants(id)
        on delete cascade,

    name text
        not null,

    -- One or two lines shown under the category in the portal help center.
    description text
        not null
        default '',

    -- Display order, lowest first, in the editor and the help center.
    position integer
        not null
        default 0,

    created_at timestamptz
        not null
        default now(),

    updated_at timestamptz
        not null
        default now(),

    constraint kb_categories_name_length
        check (char_length(btrim(name)) between 1 and 60),

    constraint kb_categories_description_length
        check (char_length(description) <= 240),

    -- The target of kb_articles_category_fk.
    constraint kb_categories_tenant_name_key
        unique (tenant_id, name)
);

-- "Billing" and "billing" are the same category.
create unique index if not exists kb_categories_tenant_name_ci_idx
    on public.kb_categories (tenant_id, lower(name));

create index if not exists kb_categories_tenant_position_idx
    on public.kb_categories (tenant_id, position, name);


-- =====================================================
-- Knowledge base categories: guard, defaults and portal read
-- =====================================================

-- The workspace and creation time never change; names and descriptions are
-- stored trimmed.
create or replace function public.kb_categories_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
    new.name := btrim(new.name);
    new.description := btrim(coalesce(new.description, ''));

    if tg_op = 'UPDATE' then
        new.tenant_id := old.tenant_id;
        new.created_at := old.created_at;
        new.updated_at := now();
    end if;

    return new;
end;
$$;

-- The categories a workspace starts with. Mirrored by KB_DEFAULT_CATEGORIES in
-- src/features/knowledge-base/knowledge-base.ts.
create or replace function public.kb_seed_default_categories(p_tenant_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
    insert into public.kb_categories (tenant_id, name, description, position)
    values
        (p_tenant_id, 'Getting started', 'The basics of getting help from us.', 0),
        (p_tenant_id, 'Account', 'Signing in, passwords and your profile.', 1),
        (p_tenant_id, 'Your requests', 'Opening, following and closing requests.', 2),
        (p_tenant_id, 'Billing and payments', 'Invoices, payments and refunds.', 3),
        (p_tenant_id, 'Troubleshooting', 'Fixes for common problems.', 4),
        (p_tenant_id, 'Policies', 'How we work and what you can expect.', 5),
        (p_tenant_id, 'General', 'Everything else.', 6)
    on conflict do nothing;
$$;

revoke all on function public.kb_seed_default_categories(uuid) from public, anon, authenticated;

-- Every new workspace gets the default categories.
create or replace function public.tenants_seed_kb_categories()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    perform public.kb_seed_default_categories(new.id);
    return new;
end;
$$;

revoke all on function public.tenants_seed_kb_categories() from public, anon, authenticated;

-- The categories of a workspace's help center that have at least one
-- published article, in the workspace's order. Public, like the articles.
create or replace function public.kb_portal_categories(p_tenant_id uuid)
returns table (
    name text,
    description text,
    "position" integer
)
language sql
stable
security definer
set search_path = public
as $$
    select c.name, c.description, c.position
    from public.kb_categories c
    where c.tenant_id = p_tenant_id
      and public.kb_portal_open(p_tenant_id)
      and exists (
          select 1
          from public.kb_articles a
          where a.tenant_id = c.tenant_id
            and a.category = c.name
            and a.status = 'published'
      )
    order by c.position, c.name;
$$;

revoke all on function public.kb_portal_categories(uuid) from public;
grant execute on function public.kb_portal_categories(uuid) to anon, authenticated, service_role;

-- Bookkeeping columns on knowledge base categories (functions/45_kb_categories.sql).
drop trigger if exists kb_categories_guard on public.kb_categories;

create trigger kb_categories_guard
before insert or update on public.kb_categories
for each row
execute function public.kb_categories_guard();

-- A new workspace starts with the default knowledge base categories
-- (functions/45_kb_categories.sql).
drop trigger if exists tenants_seed_kb_categories on public.tenants;

create trigger tenants_seed_kb_categories
after insert on public.tenants
for each row
execute function public.tenants_seed_kb_categories();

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

drop policy if exists workspace_not_blocked on public.kb_categories;
create policy workspace_not_blocked on public.kb_categories
    as restrictive for all to authenticated
    using ((select public.current_workspace_block()) is null)
    with check ((select public.current_workspace_block()) is null);

-- =====================================================
-- Backfill: categories for the workspaces that exist today
-- =====================================================

-- The defaults, for every workspace.
select public.kb_seed_default_categories(t.id) from public.tenants t;

-- Articles spelled with a different case take the category's own spelling.
update public.kb_articles a
set category = c.name
from public.kb_categories c
where c.tenant_id = a.tenant_id
  and lower(c.name) = lower(btrim(a.category))
  and a.category <> c.name;

-- Any other category already used by an article becomes a category too,
-- after the defaults.
insert into public.kb_categories (tenant_id, name, position)
select distinct on (a.tenant_id, lower(btrim(a.category)))
       a.tenant_id, btrim(a.category), 100
from public.kb_articles a
where not exists (
    select 1 from public.kb_categories c
    where c.tenant_id = a.tenant_id
      and lower(c.name) = lower(btrim(a.category))
)
order by a.tenant_id, lower(btrim(a.category)), btrim(a.category)
on conflict do nothing;

update public.kb_articles a
set category = c.name
from public.kb_categories c
where c.tenant_id = a.tenant_id
  and lower(c.name) = lower(btrim(a.category))
  and a.category <> c.name;

-- An article now always names a category; there's no fixed default.
alter table public.kb_articles alter column category drop default;

-- Every article's category is one of its own workspace's categories. No
-- action on delete (checked at the end of the statement), so deleting a
-- workspace removes its articles and categories together.
alter table public.kb_articles
    drop constraint if exists kb_articles_category_fk;

alter table public.kb_articles
    add constraint kb_articles_category_fk
    foreign key (tenant_id, category)
    references public.kb_categories (tenant_id, name)
    on update cascade
    on delete no action;

create index if not exists kb_articles_tenant_category_idx
    on public.kb_articles (tenant_id, category);

comment on table public.kb_categories is
'Knowledge base categories, per workspace. Staff read them; Workspace Admins and Managers manage them. The portal reads them through kb_portal_categories.';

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

