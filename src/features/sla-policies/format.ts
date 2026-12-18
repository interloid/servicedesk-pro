import type { DateFormatter } from "@/lib/datetime";
import { BusinessHoursOption, SlaHoliday, WEEK_DAYS } from "./types/types";

/**
 * Display helpers shared by the list and the editor. Dates come out in the
 * workspace's locale and zone (DateFormatter), the same on server and browser.
 */

/** "Mon – Fri" for a contiguous run, otherwise "Mon, Wed, Fri". */
export function formatWorkingDays(days: string[]): string {
  const sorted = WEEK_DAYS.filter((d) => days.includes(d));
  if (sorted.length === 0) return "No working days";
  if (sorted.length === 7) return "Every day";

  const first = WEEK_DAYS.indexOf(sorted[0]);
  const contiguous = sorted.every((d, i) => WEEK_DAYS.indexOf(d) === first + i);

  return contiguous && sorted.length > 2
    ? `${sorted[0]} – ${sorted[sorted.length - 1]}`
    : sorted.join(", ");
}

/** "09:00 – 18:00 (Asia/Kolkata)". */
export function formatWorkingHours(hours: BusinessHoursOption): string {
  if (!hours.dayStart || !hours.dayEnd) return "Not set";
  const range = `${hours.dayStart} – ${hours.dayEnd}`;
  return hours.timezone ? `${range} (${hours.timezone})` : range;
}

/** "Jan 1, 2027": a calendar day, so never moved by a time zone. */
export function formatHolidayDate(h: SlaHoliday, dates: DateFormatter): string {
  return dates.calendarDate(h.date);
}

/** "Oct 6, 2026" for a timestamp, or "—" when it can't be read. */
export function formatUpdatedDate(iso: string, dates: DateFormatter): string {
  return dates.date(iso);
}
