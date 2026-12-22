import type { Metadata } from "next";

import { isChatbotEnabled } from "@/features/chatbot/providers";
import {
  listPortalArticles,
  listPortalCategories,
} from "@/features/knowledge-base/services/kb.service";
import { PortalHelpSearch } from "@/features/portal/components/portal-help-search";
import { PORTAL_ROUTES, portalPath } from "@/features/portal/portal";
import {
  getPortalIdentity,
  getPortalTenant,
} from "@/features/portal/services/portal.service";

export const metadata: Metadata = {
  title: "Help center",
};

/**
 * The page supplies the tenant's name -- which one topic is named after -- the
 * workspace's published articles, and the paths the topics and the request
 * form live at; the search box, topics, articles and popular questions are in
 * PortalHelpSearch (each article opens at ./articles/[articleId]), and each topic's questions
 * are on its own page (./[topic]).
 */
export default async function PortalHelpPage({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await params;
  const [tenant, identity] = await Promise.all([
    getPortalTenant(tenantSlug),
    getPortalIdentity(tenantSlug),
  ]);
  // Same condition as the layout's: the chat is only on the page then.
  const chatEnabled = identity !== null && isChatbotEnabled();
  // A failed lookup leaves the built-in topics, which still help.
  const [articles, categories] = tenant
    ? await Promise.all([
        listPortalArticles(tenant.id).catch(() => []),
        listPortalCategories(tenant.id),
      ])
    : [[], []];

  return (
    <div className="mx-auto w-full max-w-7xl md:px-6">
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-xs font-semibold tracking-[0.08em] text-brand-ink uppercase">
          Help center
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          How can we help?
        </h1>
        <p className="mt-2 text-sm leading-[1.6] text-muted-foreground">
          Search our articles or browse by topic. If nothing fits, our team is a
          request away.
        </p>
      </div>

      <PortalHelpSearch
        productName={tenant?.name ?? "the product"}
        helpPath={portalPath(tenantSlug, PORTAL_ROUTES.HELP)}
        newRequest={portalPath(tenantSlug, PORTAL_ROUTES.NEW_REQUEST)}
        articles={articles}
        categories={categories}
        chatEnabled={chatEnabled}
      />
    </div>
  );
}
