import type { ReactNode } from "react";

import { serverEnv } from "@/config/server-env";
import { isDemoMode } from "@/lib/demo-mode";
import { parseResetHours } from "@/lib/demo-reset";

import { DemoResetCountdown } from "./demo-reset-countdown";

/**
 * A full-width strip above the signed-in screens of a demo site
 * (DEMO_MODE=true). Its height is --demo-bar-h (globals.css), which the
 * full-screen app shells subtract from their own so nothing is pushed below
 * the fold.
 */
export function DemoBanner() {
  if (!isDemoMode()) return null;

  const resetHours = parseResetHours(serverEnv.DEMO_RESET_HOURS);

  return (
    <div
      role="status"
      className="flex h-(--demo-bar-h) w-full shrink-0 items-center justify-center truncate bg-slate-900 px-4 text-xs text-blue-300"
    >
      <span className="truncate">
        Demo workspace, shared with other visitors
        {resetHours ? <DemoResetCountdown hours={resetHours} /> : null}. Some
        actions are disabled.
      </span>
    </div>
  );
}

/**
 * Puts the demo strip above a signed-in shell and sets --demo-bar-h for it.
 * Public pages (landing, sign-in) don't use it, so visitors see the strip only
 * once they are signed in. `display: contents` keeps the wrapper out of the
 * layout; custom properties still inherit through it.
 */
export function DemoFrame({
  enabled = true,
  children,
}: {
  enabled?: boolean;
  children: ReactNode;
}) {
  if (!enabled || !isDemoMode()) return children;

  return (
    <div className="demo-mode contents">
      <DemoBanner />
      {children}
    </div>
  );
}
