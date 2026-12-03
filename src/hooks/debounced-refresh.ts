export type RefreshTiming = {
  /** Quiet time before a refresh, so a burst of changes is one refresh. */
  debounceMs: number;
  /** A steady stream of changes still refreshes at least this often. */
  maxWaitMs: number;
  /** Least time between two refreshes. Each one is a full server render. */
  minGapMs: number;
};

export const DEFAULT_REFRESH_TIMING: RefreshTiming = {
  debounceMs: 400,
  maxWaitMs: 2000,
  minGapMs: 0,
};

export type DebouncedRefresh = {
  /** Queue a refresh: debounced, and never sooner than minGapMs allows. */
  schedule: () => void;
  /** Refresh without the debounce; minGapMs and a hidden tab still hold it. */
  fire: () => void;
  /** The tab was shown again: run the refresh held back while it was hidden. */
  resume: () => void;
  /** Drop anything queued without refreshing. */
  cancel: () => void;
};

/**
 * Wraps `refresh` in the debounce. The timer is plain closure state rather than
 * something a render owns. While `isHidden()` nothing is refreshed: the change
 * is remembered, and resume() makes it one refresh however many there were.
 */
export function createDebouncedRefresh(
  refresh: () => void,
  isHidden: () => boolean,
  timing: RefreshTiming = DEFAULT_REFRESH_TIMING,
): DebouncedRefresh {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let firstQueuedAt: number | null = null;
  let lastRunAt = -Infinity;
  let heldWhileHidden = false;

  const cancel = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    firstQueuedAt = null;
    heldWhileHidden = false;
  };

  const run = () => {
    cancel();

    if (isHidden()) {
      heldWhileHidden = true;
      return;
    }

    lastRunAt = Date.now();
    refresh();
  };

  const runAfter = (wait: number) => {
    if (timer) clearTimeout(timer);
    const gapLeft = lastRunAt + timing.minGapMs - Date.now();
    const delay = Math.max(0, wait, gapLeft);

    if (delay === 0) run();
    else timer = setTimeout(run, delay);
  };

  return {
    schedule: () => {
      if (heldWhileHidden) return;
      const now = Date.now();
      firstQueuedAt ??= now;
      runAfter(
        Math.min(timing.debounceMs, firstQueuedAt + timing.maxWaitMs - now),
      );
    },
    fire: () => runAfter(0),
    resume: () => {
      if (!heldWhileHidden) return;
      heldWhileHidden = false;
      runAfter(0);
    },
    cancel,
  };
}
