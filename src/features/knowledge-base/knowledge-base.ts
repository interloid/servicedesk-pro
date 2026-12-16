import { z } from "zod";

/**
 * Knowledge base articles: types, limits and the input check shared by the
 * staff editor, the server actions and the tests. The limits match the
 * constraints on public.kb_articles and public.kb_categories
 * (supabase/schemas/tables/33_kb_articles.sql, 34_kb_categories.sql).
 */

export const KB_TITLE_MAX = 160;
export const KB_CATEGORY_MAX = 60;
export const KB_BODY_MAX = 50_000;
export const KB_CATEGORY_DESCRIPTION_MAX = 240;

/**
 * The categories every workspace starts with, in order. Mirrors
 * kb_seed_default_categories (supabase/schemas/functions/45_kb_categories.sql);
 * after that, each workspace manages its own list.
 */
export const KB_DEFAULT_CATEGORIES = [
  "Getting started",
  "Account",
  "Your requests",
  "Billing and payments",
  "Troubleshooting",
  "Policies",
  "General",
] as const;

/** One of a workspace's categories, as the staff manage them. */
export type KbCategory = {
  id: string;
  name: string;
  description: string;
  position: number;
  /** Articles in it, drafts included. A category in use can't be deleted. */
  articleCount: number;
};

/** A category of the portal help center: one with published articles. */
export type PortalCategory = {
  name: string;
  description: string;
};

export const kbCategoryInput = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Give the category a name.")
    .max(KB_CATEGORY_MAX, `Keep the name under ${KB_CATEGORY_MAX} characters.`),
  description: z
    .string()
    .trim()
    .max(
      KB_CATEGORY_DESCRIPTION_MAX,
      `Keep the description under ${KB_CATEGORY_DESCRIPTION_MAX} characters.`,
    )
    .default(""),
});

export type KbCategoryInput = z.infer<typeof kbCategoryInput>;

/** Checks a category before it is saved: the cleaned input, or the first problem. */
export function checkKbCategory(
  input: unknown,
): { ok: true; value: KbCategoryInput } | { ok: false; error: string } {
  const parsed = kbCategoryInput.safeParse(input);

  return parsed.success
    ? { ok: true, value: parsed.data }
    : {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Check the category.",
      };
}

export const KB_STATUSES = ["draft", "published"] as const;
export type KbStatus = (typeof KB_STATUSES)[number];

export const KB_STATUS_LABEL: Record<KbStatus, string> = {
  draft: "Draft",
  published: "Published",
};

/** One row of the staff list. */
export type KbArticleSummary = {
  id: string;
  title: string;
  category: string;
  status: KbStatus;
  authorName: string | null;
  updatedAt: string;
  publishedAt: string | null;
};

/** An article open in the staff editor. */
export type KbArticle = KbArticleSummary & {
  body: string;
  authorId: string | null;
  updatedByName: string | null;
  publishedByName: string | null;
  createdAt: string;
};

/** A published article as the portal sees it. */
export type PortalArticleSummary = {
  id: string;
  title: string;
  category: string;
  /** The start of the body, as plain text. */
  excerpt: string;
  /** More of the start of the body as plain text, for the search box. */
  searchText: string;
  publishedAt: string | null;
  updatedAt: string;
};

export type PortalArticle = {
  id: string;
  title: string;
  category: string;
  body: string;
  publishedAt: string | null;
  updatedAt: string;
};

export const kbArticleInput = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Give the article a title.")
    .max(KB_TITLE_MAX, `Keep the title under ${KB_TITLE_MAX} characters.`),
  category: z
    .string()
    .trim()
    .min(1, "Pick a category.")
    .max(
      KB_CATEGORY_MAX,
      `Keep the category under ${KB_CATEGORY_MAX} characters.`,
    ),
  body: z
    .string()
    .max(KB_BODY_MAX, `Keep the article under ${KB_BODY_MAX} characters.`),
  status: z.enum(KB_STATUSES),
});

export type KbArticleInput = z.infer<typeof kbArticleInput>;

/**
 * Checks an article before it is saved. A published article needs a body;
 * returns the first problem in plain words, or the cleaned input.
 */
export function checkKbArticle(
  input: unknown,
): { ok: true; value: KbArticleInput } | { ok: false; error: string } {
  const parsed = kbArticleInput.safeParse(input);

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Check the article.",
    };
  }

  if (parsed.data.status === "published" && !parsed.data.body.trim()) {
    return { ok: false, error: "Write the article before publishing it." };
  }

  return { ok: true, value: parsed.data };
}

/**
 * Markdown to a short plain-text excerpt: enough of the opening to say what
 * an article is about, with no syntax showing.
 */
export function markdownExcerpt(markdown: string, max = 180): string {
  const text = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+[.)])\s+/gm, "")
    .replace(/[*_~]{1,3}([^*_~]+)[*_~]{1,3}/g, "$1")
    .replace(/\|/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (text.length <= max) return text;

  const cut = text.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");

  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/** Path of a published article in a workspace's portal. */
export const portalArticlePath = (helpPath: string, articleId: string) =>
  `${helpPath}/articles/${articleId}`;
