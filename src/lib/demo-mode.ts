import "server-only";

import { serverEnv } from "@/config/server-env";

/**
 * Demo mode (DEMO_MODE=true, server-only). A demo site ships the seeded
 * passwords, the platform admin's included, to every visitor's browser, so
 * anything a visitor could use to break the demo for the next one is refused:
 * every write in the platform console, password changes on seeded accounts,
 * and moving or deleting a workspace.
 */
export const DEMO_DISABLED_MESSAGE = "This action is disabled in the demo.";

export function isDemoMode(): boolean {
  return serverEnv.DEMO_MODE;
}

/**
 * Throws a plain Error carrying the demo message, which userErrorMessage and
 * the services' own error handling pass through to the person as written.
 */
export function assertNotDemo(): void {
  if (isDemoMode()) throw new Error(DEMO_DISABLED_MESSAGE);
}

/**
 * For Server Actions that return `{ success, message }`: the refusal to return
 * in demo mode, or null. Called after the admin check, so a signed-out caller
 * is still sent away rather than told about the demo.
 */
export function demoRefusal(): { success: false; message: string } | null {
  return isDemoMode()
    ? { success: false, message: DEMO_DISABLED_MESSAGE }
    : null;
}

/** Accounts made by scripts/seed-tenants.mjs carry a seed_tenant tag. */
export function isSeededAccount(user: {
  user_metadata?: Record<string, unknown> | null;
}): boolean {
  return Boolean(user.user_metadata?.seed_tenant);
}

/** assertNotDemo, for a seeded account only. */
export function assertNotDemoSeededAccount(user: {
  user_metadata?: Record<string, unknown> | null;
}): void {
  if (isSeededAccount(user)) assertNotDemo();
}
