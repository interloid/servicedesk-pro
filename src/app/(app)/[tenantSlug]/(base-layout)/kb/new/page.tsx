import { notFound } from "next/navigation";

import { KbArticleEditor } from "@/features/knowledge-base/components/kb-article-editor";
import {
  getKbAccess,
  listKbCategories,
} from "@/features/knowledge-base/services/kb.service";

export const metadata = {
  title: "Create article",
};

export default async function NewKbArticlePage({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await params;
  const access = await getKbAccess(tenantSlug);

  if (!access) notFound();

  const categories = await listKbCategories(tenantSlug);

  return (
    <KbArticleEditor
      tenant={tenantSlug}
      article={null}
      categories={categories.map((c) => c.name)}
      canPublish={access.canPublish}
      currentUserId={access.userId}
    />
  );
}
