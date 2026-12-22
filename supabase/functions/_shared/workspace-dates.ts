/**
 * Dates in a workspace's own locale and time zone (tenants.locale and
 * tenants.time_zone), as the app writes them (src/lib/datetime.ts), so an
 * invoice or a reminder reads the same as the billing page.
 */
export type WorkspaceDates = { locale: string; timeZone: string };

export const DEFAULT_WORKSPACE_DATES: WorkspaceDates = {
  locale: "en-US",
  timeZone: "UTC",
};

/** A tenants row's settings; anything unreadable falls back to en-US / UTC. */
export function workspaceDates(
  row: { locale?: string | null; time_zone?: string | null } | null,
): WorkspaceDates {
  const locale = row?.locale || DEFAULT_WORKSPACE_DATES.locale;
  const timeZone = row?.time_zone || DEFAULT_WORKSPACE_DATES.timeZone;
  try {
    new Intl.DateTimeFormat(locale, { timeZone });
    return { locale, timeZone };
  } catch {
    return DEFAULT_WORKSPACE_DATES;
  }
}

/**
 * "Jul 16, 2026" (or "July 16, 2026" with month "long"). A bare calendar day
 * ("2026-07-16") is shown as that day, never moved by the zone.
 */
export function formatWorkspaceDate(
  value: string,
  dates: WorkspaceDates,
  month: "short" | "long" = "short",
): string {
  const calendarDay = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(calendarDay ? `${value}T12:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return value.substring(0, 10);
  return new Intl.DateTimeFormat(dates.locale, {
    month,
    day: "numeric",
    year: "numeric",
    timeZone: calendarDay ? "UTC" : dates.timeZone,
  }).format(date);
}
