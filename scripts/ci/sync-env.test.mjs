import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { herokuConfigVars, MANIFEST, resolveValues } from "./sync-env.mjs";

const REF = "abcdefghijklmnopqrst";

/** A complete, valid development configuration. */
function complete() {
  const secrets = {};
  const vars = { SUPABASE_PROJECT_REF: REF };
  for (const entry of MANIFEST.filter((e) => e.required)) {
    (entry.secret ? secrets : vars)[entry.name] = `value-${entry.name}`;
  }
  vars.NEXT_PUBLIC_SUPABASE_URL = `https://${REF}.supabase.co`;
  vars.PAYPAL_BASE_URL = "https://api-m.sandbox.paypal.com";
  return { secrets, vars, deployEnv: "development", appOnly: false };
}

describe("resolveValues", () => {
  it("accepts a complete configuration", () => {
    const { values, errors } = resolveValues(complete());
    expect(errors).toEqual([]);
    expect(values.get("SUPABASE_SERVICE_ROLE_KEY")).toBe(
      "value-SUPABASE_SERVICE_ROLE_KEY",
    );
    // The ref the workflow already holds reaches the app too.
    expect(values.get("SUPABASE_PROJECT_REF")).toBe(REF);
  });

  it("lists every missing required value in one error", () => {
    const input = complete();
    delete input.vars.NEXT_PUBLIC_SITE_URL;
    delete input.secrets.PAYPAL_CLIENT_SECRET;
    const { errors } = resolveValues(input);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("NEXT_PUBLIC_SITE_URL, PAYPAL_CLIENT_SECRET");
  });

  it("treats a blank value as missing", () => {
    const input = complete();
    input.vars.NEXT_PUBLIC_SITE_NAME = "   ";
    expect(resolveValues(input).errors[0]).toContain("NEXT_PUBLIC_SITE_NAME");
  });

  it("refuses a secret stored as a visible variable", () => {
    const input = complete();
    input.vars.SUPABASE_SERVICE_ROLE_KEY = "leaked";
    const { errors } = resolveValues(input);
    expect(errors.join()).toMatch(
      /SUPABASE_SERVICE_ROLE_KEY is a GitHub variable/,
    );
  });

  it("accepts a public value stored as a secret", () => {
    const input = complete();
    input.secrets.PLATFORM_ADMIN_EMAILS = "admin@example.com";
    expect(resolveValues(input).values.get("PLATFORM_ADMIN_EMAILS")).toBe(
      "admin@example.com",
    );
  });

  it("allows a demo site in production when demo mode is on", () => {
    const input = { ...complete(), deployEnv: "production" };
    input.vars.DEMO_MODE = "true";
    input.vars.DEMO_RESET_HOURS = "1";
    input.vars.NEXT_PUBLIC_DEMO_LOGINS = "true";
    input.vars.NEXT_PUBLIC_DEMO_PASSWORD = "demo";
    const { values, errors } = resolveValues(input);
    expect(errors).toEqual([]);
    expect(values.get("DEMO_MODE")).toBe("true");
  });

  it("allows the demo sign-in buttons without demo mode", () => {
    const input = { ...complete(), deployEnv: "production" };
    input.vars.DEMO_MODE = "false";
    input.vars.NEXT_PUBLIC_DEMO_LOGINS = "true";
    input.vars.NEXT_PUBLIC_DEMO_PASSWORD = "demo";
    expect(resolveValues(input).errors).toEqual([]);
  });

  it("refuses to publish the platform admin login without demo mode", () => {
    const input = { ...complete(), deployEnv: "production" };
    input.vars.NEXT_PUBLIC_DEMO_LOGINS = "true";
    input.vars.NEXT_PUBLIC_DEMO_PASSWORD = "demo";
    input.vars.NEXT_PUBLIC_DEMO_PLATFORM_EMAIL = "admin@example.com";
    input.vars.NEXT_PUBLIC_DEMO_PLATFORM_PASSWORD = "platform";
    expect(resolveValues(input).errors.join()).toContain(
      "NEXT_PUBLIC_DEMO_PLATFORM_EMAIL, NEXT_PUBLIC_DEMO_PLATFORM_PASSWORD are set, which publishes the platform admin's login, but DEMO_MODE isn't \"true\"",
    );
    input.vars.DEMO_MODE = "false";
    expect(resolveValues(input).errors).toHaveLength(1);
    input.vars.DEMO_MODE = "true";
    expect(resolveValues(input).errors).toEqual([]);
  });

  it("ignores empty demo values", () => {
    const input = { ...complete(), deployEnv: "production" };
    input.vars.DEMO_MODE = " ";
    input.vars.NEXT_PUBLIC_DEMO_LOGINS = "";
    expect(resolveValues(input).errors).toEqual([]);
  });

  it("refuses an app pointed at another Supabase project", () => {
    const input = complete();
    input.vars.NEXT_PUBLIC_SUPABASE_URL =
      "https://zzzzzzzzzzzzzzzzzzzz.supabase.co";
    expect(resolveValues(input).errors.join()).toMatch(
      /but this environment deploys/,
    );
  });

  it("allows a custom Supabase domain", () => {
    const input = complete();
    input.vars.NEXT_PUBLIC_SUPABASE_URL = "https://db.example.com";
    expect(resolveValues(input).errors).toEqual([]);
  });

  it("refuses live PayPal in development but not in production", () => {
    const input = complete();
    input.vars.PAYPAL_BASE_URL = "https://api-m.paypal.com";
    expect(resolveValues(input).errors.join()).toMatch(/live PayPal/);
    expect(resolveValues({ ...input, deployEnv: "production" }).errors).toEqual(
      [],
    );
  });

  it("needs only app values for an app-only deploy", () => {
    const input = complete();
    for (const entry of MANIFEST.filter((e) => e.to === "functions")) {
      delete input.vars[entry.name];
      delete input.secrets[entry.name];
    }
    const { values, errors } = resolveValues({ ...input, appOnly: true });
    expect(errors).toEqual([]);
    expect(values.has("PAYPAL_BASE_URL")).toBe(false);
  });
});

