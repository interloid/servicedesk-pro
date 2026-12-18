"use client";

import { useEffect, useState } from "react";

import {
  describeResetPeriod,
  formatCountdown,
  nextResetAt,
} from "@/lib/demo-reset";

/**
 * " and reset every hour (next reset in 33:16)". The countdown starts after
 * mount: the server's clock and the browser's would disagree on the seconds
 * and fail hydration.
 */
export function DemoResetCountdown({ hours }: { hours: number }) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <>
      {` and reset ${describeResetPeriod(hours)}`}
      {now !== null &&
        ` (next reset in ${formatCountdown(nextResetAt(now, hours) - now)})`}
    </>
  );
}
