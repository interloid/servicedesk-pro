-- Bookkeeping columns on knowledge base categories (functions/45_kb_categories.sql).
drop trigger if exists kb_categories_guard on public.kb_categories;

create trigger kb_categories_guard
before insert or update on public.kb_categories
for each row
execute function public.kb_categories_guard();
