"use client";

import { useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";

import {
  createDebouncedRefresh,
  DEFAULT_REFRESH_TIMING,
  type DebouncedRefresh,
  type RefreshTiming,
} from "./debounced-refresh";

/**
 * A debounced `router.refresh()` for realtime listeners: a reply and its
 * attachments, or a bulk update, re-read the server-rendered page once. A
 * hidden tab waits until it is shown. The returned functions are stable, so
 * they can sit in an effect's listeners; `timing` must be a constant.
 */
export function useDebouncedRefresh(
  timing: RefreshTiming = DEFAULT_REFRESH_TIMING,
): DebouncedRefresh {
  const router = useRouter();

  const debounced = useMemo(
    () =>
      createDebouncedRefresh(
        () => router.refresh(),
        () => document.hidden,
        timing,
      ),
    [router, timing],
  );

  useEffect(() => {
    const onVisibilityChange = () => {
      if (!document.hidden) debounced.resume();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      debounced.cancel();
    };
  }, [debounced]);

  return debounced;
}
