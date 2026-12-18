import "server-only";

import {
  KB_STATUSES,
  markdownExcerpt,
  type KbArticle,
  type KbArticleInput,
  type KbCategory,
  type KbCategoryInput,
  type KbArticleSummary,
  type KbStatus,
  type PortalArticle,
  type PortalArticleSummary,
  type PortalCategory,
} from "@/features/knowledge-base/knowledge-base";
import { getActorOrNull } from "@/features/team/services/team.service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/*
 * Staff reads and writes go through the signed-in user's client, so RLS
 * (supabase/schemas/policies/32_kb_articles.sql) decides what each role may do;
 * the checks here only turn a refusal into plain words first. The portal reads
 * published articles through kb_portal_articles / kb_portal_article, which
 * never return a draft.
 */

type DbError = { code?: string; message: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DB_ERROR_MESSAGES: Record<string, string> = {
  "23503": "That category no longer exists. Pick another one and try again.",
  "23505": "There's already a category with that name.",
  "23514": "One of the values isn't allowed. Check the article and try again.",
  "42501": "You don't have permission to make that change.",
  PGRST116: "That article no longer exists. Reload and try again.",
};

function dbError(error: DbError, fallback: string): Error {
  const friendly = error.code ? DB_ERROR_MESSAGES[error.code] : undefined;
  if (!friendly) {
    console.error("[kb] query failed:", error.code, error.message);
  }
  return new Error(friendly ?? fallback);
}

/** What the signed-in staff member may do with articles in this workspace. */
export type KbAccess = {
  userId: string;
  tenantId: string;
  canEdit: boolean;
  /** Workspace Admins and Managers: publish articles and manage categories. */
  canPublish: boolean;
};

/**
 * The caller's access, or null when they aren't staff of the workspace in the
 * URL. Agents write drafts; Workspace Admins and Managers also publish.
 */
export async function getKbAccess(slug: string): Promise<KbAccess | null> {
  const actor = await getActorOrNull();

  if (!actor || !actor.role || actor.tenantSlug !== slug) {
    return null;
  }

  const canPublish =
    actor.role === "Workspace Admin" || actor.role === "Manager";
  const canEdit = canPublish || actor.role === "Agent";

  if (!canEdit) return null;

  return {
    userId: actor.userId,
    tenantId: actor.tenantId,
    canEdit,
    canPublish,
  };
}

async function requireAccess(slug: string): Promise<KbAccess> {
  const access = await getKbAccess(slug);

  if (!access) {
    throw new Error("You don't have access to this workspace's articles.");
  }

  return access;
}

/** Names for user ids, for "by" lines. The ids come from rows RLS returned. */
async function userNames(ids: (string | null)[]): Promise<Map<string, string>> {
  const wanted = [...new Set(ids.filter((id): id is string => Boolean(id)))];

  if (wanted.length === 0) return new Map();

  const { data, error } = await createSupabaseAdminClient()
    .from("users")
    .select("id, full_name, email")
    .in("id", wanted);

  if (error) {
    console.error("[kb] author names failed:", error.message);
    return new Map();
  }

  return new Map(
    (data ?? []).map((user) => [
      user.id as string,
      ((user.full_name as string | null) || (user.email as string)) ?? "",
    ]),
  );
}

type ArticleRow = {
  id: string;
  title: string;
  category: string;
  status: string;
  body?: string;
  author_id: string | null;
  updated_by?: string | null;
  published_by?: string | null;
  created_at: string;
  updated_at: string;
  published_at: string | null;
};

const asStatus = (value: string): KbStatus =>
  (KB_STATUSES as readonly string[]).includes(value)
    ? (value as KbStatus)
    : "draft";

/* ── Staff ───────────────────────────────────────────────────────────── */

/** Every article in the workspace, drafts included, most recently changed first. */
export async function listKbArticles(
  slug: string,
): Promise<KbArticleSummary[]> {
  const access = await requireAccess(slug);
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("kb_articles")
    .select(
      "id, title, category, status, author_id, created_at, updated_at, published_at",
    )
    .eq("tenant_id", access.tenantId)
    .order("updated_at", { ascending: false })
    .limit(500)
    .returns<ArticleRow[]>();

  if (error) throw dbError(error, "Couldn't load the articles.");

  const rows = data ?? [];
  const names = await userNames(rows.map((row) => row.author_id));

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    category: row.category,
    status: asStatus(row.status),
    authorName: row.author_id ? (names.get(row.author_id) ?? null) : null,
    updatedAt: row.updated_at,
    publishedAt: row.published_at,
  }));
}

