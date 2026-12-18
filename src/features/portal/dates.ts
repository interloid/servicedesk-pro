import type { DateFormatter } from "@/lib/datetime";

/**
 * How the portal's request list and request page say when something
 * happened, in the workspace's locale and time zone (useDateFormat).
 */

/** "today, 3:04 PM", else the date: when a request was opened. */
export function openedLabel(
  iso: string,
  fmt: DateFormatter,
  now = Date.now(),
): string {
  return fmt.daysAgo(iso, now) === 0
    ? `today, ${fmt.time(iso)}`
    : fmt.date(iso);
}

/** "just now", "5 min ago", "3 hours ago", "2 days ago", then the date. */
export function relativeLabel(
  iso: string,
  fmt: DateFormatter,
  now = Date.now(),
): string {
  const minutes = Math.round((now - Date.parse(iso)) / 60_000);

  if (Number.isNaN(minutes)) return fmt.date(iso);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;

  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;

  const days = Math.round(hours / 24);
  if (days < 30) return `${days} ${days === 1 ? "day" : "days"} ago`;

  return fmt.date(iso);
}
