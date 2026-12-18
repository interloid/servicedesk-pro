import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  KB_CATEGORY_DESCRIPTION_MAX,
  KB_DEFAULT_CATEGORIES,
  KB_TITLE_MAX,
  checkKbArticle,
  checkKbCategory,
  markdownExcerpt,
} from "@/features/knowledge-base/knowledge-base";

describe("checkKbArticle", () => {
  const base = {
    title: "Resetting your password",
    category: "Account",
    body: "Use **Forgot password**.",
    status: "draft",
  };

  it("trims the title and category", () => {
    const result = checkKbArticle({
      ...base,
      title: "  Hi  ",
      category: " Account ",
    });

    expect(result).toEqual({ ok: true, value: { ...base, title: "Hi" } });
  });

  it("needs a category", () => {
    expect(checkKbArticle({ ...base, category: " " })).toEqual({
      ok: false,
      error: "Pick a category.",
    });
  });

  it("needs a title", () => {
    expect(checkKbArticle({ ...base, title: "  " })).toEqual({
      ok: false,
      error: "Give the article a title.",
    });
  });

  it("caps the title", () => {
    expect(
      checkKbArticle({ ...base, title: "x".repeat(KB_TITLE_MAX + 1) }).ok,
    ).toBe(false);
  });

  it("won't publish an empty article, but saves an empty draft", () => {
    expect(checkKbArticle({ ...base, body: " ", status: "published" })).toEqual(
      { ok: false, error: "Write the article before publishing it." },
    );
    expect(checkKbArticle({ ...base, body: "" }).ok).toBe(true);
  });

  it("rejects an unknown status", () => {
    expect(checkKbArticle({ ...base, status: "archived" }).ok).toBe(false);
  });
});

describe("markdownExcerpt", () => {
  it("drops the Markdown syntax", () => {
    expect(
      markdownExcerpt(
        "## Steps\n\n1. Open **Settings**\n- See [the guide](https://x.io)\n\n```\ncode\n```",
      ),
    ).toBe("Steps Open Settings See the guide");
  });

  it("cuts at a word boundary", () => {
    const text = "word ".repeat(100);

    expect(markdownExcerpt(text, 23)).toBe("word word word word…");
  });
});

describe("checkKbCategory", () => {
  it("trims, and defaults the description", () => {
    expect(checkKbCategory({ name: "  Shipping " })).toEqual({
      ok: true,
      value: { name: "Shipping", description: "" },
    });
  });

  it("needs a name and caps the description", () => {
    expect(checkKbCategory({ name: " " })).toEqual({
      ok: false,
      error: "Give the category a name.",
    });
    expect(
      checkKbCategory({
        name: "Shipping",
        description: "x".repeat(KB_CATEGORY_DESCRIPTION_MAX + 1),
      }).ok,
    ).toBe(false);
  });
});

describe("KB_DEFAULT_CATEGORIES", () => {
  it("matches the categories the database gives a new workspace", () => {
    const sql = readFileSync(
      join(process.cwd(), "supabase/schemas/functions/45_kb_categories.sql"),
      "utf8",
    );
    const seeded = [...sql.matchAll(/\(p_tenant_id, '([^']+)'/g)].map(
      (match) => match[1],
    );

    expect(seeded).toEqual([...KB_DEFAULT_CATEGORIES]);
  });
});
