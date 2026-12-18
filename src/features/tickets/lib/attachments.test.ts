import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TICKET_ATTACHMENT_TYPES } from "./attachments";

/**
 * The quoted types in the ticket-attachments bucket's allowed_mime_types: the
 * only ARRAY[...] list in each file (the other buckets use '{...}' literals).
 */
function bucketTypes(sql: string): string[] {
  const block = sql.match(/ARRAY\[([\s\S]*?)\]/);
  if (!block) throw new Error("ticket-attachments bucket not found");
  return [...block[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

describe("ticket-attachments bucket", () => {
  const appTypes = [...new Set(Object.values(TICKET_ATTACHMENT_TYPES))].sort();

  it.each([
    "supabase/schemas/storage/buckets.sql",
    "supabase/migrations/20261216180100_private_bucket_mime_types.sql",
  ])("%s allows exactly the types the app stores", (path) => {
    const sql = readFileSync(join(process.cwd(), path), "utf8");
    expect(bucketTypes(sql).sort()).toEqual(appTypes);
  });
});