describe("herokuConfigVars", () => {
  it("sets the app values and names the environment", () => {
    const vars = herokuConfigVars(
      new Map([["NEXT_PUBLIC_SITE_URL", "https://dev.example.com"]]),
      "development",
    );
    expect(vars).toEqual({
      NEXT_PUBLIC_SITE_URL: "https://dev.example.com",
      NEXT_PUBLIC_APP_ENV: "development",
    });
  });

  it("leaves out Edge Function secrets, and values empty in GitHub", () => {
    const { values } = resolveValues(complete());
    const vars = herokuConfigVars(values, "development");
    expect(vars).not.toHaveProperty("SENTRY_DSN");
    expect(vars).not.toHaveProperty("PAYPAL_CLIENT_SECRET");
  });
});

describe("manifest", () => {
  it("covers every deployed setting in .env.example", () => {
    const example = readFileSync(join(process.cwd(), ".env.example"), "utf8");
    // Group 1 (runtime) and group 8 (local scripts) are never deployed.
    // Lettered groups ("5b.") belong to the number before them.
    const deployed = example
      .split(/^# ── /m)
      .filter((section) => /^[2-7][a-z]?\./.test(section))
      .flatMap((section) => [...section.matchAll(/^([A-Z][A-Z0-9_]+)=/gm)])
      .map((m) => m[1]);
    expect(new Set(MANIFEST.map((e) => e.name))).toEqual(new Set(deployed));
  });

  it("never marks a browser-visible value as secret", () => {
    for (const entry of MANIFEST) {
      if (entry.name.startsWith("NEXT_PUBLIC_")) {
        expect(entry.secret, entry.name).toBeFalsy();
      }
    }
  });
});
