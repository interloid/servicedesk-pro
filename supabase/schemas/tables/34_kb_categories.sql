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
