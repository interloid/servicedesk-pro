/**
 * The demo reset schedule, shared by the banner's countdown and its test.
 * pg_cron resets the seeded workspaces visitors changed every `hours` hours
 * from 00:00 UTC, and all of them at 00:00 (see
 * supabase/schemas/functions/46_demo_reset.sql): the times the countdown
 * shows. A reset takes well under a second.
 */
const HOUR_MS = 3_600_000;

/** Whole hours from 1 to 24; anything else means no scheduled reset. */
export function parseResetHours(value: string | undefined): number | null {
  if (!value || !/^\d+$/.test(value.trim())) return null;
  const hours = Number(value);
  return hours >= 1 && hours <= 24 ? hours : null;
}

/** The next reset strictly after `now` (ms since the epoch). */
export function nextResetAt(now: number, hours: number): number {
  const day = Math.floor(now / (24 * HOUR_MS)) * 24 * HOUR_MS;
  for (let at = day; ; at += hours * HOUR_MS) {
    if (at > now) return Math.min(at, day + 24 * HOUR_MS);
  }
}

/** "every hour", "every 6 hours". */
export function describeResetPeriod(hours: number): string {
  return hours === 1 ? "every hour" : `every ${hours} hours`;
}

/** mm:ss under an hour, h:mm:ss above. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mmss = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return h > 0 ? `${h}:${mmss}` : mmss;
}
