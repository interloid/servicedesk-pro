import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createDebouncedRefresh } from "./debounced-refresh";

const QUEUE = { debounceMs: 2_000, maxWaitMs: 2_000, minGapMs: 30_000 };

describe("createDebouncedRefresh", () => {
  let hidden = false;
  const refresh = vi.fn();
  const isHidden = () => hidden;

  beforeEach(() => {
    vi.useFakeTimers();
    hidden = false;
    refresh.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("turns a burst into one refresh", () => {
    const { schedule } = createDebouncedRefresh(refresh, isHidden);
    schedule();
    schedule();
    schedule();
    vi.advanceTimersByTime(399);
    expect(refresh).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("still refreshes during a steady stream", () => {
    const { schedule } = createDebouncedRefresh(refresh, isHidden);
    for (let i = 0; i < 25; i += 1) {
      schedule();
      vi.advanceTimersByTime(100);
    }
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("shows the first change soon, then refreshes once per gap", () => {
    const { schedule } = createDebouncedRefresh(refresh, isHidden, QUEUE);
    schedule();
    vi.advanceTimersByTime(2_000);
    expect(refresh).toHaveBeenCalledTimes(1);

    // A change every second for two minutes.
    for (let i = 0; i < 120; i += 1) {
      schedule();
      vi.advanceTimersByTime(1_000);
    }
    expect(refresh).toHaveBeenCalledTimes(5);
  });

  it("holds changes in a hidden tab and catches up once", () => {
    const { schedule, resume } = createDebouncedRefresh(
      refresh,
      isHidden,
      QUEUE,
    );
    hidden = true;
    for (let i = 0; i < 100; i += 1) {
      schedule();
      vi.advanceTimersByTime(5_000);
    }
    expect(refresh).not.toHaveBeenCalled();

    hidden = false;
    resume();
    expect(refresh).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60_000);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("does nothing on return when nothing changed", () => {
    createDebouncedRefresh(refresh, isHidden, QUEUE).resume();
    vi.advanceTimersByTime(60_000);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("keeps the gap when switching back and forth between tabs", () => {
    const { schedule, fire, resume } = createDebouncedRefresh(
      refresh,
      isHidden,
      QUEUE,
    );
    fire();
    expect(refresh).toHaveBeenCalledTimes(1);

    hidden = true;
    schedule();
    vi.advanceTimersByTime(30_000);
    hidden = false;
    resume();
    expect(refresh).toHaveBeenCalledTimes(2);

    // A rejoin right after it waits for the gap.
    fire();
    expect(refresh).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(30_000);
    expect(refresh).toHaveBeenCalledTimes(3);
  });

  it("drops what is queued or held on cancel", () => {
    const { schedule, resume, cancel } = createDebouncedRefresh(
      refresh,
      isHidden,
    );
    schedule();
    cancel();
    hidden = true;
    schedule();
    vi.advanceTimersByTime(2_000);
    cancel();
    hidden = false;
    resume();
    vi.advanceTimersByTime(60_000);
    expect(refresh).not.toHaveBeenCalled();
  });
});
