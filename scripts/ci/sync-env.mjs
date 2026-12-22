#!/usr/bin/env node
/**
 * One source for deployed configuration: the GitHub environment.
 *
 * The Deploy workflow passes every secret and variable of its GitHub
 * environment (`development` or `production`) to this script, which pushes
 * them to where they're used:
 *
 *   node scripts/ci/sync-env.mjs check     every required value is there
 *   node scripts/ci/sync-env.mjs supabase  Edge Function secrets, via the CLI
 *   node scripts/ci/sync-env.mjs heroku    app config vars, via the Heroku API
 *
 * Inputs (environment): SECRETS_JSON and VARS_JSON (toJSON of the contexts),
 * DEPLOY_ENV (development | production), APP_ONLY, SUPABASE_PROJECT_REF,
 * HEROKU_API_KEY, HEROKU_APP_NAME.
 *
 * Values never reach the log. A value that's empty in GitHub is left as it is
 * where it's used, so optional settings can be adopted one at a time.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { appPath, heroku } from "./heroku-api.mjs";

/**
 * Every deployed setting. `to`: "app" (Heroku config vars) or "functions" (Supabase Edge
 * Function secrets). `secret`: must be a GitHub secret, never a variable,
 * because variables are printed in logs. `required`: the deploy stops without it.
 */
export const MANIFEST = [
  // App: site
  { name: "NEXT_PUBLIC_SITE_URL", to: "app", required: true },
  { name: "NEXT_PUBLIC_APP_DOMAIN", to: "app", required: true },
  { name: "NEXT_PUBLIC_SITE_NAME", to: "app", required: true },
  { name: "NEXT_PUBLIC_SITE_DESCRIPTION", to: "app", required: true },
  { name: "NEXT_PUBLIC_TWITTER_HANDLE", to: "app" },
  // App: Supabase
  { name: "NEXT_PUBLIC_SUPABASE_URL", to: "app", required: true },
  { name: "NEXT_PUBLIC_SUPABASE_ANON_KEY", to: "app", required: true },
  {
    name: "SUPABASE_SERVICE_ROLE_KEY",
    to: "app",
    required: true,
    secret: true,
  },
  // App: platform console
  { name: "PLATFORM_ADMIN_EMAILS", to: "app" },
  { name: "SUPABASE_MANAGEMENT_TOKEN", to: "app", secret: true },
  { name: "SUPABASE_PROJECT_REF", to: "app" },
  // App: portal chatbot (hidden when its provider isn't configured)
  { name: "ANTHROPIC_API_KEY", to: "app", secret: true },
  { name: "GROQ_API_KEY", to: "app", secret: true },
  { name: "CHATBOT_PROVIDER", to: "app" },
  { name: "CHATBOT_MODEL", to: "app" },
  // App: demo sign-in buttons on the login page (development only; these
  // are compiled into the browser bundle, so never use real passwords)
  { name: "NEXT_PUBLIC_DEMO_LOGINS", to: "app" },
  { name: "NEXT_PUBLIC_DEMO_PASSWORD", to: "app" },
  { name: "NEXT_PUBLIC_DEMO_PLATFORM_EMAIL", to: "app" },
  { name: "NEXT_PUBLIC_DEMO_PLATFORM_PASSWORD", to: "app" },
  // App: demo mode (server-only). Refuses platform console writes and changes
  // to seeded accounts, for a site whose demo passwords are public.
  { name: "DEMO_MODE", to: "app" },
  // Hours between demo data resets (1-24), for the banner's countdown. The
  // reset itself is scheduled in the database: npm run demo:enable.
  { name: "DEMO_RESET_HOURS", to: "app" },
  // App: payments and monitoring
  { name: "NEXT_PUBLIC_PAYPAL_CLIENT_ID", to: "app" },
  { name: "NEXT_PUBLIC_SENTRY_DSN", to: "app" },
  { name: "SENTRY_DSN", to: "app" },
  { name: "SENTRY_ORG", to: "app" },
  { name: "SENTRY_PROJECT", to: "app" },
  { name: "SENTRY_AUTH_TOKEN", to: "app", secret: true },
  // Edge Functions
  { name: "PAYPAL_BASE_URL", to: "functions", required: true },
  { name: "PAYPAL_CLIENT_ID", to: "functions", required: true },
  {
    name: "PAYPAL_CLIENT_SECRET",
    to: "functions",
    required: true,
    secret: true,
  },
  { name: "PAYPAL_WEBHOOK_ID", to: "functions", required: true },
  { name: "GOOGLE_CLIENT_ID", to: "functions", required: true },
  {
    name: "GOOGLE_CLIENT_SECRET",
    to: "functions",
    required: true,
    secret: true,
  },
  {
    name: "GOOGLE_REFRESH_TOKEN",
    to: "functions",
    required: true,
    secret: true,
  },
  { name: "FROM_EMAIL", to: "functions", required: true },
  { name: "FRONTEND_URL", to: "functions", required: true },
  // Email-to-ticket (optional: the channel is offered once these are set).
  // The OAuth client and the encryption key are needed on both sides.
  { name: "GOOGLE_CLIENT_ID", to: "app" },
  { name: "GOOGLE_CLIENT_SECRET", to: "app", secret: true },
  { name: "GOOGLE_REDIRECT_URI", to: "app" },
  { name: "GOOGLE_PUBSUB_TOPIC", to: "app" },
  { name: "GOOGLE_PUBSUB_TOPIC", to: "functions" },
  { name: "EMAIL_ENCRYPTION_KEY", to: "app", secret: true },
  { name: "EMAIL_ENCRYPTION_KEY", to: "functions", secret: true },
  { name: "GOOGLE_PUBSUB_AUDIENCE", to: "functions" },
  { name: "GOOGLE_PUBSUB_SERVICE_ACCOUNT", to: "functions" },
  {
    name: "GOOGLE_PUBSUB_VERIFICATION_TOKEN",
    to: "functions",
    secret: true,
  },
  { name: "EMAIL_MAX_ATTACHMENT_BYTES", to: "functions" },
];