/** One article for the editor, or null when it doesn't exist here. */
export async function getKbArticle(
  slug: string,
  articleId: string,
): Promise<KbArticle | null> {
  if (!UUID.test(articleId)) return null;

  const access = await requireAccess(slug);
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("kb_articles")
    .select(
      "id, title, category, status, body, author_id, updated_by, published_by, created_at, updated_at, published_at",
    )
    .eq("tenant_id", access.tenantId)
    .eq("id", articleId)
    .maybeSingle<ArticleRow>();

  if (error) throw dbError(error, "Couldn't load the article.");
  if (!data) return null;

  const names = await userNames([
    data.author_id,
    data.updated_by ?? null,
    data.published_by ?? null,
  ]);
  const name = (id: string | null | undefined) =>
    id ? (names.get(id) ?? null) : null;

  return {
    id: data.id,
    title: data.title,
    category: data.category,
    status: asStatus(data.status),
    body: data.body ?? "",
    authorId: data.author_id,
    authorName: name(data.author_id),
    updatedByName: name(data.updated_by),
    publishedByName: name(data.published_by),
    createdAt: data.created_at,
    updatedAt: data.updated_at,
    publishedAt: data.published_at,
  };
}

function assertMayPublish(access: KbAccess, status: KbStatus) {
  if (status === "published" && !access.canPublish) {
    throw new Error("Only Workspace Admins and Managers can publish articles.");
  }
}

export async function createKbArticle(
  slug: string,
  input: KbArticleInput,
): Promise<string> {
  const access = await requireAccess(slug);
  assertMayPublish(access, input.status);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("kb_articles")
    .insert({
      tenant_id: access.tenantId,
      author_id: access.userId,
      title: input.title,
      category: input.category,
      body: input.body,
      status: input.status,
    })
    .select("id")
    .single<{ id: string }>();

  if (error) throw dbError(error, "Couldn't save the article. Try again.");

  return data.id;
}

export async function updateKbArticle(
  slug: string,
  articleId: string,
  input: KbArticleInput,
): Promise<void> {
  if (!UUID.test(articleId)) throw new Error("That article doesn't exist.");

  const access = await requireAccess(slug);
  assertMayPublish(access, input.status);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("kb_articles")
    .update({
      title: input.title,
      category: input.category,
      body: input.body,
      status: input.status,
    })
    .eq("tenant_id", access.tenantId)
    .eq("id", articleId)
    .select("id");

  if (error) throw dbError(error, "Couldn't save the article. Try again.");

  // RLS hides a published article from an agent's update instead of refusing.
  if (!data || data.length === 0) {
    throw new Error(
      access.canPublish
        ? "That article no longer exists. Reload and try again."
        : "Only Workspace Admins and Managers can change a published article.",
    );
  }
}

export async function deleteKbArticle(
  slug: string,
  articleId: string,
): Promise<void> {
  if (!UUID.test(articleId)) throw new Error("That article doesn't exist.");

  const access = await requireAccess(slug);
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("kb_articles")
    .delete()
    .eq("tenant_id", access.tenantId)
    .eq("id", articleId)
    .select("id");

  if (error) throw dbError(error, "Couldn't delete the article. Try again.");

  if (!data || data.length === 0) {
    throw new Error(
      access.canPublish
        ? "That article no longer exists. Reload and try again."
        : "Agents can delete only their own drafts.",
    );
  }
}

/* ── Categories ──────────────────────────────────────────────────────── */

async function requireManager(slug: string): Promise<KbAccess> {
  const access = await requireAccess(slug);

  if (!access.canPublish) {
    throw new Error(
      "Only Workspace Admins and Managers can manage categories.",
    );
  }

  return access;
}

type CategoryRow = {
  id: string;
  name: string;
  description: string;
  position: number;
};

/** The workspace's categories in display order, with how many articles each holds. */
export async function listKbCategories(slug: string): Promise<KbCategory[]> {
  const access = await requireAccess(slug);
  const supabase = await createSupabaseServerClient();

  const [categories, articles] = await Promise.all([
    supabase
      .from("kb_categories")
      .select("id, name, description, position")
      .eq("tenant_id", access.tenantId)
      .order("position")
      .order("name")
      .returns<CategoryRow[]>(),
    supabase
      .from("kb_articles")
      .select("category")
      .eq("tenant_id", access.tenantId)
      .limit(5000)
      .returns<{ category: string }[]>(),
  ]);

  if (categories.error) {
    throw dbError(categories.error, "Couldn't load the categories.");
  }
  if (articles.error) {
    throw dbError(articles.error, "Couldn't load the categories.");
  }

  const counts = new Map<string, number>();
  for (const { category } of articles.data ?? []) {
    counts.set(category, (counts.get(category) ?? 0) + 1);
  }

  return (categories.data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    position: row.position,
    articleCount: counts.get(row.name) ?? 0,
  }));
}

