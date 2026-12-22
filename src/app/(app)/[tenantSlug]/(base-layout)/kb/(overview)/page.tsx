import { notFound } from "next/navigation";

import { KbArticlesPage } from "@/features/knowledge-base/components/kb-articles-page";
import {
  getKbAccess,
  listKbArticles,
  listKbCategories,
} from "@/features/knowledge-base/services/kb.service";
import { PORTAL_ROUTES, portalPath } from "@/features/portal/portal";

export const metadata = {
  title: "Knowledge base",
  description: "Help articles for the customer portal",
};

export default async function KnowledgeBasePage({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await params;
  const access = await getKbAccess(tenantSlug);

  if (!access) notFound();

  const [articles, categories] = await Promise.all([
    listKbArticles(tenantSlug),
    listKbCategories(tenantSlug),
  ]);

  return (
    <KbArticlesPage
      tenant={tenantSlug}
      articles={articles}
      categories={categories}
      canPublish={access.canPublish}
      portalHelpPath={portalPath(tenantSlug, PORTAL_ROUTES.HELP)}
    />
  );
}