const LIVE_PAYPAL = "https://api-m.paypal.com";

/**
 * Picks this deploy's values out of the GitHub contexts and checks them.
 * Returns { values: Map<name, value>, errors: string[] }.
 */
export function resolveValues({ secrets, vars, deployEnv, appOnly }) {
  const values = new Map();
  const errors = [];
  const missing = [];

  for (const entry of MANIFEST) {
    if (appOnly && entry.to !== "app") continue;

    const fromSecret = secrets[entry.name] ?? "";
    const fromVar = vars[entry.name] ?? "";
    if (entry.secret && fromVar) {
      errors.push(
        `${entry.name} is a GitHub variable, which shows in logs. Delete it and add it as a secret.`,
      );
      continue;
    }
    const value = (fromSecret || fromVar).trim();
    if (value) values.set(entry.name, value);
    else if (entry.required) missing.push(entry.name);
  }

  if (missing.length > 0) {
    errors.push(
      `Missing in the '${deployEnv}' GitHub environment: ${missing.join(", ")}. See docs/deployment.md.`,
    );
  }

  // The app must talk to the database this deploy migrates.
  const ref = vars.SUPABASE_PROJECT_REF;
  const url = values.get("NEXT_PUBLIC_SUPABASE_URL");
  const host = url && URL.canParse(url) ? new URL(url).hostname : "";
  if (ref && host.endsWith(".supabase.co") && host !== `${ref}.supabase.co`) {
    errors.push(
      `NEXT_PUBLIC_SUPABASE_URL points at ${host}, but this environment deploys project ${ref}.`,
    );
  }

  // The demo sign-in buttons work with demo mode on or off. The platform
  // admin's login is the exception: published without demo mode, which refuses
  // console changes, it lets any visitor block, refund or delete a workspace.
  const platformLogin = [...values.keys()].filter((name) =>
    name.startsWith("NEXT_PUBLIC_DEMO_PLATFORM_"),
  );
  if (platformLogin.length > 0 && values.get("DEMO_MODE") !== "true") {
    errors.push(
      `${platformLogin.join(", ")} ${platformLogin.length === 1 ? "is" : "are"} set, which publishes the platform admin's login, but DEMO_MODE isn't "true". Set DEMO_MODE=true, or delete the platform sign-in values in GitHub and on Heroku.`,
    );
  }

  // Development never moves real money.
  if (
    deployEnv === "development" &&
    values.get("PAYPAL_BASE_URL")?.startsWith(LIVE_PAYPAL)
  ) {
    errors.push(
      "PAYPAL_BASE_URL is live PayPal in development. Use https://api-m.sandbox.paypal.com.",
    );
  }

  return { values, errors };
}

