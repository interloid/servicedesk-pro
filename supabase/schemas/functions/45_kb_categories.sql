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
