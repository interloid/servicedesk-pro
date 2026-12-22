#!/usr/bin/env node
/**
 * Builds and releases this commit on a Heroku app, for the Deploy workflow.
 *
 *   node scripts/ci/heroku-deploy.mjs
 *
 * Packs the checked-out commit with `git archive` (tracked files only, so no
 * .env or build output from the runner), uploads it as a Heroku source, starts
 * a build, streams the build log here, then waits for the release and for the
 * app to answer. Heroku builds with the app's config vars, which
 * `sync-env.mjs heroku` has just written, so the NEXT_PUBLIC_ values compiled
 * into the bundle are this environment's.
 *
 * Inputs (environment): HEROKU_API_KEY, HEROKU_APP_NAME, GITHUB_SHA, and
 * optionally GITHUB_OUTPUT (gets `url=` the app's address) and
 * NEXT_PUBLIC_SITE_URL (the address reported instead of the herokuapp.com one).
 */
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { appPath, heroku } from "./heroku-api.mjs";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Polls `read` until `done(value)`, or throws after `timeoutMs`. */
export async function waitFor(read, done, { timeoutMs, intervalMs, what }) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await read();
    if (done(value)) return value;
    if (Date.now() > deadline) {
      throw new Error(`Timed out waiting for ${what}.`);
    }
    await sleep(intervalMs);
  }
}

function packSource(sha) {
  const dir = mkdtempSync(join(process.env.RUNNER_TEMP || tmpdir(), "src-"));
  const file = join(dir, "source.tar.gz");
  execFileSync("git", ["archive", "--format=tar.gz", "-o", file, sha]);
  return { dir, file };
}

async function upload(file) {
  const { source_blob: blob } = await heroku("POST", "/sources");
  // A pre-signed S3 URL: no auth header, and no Content-Type, or the
  // signature doesn't match.
  const res = await fetch(blob.put_url, {
    method: "PUT",
    body: readFileSync(file),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`Source upload failed: ${res.status}`);
  return blob.get_url;
}

/** Copies the build log to stdout as it arrives; ends when the build does. */
async function streamLog(url) {
  try {
    const res = await fetch(url);
    if (!res.ok || !res.body) return;
    for await (const chunk of res.body) process.stdout.write(chunk);
  } catch (error) {
    // The log is a convenience; the build status below is what counts.
    console.log(`(Build log stream ended early: ${error.message})`);
  }
}

async function main() {
  const sha = process.env.GITHUB_SHA;
  if (!sha) throw new Error("GITHUB_SHA is not set.");
  const app = appPath();

  const { dir, file } = packSource(sha);
  let sourceUrl;
  try {
    sourceUrl = await upload(file);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  const build = await heroku("POST", `${app}/builds`, {
    source_blob: { url: sourceUrl, version: sha },
  });
  console.log(`Build ${build.id} started for ${sha}.`);
  await streamLog(build.output_stream_url);

  const finished = await waitFor(
    () => heroku("GET", `${app}/builds/${build.id}`),
    (b) => b.status !== "pending",
    { timeoutMs: 5 * 60_000, intervalMs: 5_000, what: "the build to finish" },
  );
  if (finished.status !== "succeeded") {
    throw new Error(
      `Heroku build ${build.id} ${finished.status}. The log is above.`,
    );
  }

  const release = await waitFor(
    () => heroku("GET", `${app}/releases/${finished.release.id}`),
    (r) => r.status !== "pending",
    { timeoutMs: 5 * 60_000, intervalMs: 5_000, what: "the release" },
  );
  if (release.status !== "succeeded") {
    throw new Error(`Heroku release v${release.version} ${release.status}.`);
  }
  console.log(`Released v${release.version}.`);

  // New dynos take a moment to boot; until then the router answers 503.
  const { web_url: webUrl } = await heroku("GET", app);
  const status = await waitFor(
    async () => {
      try {
        const res = await fetch(webUrl, {
          redirect: "manual",
          signal: AbortSignal.timeout(15_000),
        });
        return res.status;
      } catch {
        return 0;
      }
    },
    (s) => s > 0 && s < 500,
    { timeoutMs: 3 * 60_000, intervalMs: 5_000, what: `${webUrl} to answer` },
  );
  console.log(`${webUrl} answers ${status}.`);

  const url = process.env.NEXT_PUBLIC_SITE_URL || webUrl;
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `url=${url}\n`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => {
    console.log(`::error::${error.message}`);
    process.exit(1);
  });
}
