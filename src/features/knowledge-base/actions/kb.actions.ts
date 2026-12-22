"use server";

import { revalidatePath } from "next/cache";

import {
  checkKbArticle,
  checkKbCategory,
} from "@/features/knowledge-base/knowledge-base";
import {
  createKbArticle,
  createKbCategory,
  deleteKbArticle,
  deleteKbCategory,
  reorderKbCategories,
  updateKbArticle,
  updateKbCategory,
} from "@/features/knowledge-base/services/kb.service";
import { userErrorMessage } from "@/lib/user-error";

type Result<T = null> =
  { success: true; data: T } | { success: false; error: string };

const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/** The staff list and the portal both show articles: refresh both. */
function revalidate(slug: string) {
  revalidatePath(`/${slug}/kb`, "layout");
  revalidatePath(`/${slug}/portal/help`, "layout");
}

export async function createKbArticleAction(
  slug: string,
  input: unknown,
): Promise<Result<{ id: string }>> {
  if (typeof slug !== "string" || !SLUG.test(slug)) {
    return { success: false, error: "Invalid request." };
  }

  const checked = checkKbArticle(input);
  if (!checked.ok) return { success: false, error: checked.error };

  try {
    const id = await createKbArticle(slug, checked.value);
    revalidate(slug);
    return { success: true, data: { id } };
  } catch (error) {
    return {
      success: false,
      error: userErrorMessage(error, "Couldn't save the article. Try again."),
    };
  }
}

export async function updateKbArticleAction(
  slug: string,
  articleId: string,
  input: unknown,
): Promise<Result> {
  if (
    typeof slug !== "string" ||
    !SLUG.test(slug) ||
    typeof articleId !== "string"
  ) {
    return { success: false, error: "Invalid request." };
  }

  const checked = checkKbArticle(input);
  if (!checked.ok) return { success: false, error: checked.error };

  try {
    await updateKbArticle(slug, articleId, checked.value);
    revalidate(slug);
    return { success: true, data: null };
  } catch (error) {
    return {
      success: false,
      error: userErrorMessage(error, "Couldn't save the article. Try again."),
    };
  }
}

export async function deleteKbArticleAction(
  slug: string,
  articleId: string,
): Promise<Result> {
  if (
    typeof slug !== "string" ||
    !SLUG.test(slug) ||
    typeof articleId !== "string"
  ) {
    return { success: false, error: "Invalid request." };
  }

  try {
    await deleteKbArticle(slug, articleId);
    revalidate(slug);
    return { success: true, data: null };
  } catch (error) {
    return {
      success: false,
      error: userErrorMessage(error, "Couldn't delete the article. Try again."),
    };
  }
}

/* ── Categories ──────────────────────────────────────────────────────── */

const validSlug = (slug: unknown): slug is string =>
  typeof slug === "string" && SLUG.test(slug);

export async function createKbCategoryAction(
  slug: string,
  input: unknown,
): Promise<Result<{ id: string; name: string }>> {
  if (!validSlug(slug)) return { success: false, error: "Invalid request." };

  const checked = checkKbCategory(input);
  if (!checked.ok) return { success: false, error: checked.error };

  try {
    const data = await createKbCategory(slug, checked.value);
    revalidate(slug);
    return { success: true, data };
  } catch (error) {
    return {
      success: false,
      error: userErrorMessage(error, "Couldn't add the category. Try again."),
    };
  }
}

export async function updateKbCategoryAction(
  slug: string,
  categoryId: string,
  input: unknown,
): Promise<Result> {
  if (!validSlug(slug) || typeof categoryId !== "string") {
    return { success: false, error: "Invalid request." };
  }

  const checked = checkKbCategory(input);
  if (!checked.ok) return { success: false, error: checked.error };

  try {
    await updateKbCategory(slug, categoryId, checked.value);
    revalidate(slug);
    return { success: true, data: null };
  } catch (error) {
    return {
      success: false,
      error: userErrorMessage(error, "Couldn't save the category. Try again."),
    };
  }
}

export async function reorderKbCategoriesAction(
  slug: string,
  categoryIds: unknown,
): Promise<Result> {
  if (
    !validSlug(slug) ||
    !Array.isArray(categoryIds) ||
    categoryIds.length > 200 ||
    !categoryIds.every((id) => typeof id === "string")
  ) {
    return { success: false, error: "Invalid request." };
  }

  try {
    await reorderKbCategories(slug, categoryIds);
    revalidate(slug);
    return { success: true, data: null };
  } catch (error) {
    return {
      success: false,
      error: userErrorMessage(error, "Couldn't reorder the categories."),
    };
  }
}

export async function deleteKbCategoryAction(
  slug: string,
  categoryId: string,
): Promise<Result> {
  if (!validSlug(slug) || typeof categoryId !== "string") {
    return { success: false, error: "Invalid request." };
  }

  try {
    await deleteKbCategory(slug, categoryId);
    revalidate(slug);
    return { success: true, data: null };
  } catch (error) {
    return {
      success: false,
      error: userErrorMessage(
        error,
        "Couldn't delete the category. Try again.",
      ),
    };
  }
}
