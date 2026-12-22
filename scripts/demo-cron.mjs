#!/usr/bin/env node
/**
 * Turns the demo reset on or off. The reset itself runs inside the database,
 * scheduled by pg_cron (supabase/schemas/functions/46_demo_reset.sql).
 *
 *   npm run demo:enable    copy the seeded workspaces as they are now; every
 *                          DEMO_RESET_HOURS reset the ones visitors changed,
 *                          and all of them at 00:00 UTC. Demo sites only:
 *                          refuses unless DEMO_MODE=true and DEMO_RESET_HOURS
 *                          (1-24) are set, so no other project ever resets
 *   npm run demo:disable   stop resetting and drop the copy
 *   npm run demo:reset     reset every workspace to the copy now; with
 *                          -- --changed, only those a visitor has changed.
 *                          Also refuses unless DEMO_MODE=true
 *   npm run demo:status    when the copy was taken, the schedule, the last
 *                          run, and which workspaces have changed
 *
 * Enable on a freshly seeded demo: scripts/seed-tenants.mjs --clean, then
 * --apply, then demo:enable. Enable again after any re-seed.
 *
 * Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Anything but
 * the local stack must be named: --project-ref <ref>.
 */
import { createClient } from "@supabase/supabase-js";

const COMMANDS = {
  enable: () => rpc("demo_enable", { p_hours: demoResetHours() }),
  disable: () => rpc("demo_disable"),
  reset: () => {
    assertDemoMode();
    return rpc("demo_reset_now", {
      p_all: !process.argv.includes("--changed"),
    });
  },
  status: () => rpc("demo_status"),
};

/** Disable and status work in any mode, so a leftover schedule can be stopped. */
function assertDemoMode() {
  if (process.env.DEMO_MODE?.trim() !== "true") {
    throw new Error(
      "Refusing: DEMO_MODE is not true. The reset is for demo sites only; " +
        "set DEMO_MODE=true and DEMO_RESET_HOURS first.",
    );
  }
}

/**
 * The reset is for demo sites only. Without DEMO_MODE=true and a valid
 * DEMO_RESET_HOURS (the same values the app's banner reads), enabling it is
 * refused, so a development or production database is never put on the
 * schedule by accident.
 */
function demoResetHours() {
  assertDemoMode();
  const value = process.env.DEMO_RESET_HOURS?.trim() ?? "";
  const hours = /^\d+$/.test(value) ? Number(value) : NaN;
  if (!(hours >= 1 && hours <= 24)) {
    throw new Error(
      "Refusing: DEMO_RESET_HOURS must be a whole number of hours from 1 to 24.",
    );
  }
  return hours;
}

const args = process.argv.slice(2);
const command = args[0];
if (!COMMANDS[command]) {
  console.error(`Usage: demo-cron.mjs <${Object.keys(COMMANDS).join("|")}>`);
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY.",
  );
  process.exit(1);
}

const hostname = new URL(url).hostname;
const isLocal = hostname === "localhost" || hostname === "127.0.0.1";
const projectRef = hostname.split(".")[0];
const refFlag = args.indexOf("--project-ref");
if (!isLocal && command !== "status" && args[refFlag + 1] !== projectRef) {
  console.error(
    `Refusing: this targets project "${projectRef}".\n` +
      `If that is intended, add --project-ref ${projectRef}`,
  );
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function rpc(name, params) {
  const { data, error } = await supabase.rpc(name, params);
  if (error) throw new Error(`${name}: ${error.message}`);
  return data;
}

try {
  const result = await COMMANDS[command]();
  console.log(
    `[demo] ${command}: ${result ? JSON.stringify(result, null, 2) : "done"}`,
  );
} catch (error) {
  console.error(`[demo] ${error.message}`);
  process.exit(1);
}