/** Adds a category at the end of the list. */
export async function createKbCategory(
  slug: string,
  input: KbCategoryInput,
): Promise<{ id: string; name: string }> {
  const access = await requireManager(slug);
  const supabase = await createSupabaseServerClient();

  const { data: last, error: lastError } = await supabase
    .from("kb_categories")
    .select("position")
    .eq("tenant_id", access.tenantId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle<{ position: number }>();

  if (lastError) throw dbError(lastError, "Couldn't add the category.");

  const { data, error } = await supabase
    .from("kb_categories")
    .insert({
      tenant_id: access.tenantId,
      name: input.name,
      description: input.description,
      position: (last?.position ?? -1) + 1,
    })
    .select("id, name")
    .single<{ id: string; name: string }>();

  if (error) throw dbError(error, "Couldn't add the category. Try again.");

  return data;
}

/** Renames or re-describes a category. Its articles follow the new name. */
export async function updateKbCategory(
  slug: string,
  categoryId: string,
  input: KbCategoryInput,
): Promise<void> {
  if (!UUID.test(categoryId)) throw new Error("That category doesn't exist.");

  const access = await requireManager(slug);
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("kb_categories")
    .update({ name: input.name, description: input.description })
    .eq("tenant_id", access.tenantId)
    .eq("id", categoryId)
    .select("id");

  if (error) throw dbError(error, "Couldn't save the category. Try again.");
  if (!data || data.length === 0) {
    throw new Error("That category no longer exists. Reload and try again.");
  }
}

/** Puts the categories in the given order. Ids not in the workspace are ignored. */
export async function reorderKbCategories(
  slug: string,
  categoryIds: string[],
): Promise<void> {
  const access = await requireManager(slug);
  const supabase = await createSupabaseServerClient();
  const ids = [...new Set(categoryIds.filter((id) => UUID.test(id)))];

  const results = await Promise.all(
    ids.map((id, position) =>
      supabase
        .from("kb_categories")
        .update({ position })
        .eq("tenant_id", access.tenantId)
        .eq("id", id),
    ),
  );
  const failed = results.find((result) => result.error)?.error;

  if (failed) throw dbError(failed, "Couldn't reorder the categories.");
}

/** Deletes an empty category. One that still holds articles is refused. */
export async function deleteKbCategory(
  slug: string,
  categoryId: string,
): Promise<void> {
  if (!UUID.test(categoryId)) throw new Error("That category doesn't exist.");

  const access = await requireManager(slug);
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("kb_categories")
    .delete()
    .eq("tenant_id", access.tenantId)
    .eq("id", categoryId)
    .select("id");

  if (error?.code === "23503") {
    throw new Error(
      "This category still has articles. Move them to another category first.",
    );
  }
  if (error) throw dbError(error, "Couldn't delete the category. Try again.");
  if (!data || data.length === 0) {
    throw new Error("That category no longer exists. Reload and try again.");
  }
}

/* ── Portal ──────────────────────────────────────────────────────────── */

type PortalRow = {
  id: string;
  title: string;
  category: string;
  preview?: string;
  body?: string;
  published_at: string | null;
  updated_at: string;
};

/**
 * Published articles of a workspace, newest first, or the best matches for
 * `query`. Works signed out: the help center is public.
 */
export async function listPortalArticles(
  tenantId: string,
  { query, limit = 100 }: { query?: string; limit?: number } = {},
): Promise<PortalArticleSummary[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("kb_portal_articles", {
    p_tenant_id: tenantId,
    p_query: query?.trim() || null,
    p_limit: limit,
  });

  if (error) {
    console.error("[kb] portal articles failed:", error.code, error.message);
    throw new Error("Couldn't load the help articles.");
  }

  return ((data ?? []) as PortalRow[]).map((row) => ({
    id: row.id,
    title: row.title,
    category: row.category,
    excerpt: markdownExcerpt(row.preview ?? ""),
    searchText: markdownExcerpt(row.preview ?? "", 2000),
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
  }));
}

/**
 * Search for the portal assistant: the best matches with the start of each
 * body, so the model can answer from them.
 */
export async function searchPortalArticles(
  tenantId: string,
  query: string,
  limit = 3,
): Promise<(PortalArticleSummary & { text: string })[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("kb_portal_articles", {
    p_tenant_id: tenantId,
    p_query: query,
    p_limit: limit,
  });

  if (error) {
    console.error("[kb] portal search failed:", error.code, error.message);
    throw new Error("Couldn't search the help articles.");
  }

  return ((data ?? []) as PortalRow[]).map((row) => ({
    id: row.id,
    title: row.title,
    category: row.category,
    excerpt: markdownExcerpt(row.preview ?? ""),
    searchText: "",
    text: row.preview ?? "",
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
  }));
}

/** One published article, or null for a draft or another workspace's. */
export async function getPortalArticle(
  tenantId: string,
  articleId: string,
): Promise<PortalArticle | null> {
  if (!UUID.test(articleId)) return null;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("kb_portal_article", {
    p_tenant_id: tenantId,
    p_article_id: articleId,
  });

  if (error) {
    console.error("[kb] portal article failed:", error.code, error.message);
    throw new Error("Couldn't load the article.");
  }

  const row = ((data ?? []) as PortalRow[])[0];

  return row
    ? {
        id: row.id,
        title: row.title,
        category: row.category,
        body: row.body ?? "",
        publishedAt: row.published_at,
        updatedAt: row.updated_at,
      }
    : null;
}

/**
 * The help center's categories in the workspace's order: those with at least
 * one published article.
 */
export async function listPortalCategories(
  tenantId: string,
): Promise<PortalCategory[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("kb_portal_categories", {
    p_tenant_id: tenantId,
  });

  if (error) {
    console.error("[kb] portal categories failed:", error.code, error.message);
    return [];
  }

  return ((data ?? []) as PortalCategory[]).map((row) => ({
    name: row.name,
    description: row.description,
  }));
}