/**
 * The Heroku config vars for one environment: the app values (never the
 * Edge Function ones), plus
 * NEXT_PUBLIC_APP_ENV naming the environment (Heroku runs every app with
 * NODE_ENV=production, so Sentry needs this to tell development from
 * production). Values only: a name that's empty in GitHub is left out, so it
 * stays as it is on Heroku.
 */
export function herokuConfigVars(values, deployEnv) {
  return {
    ...Object.fromEntries(only(values, "app")),
    NEXT_PUBLIC_APP_ENV: deployEnv,
  };
}

function input() {
  const deployEnv = process.env.DEPLOY_ENV;
  if (deployEnv !== "development" && deployEnv !== "production") {
    throw new Error(`DEPLOY_ENV must be development or production.`);
  }
  return {
    secrets: JSON.parse(process.env.SECRETS_JSON || "{}"),
    vars: JSON.parse(process.env.VARS_JSON || "{}"),
    deployEnv,
    appOnly: process.env.APP_ONLY === "true",
  };
}

function resolveOrExit(args) {
  const { values, errors } = resolveValues(args);
  for (const error of errors) console.log(`::error::${error}`);
  if (errors.length > 0) process.exit(1);
  return values;
}

function only(values, to) {
  const names = new Set(MANIFEST.filter((e) => e.to === to).map((e) => e.name));
  return new Map([...values].filter(([name]) => names.has(name)));
}

// godotenv double-quoted form: escapes for backslash, quote and newline.
const quote = (value) =>
  `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n")}"`;

function syncSupabase(values) {
  const ref = process.env.SUPABASE_PROJECT_REF;
  const secrets = only(values, "functions");
  const dir = mkdtempSync(join(process.env.RUNNER_TEMP || tmpdir(), "fn-"));
  const file = join(dir, "secrets.env");
  try {
    writeFileSync(
      file,
      [...secrets].map(([k, v]) => `${k}=${quote(v)}`).join("\n") + "\n",
      { mode: 0o600 },
    );
    execFileSync(
      "supabase",
      ["secrets", "set", "--project-ref", ref, "--env-file", file],
      { stdio: ["ignore", "ignore", "inherit"] },
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  console.log(
    `Set ${secrets.size} Edge Function secrets on ${ref}: ${[...secrets.keys()].join(", ")}`,
  );
}

async function syncHeroku(values, deployEnv) {
  const vars = herokuConfigVars(values, deployEnv);
  // One PATCH sets them all in a single release, which Heroku builds with.
  await heroku("PATCH", `${appPath()}/config-vars`, vars);
  console.log(
    `Set ${Object.keys(vars).length} config vars on Heroku app ${process.env.HEROKU_APP_NAME}: ${Object.keys(vars).join(", ")}`,
  );
}

async function main() {
  const args = input();
  const values = resolveOrExit(args);
  const command = process.argv[2];
  if (command === "check") {
    console.log(
      `Configuration for '${args.deployEnv}' is complete (${values.size} values).`,
    );
  } else if (command === "supabase") {
    syncSupabase(values);
  } else if (command === "heroku") {
    await syncHeroku(values, args.deployEnv);
  } else {
    throw new Error("Usage: sync-env.mjs check|supabase|heroku");
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => {
    console.log(`::error::${error.message}`);
    process.exit(1);
  });
}
