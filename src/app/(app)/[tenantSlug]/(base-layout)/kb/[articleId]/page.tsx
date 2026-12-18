import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { KbArticleEditor } from "@/features/knowledge-base/components/kb-article-editor";
import {
  getKbAccess,
  getKbArticle,
  listKbCategories,
} from "@/features/knowledge-base/services/kb.service";

type PageProps = {
  params: Promise<{ tenantSlug: string; articleId: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { tenantSlug, articleId } = await params;
  const article = (await getKbAccess(tenantSlug))
    ? await getKbArticle(tenantSlug, articleId).catch(() => null)
    : null;

  return { title: article ? article.title : "Article" };
}

export default async function KbArticlePage({ params }: PageProps) {
  const { tenantSlug, articleId } = await params;
  const access = await getKbAccess(tenantSlug);

  if (!access) notFound();

  const [article, categories] = await Promise.all([
    getKbArticle(tenantSlug, articleId),
    listKbCategories(tenantSlug),
  ]);

  if (!article) notFound();

  return (
    <KbArticleEditor
      // A fresh editor per article, so saved values reset the form state.
      key={`${article.id}:${article.updatedAt}`}
      tenant={tenantSlug}
      article={article}
      categories={categories.map((c) => c.name)}
      canPublish={access.canPublish}
      currentUserId={access.userId}
    />
  );
}
