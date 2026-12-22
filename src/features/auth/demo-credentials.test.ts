import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { buildDemoAccounts } from "./demo-accounts";
import { getDemoCredentials } from "./demo-credentials";

describe("demo sign-in credentials", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_DEMO_LOGINS", "true");
    vi.stubEnv("NEXT_PUBLIC_DEMO_PASSWORD", "demo-pass");
    vi.stubEnv("NEXT_PUBLIC_DEMO_PLATFORM_EMAIL", "admin@example.com");
    vi.stubEnv("NEXT_PUBLIC_DEMO_PLATFORM_PASSWORD", "platform-pass");
  });

  afterEach(() => vi.unstubAllEnvs());

  it("gives nothing when the buttons are off, even in demo mode", () => {
    vi.stubEnv("DEMO_MODE", "true");
    vi.stubEnv("NEXT_PUBLIC_DEMO_LOGINS", "false");
    expect(getDemoCredentials()).toBeNull();
    expect(buildDemoAccounts(getDemoCredentials())).toEqual([]);
  });

  it("gives the credentials when the buttons are on, without demo mode", () => {
    vi.stubEnv("DEMO_MODE", "false");
    expect(getDemoCredentials()).toEqual({
      password: "demo-pass",
      platformEmail: "admin@example.com",
      platformPassword: "platform-pass",
    });
    expect(
      buildDemoAccounts(getDemoCredentials()).map((account) => account.role),
    ).toContain("Platform Admin");
  });

  it("gives nothing without the buttons flag or a password", () => {
    vi.stubEnv("NEXT_PUBLIC_DEMO_LOGINS", "");
    expect(getDemoCredentials()).toBeNull();

    vi.stubEnv("NEXT_PUBLIC_DEMO_LOGINS", "true");
    vi.stubEnv("NEXT_PUBLIC_DEMO_PASSWORD", "");
    expect(getDemoCredentials()).toBeNull();
  });

  it("leaves out the platform admin without its own credentials", () => {
    vi.stubEnv("NEXT_PUBLIC_DEMO_PLATFORM_PASSWORD", "");
    const roles = buildDemoAccounts(getDemoCredentials()).map(
      (account) => account.role,
    );
    expect(roles).toHaveLength(5);
    expect(roles).not.toContain("Platform Admin");
  });
});
