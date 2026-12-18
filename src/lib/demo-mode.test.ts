import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const env = vi.hoisted(() => ({ DEMO_MODE: false }));
vi.mock("@/config/server-env", () => ({ serverEnv: env }));

import {
  DEMO_DISABLED_MESSAGE,
  assertNotDemo,
  assertNotDemoSeededAccount,
  demoRefusal,
  isDemoMode,
} from "./demo-mode";
import { userErrorMessage } from "./user-error";

const seeded = { user_metadata: { seed_tenant: "acme" } };
const real = { user_metadata: { full_name: "Someone" } };

describe("demo mode", () => {
  beforeEach(() => {
    env.DEMO_MODE = false;
  });

  it("allows everything when the flag is off", () => {
    expect(isDemoMode()).toBe(false);
    expect(() => assertNotDemo()).not.toThrow();
    expect(demoRefusal()).toBeNull();
    expect(() => assertNotDemoSeededAccount(seeded)).not.toThrow();
  });

  it("refuses with the demo message when the flag is on", () => {
    env.DEMO_MODE = true;
    expect(() => assertNotDemo()).toThrow(DEMO_DISABLED_MESSAGE);
    expect(demoRefusal()).toEqual({
      success: false,
      message: "This action is disabled in the demo.",
    });
  });

  it("throws an error whose message reaches the person", () => {
    env.DEMO_MODE = true;
    try {
      assertNotDemo();
    } catch (error) {
      expect(userErrorMessage(error, "fallback")).toBe(DEMO_DISABLED_MESSAGE);
    }
    expect.assertions(1);
  });

  it("refuses only seeded accounts for account changes", () => {
    env.DEMO_MODE = true;
    expect(() => assertNotDemoSeededAccount(seeded)).toThrow(
      DEMO_DISABLED_MESSAGE,
    );
    expect(() => assertNotDemoSeededAccount(real)).not.toThrow();
    expect(() => assertNotDemoSeededAccount({})).not.toThrow();
  });
});
