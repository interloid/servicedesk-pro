import "server-only";

import type { DemoCredentials } from "@/features/auth/demo-accounts";

/**
 * The seeded passwords behind the demo sign-in buttons, or null when there are
 * none to show. NEXT_PUBLIC_DEMO_LOGINS=true alone turns the buttons on;
 * DEMO_MODE has no say in it. The values are only read here, on the server, so
 * with the buttons off the passwords never reach the browser.
 */
export function getDemoCredentials(): DemoCredentials | null {
  if (process.env.NEXT_PUBLIC_DEMO_LOGINS !== "true") return null;

  const password = process.env.NEXT_PUBLIC_DEMO_PASSWORD;
  if (!password) return null;

  return {
    password,
    platformEmail: process.env.NEXT_PUBLIC_DEMO_PLATFORM_EMAIL ?? "",
    platformPassword: process.env.NEXT_PUBLIC_DEMO_PLATFORM_PASSWORD ?? "",
  };
}
