/**
 * One wording standard for what people read: American spelling, "Sign in"
 * (never "Log in"), and "workspace" (never "tenant"). Scans the string
 * literals and JSX text under src -- not comments, identifiers or status
 * values such as the 'cancelled' subscription status, which are data.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..");

const RULES: { pattern: RegExp; use: string }[] = [
  { pattern: /\bcancell(ed|ing)\b/i, use: "canceled / canceling" },
  { pattern: /\bcolour/i, use: "color" },
  { pattern: /\bcentr(e|es|ed)\b/i, use: "center" },
  { pattern: /\borganis/i, use: "organization / organize" },
  { pattern: /\bauthoris/i, use: "authorize / authorization" },
  {
    pattern:
      /\b(recognis|summaris|normalis|optimis|apologis|customis|prioritis|personalis|finalis|utilis)/i,
    use: "-ize",
  },
  { pattern: /\b(behaviour|favourite|neighbour|honour)/i, use: "-or" },
  { pattern: /\blabell(ed|ing)\b/i, use: "labeled / labeling" },
  { pattern: /\bcatalogue\b/i, use: "catalog" },
  { pattern: /\b[Ll]og(ged)? ?(in|out)\b(?![-_])/, use: "Sign in / Sign out" },
  { pattern: /\btenants?\b/i, use: "workspace" },
];

/**
 * Text that is right as it is, by file: a customer's own words in sample
 * tickets, search keywords people may type, error text matched as Supabase
 * sends it, and the architecture terms on the marketing pages.
 */
const ALLOWED: { file: string; text: RegExp }[] = [
  // Sample tickets and placeholders, in the customer's voice.
  { file: "components/marketing/hero-preview.tsx", text: /SSO login loops/ },
  {
    file: "features/auth/components/auth-showcase.tsx",
    text: /SSO login loops/,
  },
  {
    file: "features/branding/components/branding-editor.tsx",
    text: /^\s*(Login not working|I'm unable to login to my account\.|e\.g\. Can&apos;t log in after SSO switch)\s*$/,
  },
  {
    file: "features/portal/components/portal-new-request-form.tsx",
    text: /^e\.g\. Can't log in after SSO switch$/,
  },
  // What people may type into the help search.
  {
    file: "features/portal/help-topics.ts",
    text: /\blogin log in signin sign in\b/,
  },
  // Supabase's own error text.
  {
    file: "features/auth/services/auth.service.ts",
    text: /^Invalid login credentials$/,
  },
  {
    file: "features/portal/services/portal.service.ts",
    text: /^recent login$/,
  },
  // "Multi-tenant" is the name of the architecture the marketing pages describe.
  {
    file: "app/case-study/page.tsx",
    text: /\b(multi-tenant|cross-tenant|tenant-consistent)\b/,
  },
  { file: "app/page.tsx", text: /^Multi-tenant help desk$/ },
  {
    file: "components/marketing/site-footer.tsx",
    text: /\bmulti-tenant help desk\b/,
  },
];

/** UI text: has a space or a capital letter. One lowercase word is a value. */
function looksLikeText(text: string): boolean {
  return /\s/.test(text.trim()) || /[A-Z]/.test(text);
}

/** Strings that are never shown: modules, classes, logs, keys and types. */
function isCode(node: ts.Node): boolean {
  const parent = node.parent;
  if (!parent) return false;
  if (
    ts.isImportDeclaration(parent) ||
    ts.isExportDeclaration(parent) ||
    ts.isExternalModuleReference(parent) ||
    ts.isLiteralTypeNode(parent) ||
    (ts.isPropertyAssignment(parent) && parent.name === node) ||
    ts.isElementAccessExpression(parent) ||
    ts.isCaseClause(parent) ||
    // status === "CANCELLED" compares a value.
    (ts.isBinaryExpression(parent) &&
      /^[!=]==?$/.test(parent.operatorToken.getText()))
  ) {
    return true;
  }
  if (ts.isJsxAttribute(parent) && parent.name.getText() === "className") {
    return true;
  }
  // console.error("[billing] tenant lookup failed", …) is for the logs.
  for (let n: ts.Node | undefined = parent; n; n = n.parent) {
    if (
      ts.isCallExpression(n) &&
      /^console\.\w+$/.test(n.expression.getText())
    ) {
      return true;
    }
    if (ts.isStatement(n)) break;
  }
  return false;
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    if (!/\.tsx?$/.test(name) || /\.(test|d)\.tsx?$/.test(name)) return [];
    if (name === "database.types.ts" || name === "wording.test.ts") return [];
    return [path];
  });
}

function texts(path: string): { text: string; line: number }[] {
  const source = ts.createSourceFile(
    path,
    readFileSync(path, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const found: { text: string; line: number }[] = [];
  const visit = (node: ts.Node) => {
    let text: string | null = null;
    if (ts.isJsxText(node)) text = node.text;
    else if (
      (ts.isStringLiteral(node) ||
        ts.isNoSubstitutionTemplateLiteral(node) ||
        ts.isTemplateHead(node) ||
        ts.isTemplateMiddle(node) ||
        ts.isTemplateTail(node)) &&
      !isCode(
        ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)
          ? node
          : node.parent,
      )
    ) {
      text = node.text;
    }
    // "[billing] lookup failed: …" is a log line.
    if (text && looksLikeText(text) && !/^\[[\w-]+\]/.test(text)) {
      const line =
        source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
      found.push({ text, line });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

describe("UI wording", () => {
  it("uses one spelling, Sign in, and workspace", () => {
    const problems: string[] = [];
    for (const path of sourceFiles(ROOT)) {
      const file = relative(ROOT, path);
      for (const { text, line } of texts(path)) {
        for (const { pattern, use } of RULES) {
          if (!pattern.test(text)) continue;
          if (ALLOWED.some((a) => file.includes(a.file) && a.text.test(text))) {
            continue;
          }
          problems.push(
            `${file}:${line} "${text.trim().slice(0, 90)}" -> ${use}`,
          );
        }
      }
    }
    expect(problems).toEqual([]);
  });
});
