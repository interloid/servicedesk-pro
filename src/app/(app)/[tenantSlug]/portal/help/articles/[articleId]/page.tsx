import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";

import { isChatbotEnabled } from "@/features/chatbot/providers";
import { ArticleMarkdown } from "@/features/knowledge-base/components/article-markdown";
import { portalArticlePath } from "@/features/knowledge-base/knowledge-base";
import {
  getPortalArticle,
  listPortalArticles,
} from "@/features/knowledge-base/services/kb.service";
import { StillNeedHelp } from "@/features/portal/components/portal-help-search";
import { PORTAL_ROUTES, portalPath } from "@/features/portal/portal";
import {
  getPortalIdentity,
  getPortalTenant,
} from "@/features/portal/services/portal.service";
import { createDateFormatter } from "@/lib/datetime";

type PageProps = {
  params: Promise<{ tenantSlug: string; articleId: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { tenantSlug, articleId } = await params;
  const tenant = await getPortalTenant(tenantSlug);
  const article = tenant
    ? await getPortalArticle(tenant.id, articleId).catch(() => null)
    : null;

  return {
    title: article ? `${article.title} · Help center` : "Help center",
  };
}

/**
 * One published knowledge base article, with the way to the team and other
 * articles in the same category. A draft, or another workspace's article, is
 * a 404: kb_portal_article returns nothing for either.
 */
export default async function PortalArticlePage({ params }: PageProps) {
  const { tenantSlug, articleId } = await params;
  const [tenant, identity] = await Promise.all([
    getPortalTenant(tenantSlug),
    getPortalIdentity(tenantSlug),
  ]);

  if (!tenant) notFound();

  const article = await getPortalArticle(tenant.id, articleId);

  if (!article) notFound();

  const related = (await listPortalArticles(tenant.id).catch(() => []))
    .filter((a) => a.category === article.category && a.id !== article.id)
    .slice(0, 6);

  // Same condition as the layout's: the chat is only on the page then.
  const chatEnabled = identity !== null && isChatbotEnabled();
  const helpPath = portalPath(tenantSlug, PORTAL_ROUTES.HELP);
  const newRequest = `${portalPath(tenantSlug, PORTAL_ROUTES.NEW_REQUEST)}?subject=${encodeURIComponent(
    `Question about "${article.title}"`,
  )}`;
  const dates = createDateFormatter(tenant.dateSettings);

  return (
    <div className="mx-auto w-full max-w-7xl md:px-6">
      <nav aria-label="Breadcrumb">
        <ol className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <li>
            <Link
              href={helpPath}
              className="font-medium text-muted-foreground hover:text-brand-accent"
            >
              Help center
            </Link>
          </li>
          <li aria-hidden>
            <ChevronRight className="size-3.5" />
          </li>
          <li className="truncate font-medium text-muted-foreground">
            {article.category}
          </li>
        </ol>
      </nav>

      <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <article className="min-w-0 rounded-xl border bg-card px-5 py-6 sm:px-8 sm:py-8">
          <header className="border-b pb-5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-[1.75rem]">
              {article.title}
            </h1>
            <p className="mt-2 text-xs text-muted-foreground">
              Updated {dates.dateLong(article.updatedAt)}
            </p>
          </header>
          <ArticleMarkdown className="mt-6">{article.body}</ArticleMarkdown>
        </article>

        <div className="flex flex-col gap-4">
          <StillNeedHelp newRequest={newRequest} chatEnabled={chatEnabled} />

          {related.length > 0 ? (
            <nav
              aria-label={`More in ${article.category}`}
              className="overflow-hidden rounded-xl border bg-card"
            >
              <h2 className="border-b px-5 py-3 text-sm font-semibold text-foreground">
                More in {article.category}
              </h2>
              <ul className="divide-y">
                {related.map((other) => (
                  <li key={other.id}>
                    <Link
                      href={portalArticlePath(helpPath, other.id)}
                      className="group flex items-center gap-3 px-5 py-3 text-foreground transition-colors hover:bg-muted/40 hover:text-foreground"
                    >
                      <span className="min-w-0 flex-1 text-sm font-medium">
                        {other.title}
                      </span>
                      <ChevronRight
                        aria-hidden
                        className="size-4 shrink-0 text-muted-foreground/70 transition-transform group-hover:translate-x-0.5"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
        </div>
      </div>
    </div>
  );
}
