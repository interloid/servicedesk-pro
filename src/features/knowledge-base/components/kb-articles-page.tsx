"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, FileText, Folder, Globe, Plus } from "lucide-react";

import { useDateFormat } from "@/components/shared/date-format-provider";
import {
  DASHBOARD_BUTTON,
  DASHBOARD_CARD,
  DASHBOARD_STAT_GRID,
  DashboardEmpty,
  DashboardPageHeader,
  FilterTabs,
  SearchField,
  StatCard,
} from "@/components/shared/dashboard-ui";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { KbCategoriesDialog } from "@/features/knowledge-base/components/kb-categories-dialog";
import { KbStatusBadge } from "@/features/knowledge-base/components/kb-status-badge";
import type {
  KbArticleSummary,
  KbCategory,
  KbStatus,
} from "@/features/knowledge-base/knowledge-base";
import { cn } from "@/lib/utils";

type Filter = "all" | KbStatus;

const COLUMNS = ["Article", "Category", "Author", "Updated", "Status"];

/**
 * The staff list of articles: every draft and published article, filtered by
 * status and searched by title or category in the browser (a workspace has
 * dozens of articles, not thousands).
 */
export function KbArticlesPage({
  tenant,
  articles,
  categories,
  canPublish,
  portalHelpPath,
}: {
  tenant: string;
  articles: KbArticleSummary[];
  categories: KbCategory[];
  canPublish: boolean;
  portalHelpPath: string;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  const published = articles.filter((a) => a.status === "published").length;
  const drafts = articles.length - published;
  const categoriesInUse = categories.filter((c) => c.articleCount > 0).length;

  const shown = useMemo(() => {
    const term = query.trim().toLowerCase();

    return articles.filter(
      (article) =>
        (filter === "all" || article.status === filter) &&
        (!term ||
          article.title.toLowerCase().includes(term) ||
          article.category.toLowerCase().includes(term)),
    );
  }, [articles, filter, query]);

  return (
    <div className="h-full overflow-y-auto p-4 font-sans text-slate-900 sm:p-6 lg:p-8">
      <div className="mx-auto flex w-full flex-col gap-6">
        <DashboardPageHeader
          eyebrow="Workspace"
          icon={BookOpen}
          title="Knowledge base"
          description={
            canPublish
              ? "Write help articles for your customers. Published articles appear in the portal's help center, and the portal assistant answers from them."
              : "Write help articles for your customers. A Workspace Admin or Manager publishes them to the portal's help center."
          }
          action={
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" className={DASHBOARD_BUTTON} asChild>
                <Link href={portalHelpPath} target="_blank" rel="noopener">
                  <Globe aria-hidden />
                  View help center
                </Link>
              </Button>
              {canPublish && (
                <KbCategoriesDialog tenant={tenant} categories={categories} />
              )}
              <Button className={DASHBOARD_BUTTON} asChild>
                <Link href={`/${tenant}/kb/new`}>
                  <Plus aria-hidden />
                  New article
                </Link>
              </Button>
            </div>
          }
        />

        <div className={DASHBOARD_STAT_GRID}>
          <StatCard
            icon={BookOpen}
            iconClassName="bg-brand-50 text-brand-700"
            label="All articles"
            value={articles.length.toLocaleString("en-US")}
          />
          <StatCard
            icon={Globe}
            iconClassName="bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300"
            label="Published"
            value={published.toLocaleString("en-US")}
          />
          <StatCard
            icon={FileText}
            iconClassName="bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-300"
            label="Drafts"
            value={drafts.toLocaleString("en-US")}
          />
          <StatCard
            icon={Folder}
            iconClassName="bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-300"
            label="Categories"
            value={categories.length.toLocaleString("en-US")}
            hint={`${categoriesInUse.toLocaleString("en-US")} with articles`}
          />
        </div>

        <div className={cn(DASHBOARD_CARD, "overflow-hidden")}>
          <div className="flex flex-col gap-3 border-b border-border px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <FilterTabs<Filter>
              label="Filter articles by status"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "All", count: articles.length },
                { value: "published", label: "Published", count: published },
                { value: "draft", label: "Drafts", count: drafts },
              ]}
            />
            <div className="w-full sm:w-72">
              <SearchField
                value={query}
                onChange={setQuery}
                placeholder="Search by title or category"
                label="Search articles"
              />
            </div>
          </div>

          {shown.length === 0 ? (
            <DashboardEmpty icon={BookOpen}>
              {articles.length === 0
                ? "No articles yet. Write the first one to start your help center."
                : "No articles match. Try another word or filter."}
            </DashboardEmpty>
          ) : (
            <Table className="rounded-none border-0">
              <TableHeader className="[&_tr]:border-b-0">
                <TableRow className="hover:bg-transparent">
                  {COLUMNS.map((column) => (
                    <TableHead
                      key={column}
                      className="h-10 bg-slate-50/80 px-4 text-[11px] font-semibold tracking-[0.06em] whitespace-nowrap text-slate-500 uppercase shadow-[inset_0_-1px_0_var(--border)]"
                    >
                      {column}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((article) => (
                  <ArticleRow
                    key={article.id}
                    href={`/${tenant}/kb/${article.id}`}
                    article={article}
                  />
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </div>
    </div>
  );
}

function ArticleRow({
  href,
  article,
}: {
  href: string;
  article: KbArticleSummary;
}) {
  const router = useRouter();
  const dates = useDateFormat();
  const open = () => router.push(href);

  return (
    <TableRow
      tabIndex={0}
      role="link"
      aria-label={`Open ${article.title}`}
      onClick={open}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          open();
        }
      }}
      className="cursor-pointer border-border align-middle transition-colors hover:bg-slate-50/60 focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-none focus-visible:ring-inset"
    >
      <TableCell className="max-w-96 px-4 py-3.5 whitespace-normal">
        <span className="font-semibold text-foreground">{article.title}</span>
      </TableCell>
      <TableCell className="px-4 py-3.5 text-slate-700">
        {article.category}
      </TableCell>
      <TableCell className="px-4 py-3.5 text-slate-700">
        {article.authorName ?? "Former member"}
      </TableCell>
      <TableCell className="px-4 py-3.5 whitespace-nowrap text-slate-700">
        {dates.date(article.updatedAt)}
      </TableCell>
      <TableCell className="px-4 py-3.5">
        <KbStatusBadge status={article.status} />
      </TableCell>
    </TableRow>
  );
}
