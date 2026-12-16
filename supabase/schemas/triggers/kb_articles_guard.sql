-- Bookkeeping columns on knowledge base articles (functions/44_kb_articles.sql).
drop trigger if exists kb_articles_guard on public.kb_articles;

create trigger kb_articles_guard
before insert or update on public.kb_articles
for each row
execute function public.kb_articles_guard();
