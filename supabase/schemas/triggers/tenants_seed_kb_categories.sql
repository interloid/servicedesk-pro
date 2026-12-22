-- A new workspace starts with the default knowledge base categories
-- (functions/45_kb_categories.sql).
drop trigger if exists tenants_seed_kb_categories on public.tenants;

create trigger tenants_seed_kb_categories
after insert on public.tenants
for each row
execute function public.tenants_seed_kb_categories();
