import "server-only";

import { z } from "zod";

import { clip, day, invalidInput, ok } from "@/features/chatbot/tools/helpers";
import type { ChatTool } from "@/features/chatbot/tools/types";
import { portalArticlePath } from "@/features/knowledge-base/knowledge-base";
import { searchPortalArticles } from "@/features/knowledge-base/services/kb.service";
import { PORTAL_ROUTES, portalPath } from "@/features/portal/portal";

export const searchArticlesInput = z.object({
  query: z.string().trim().min(2).max(200),
});

/** Articles per search, and how much of each goes back to the model. */
const MAX_RESULTS = 3;
const MAX_TEXT = 1500;

/**
 * Searches the workspace's published knowledge base articles. Read-only, and
 * published-only: the search runs through kb_portal_articles, which never
 * returns a draft, scoped to the session's workspace (never the model's input).
 */
export const searchHelpArticles: ChatTool = {
  name: "search_help_articles",
  description:
    "Search this workspace's published help articles (its knowledge base) and return the best matches, each with its title, category, a url and the start of its text. " +
    'Use it for how-to and troubleshooting questions about the product or service ("how do I export my data?", "why can\'t I sign in?") before raising a request, and answer from what it returns. ' +
    "query is a few keywords from the customer's question. If nothing matches, say there's no article on it.",
  inputSchema: {
    type: "object",
    properties: {
      query: {
        type: "string",
        description: 'Keywords to search for, e.g. "reset password".',
      },
    },
    required: ["query"],
    additionalProperties: false,
  },
  async execute(ctx, input) {
    const parsed = searchArticlesInput.safeParse(input);

    if (!parsed.success) {
      return invalidInput(parsed.error);
    }

    const results = await searchPortalArticles(
      ctx.identity.tenant.id,
      parsed.data.query,
      MAX_RESULTS,
    );
    const helpPath = portalPath(ctx.slug, PORTAL_ROUTES.HELP);

    return ok({
      total: results.length,
      articles: results.map((article) => ({
        title: article.title,
        category: article.category,
        updated: day(article.updatedAt),
        url: portalArticlePath(helpPath, article.id),
        text: clip(article.text, MAX_TEXT),
      })),
    });
  },
};
