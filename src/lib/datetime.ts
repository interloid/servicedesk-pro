/**
 * The one way the app writes a date or a time.
 *
 * Every date follows the workspace's locale and time zone (tenants.locale,
 * tenants.time_zone), so an agent and their customer read the same moment the
 * same way. The staff app gets a formatter from useDateFormat() (client) or
 * getWorkspaceDateFormat() (server); the portal and billing do the same.
 *
 * Both settings are explicit, never the viewer's browser, so the server
 * render and the hydrated page produce the same text.
 *
 * Not for time-zone arithmetic (SLA calendars, report bucketing): those parse
 * formatToParts output and keep their own fixed-locale formatters.
 */

/** English only: the UI is English, and the locale sets date order and clock. */
export const WORKSPACE_LOCALES = [
  { code: "en-US", label: "English (United States)" },
  { code: "en-GB", label: "English (United Kingdom)" },
  { code: "en-IN", label: "English (India)" },
  { code: "en-AU", label: "English (Australia)" },
  { code: "en-CA", label: "English (Canada)" },
  { code: "en-IE", label: "English (Ireland)" },
  { code: "en-NZ", label: "English (New Zealand)" },
  { code: "en-SG", label: "English (Singapore)" },
  { code: "en-ZA", label: "English (South Africa)" },
] as const;

export type WorkspaceLocale = (typeof WORKSPACE_LOCALES)[number]["code"];

export type DateSettings = { locale: WorkspaceLocale; timeZone: string };

/** A workspace that has never chosen: the database defaults. */
export const DEFAULT_DATE_SETTINGS: DateSettings = {
  locale: "en-US",
  timeZone: "UTC",
};

/**
 * The platform console and support threads: UTC, so operators can match
 * times with UTC log timestamps and both sides of a request agree.
 */
export const PLATFORM_DATE_SETTINGS: DateSettings = {
  locale: "en-US",
  timeZone: "UTC",
};

export function isWorkspaceLocale(value: unknown): value is WorkspaceLocale {
  return WORKSPACE_LOCALES.some((l) => l.code === value);
}

export function isValidTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** Settings from a database row; anything unusable falls back to the default. */
export function toDateSettings(
  locale: string | null | undefined,
  timeZone: string | null | undefined,
): DateSettings {
  return {
    locale: isWorkspaceLocale(locale) ? locale : DEFAULT_DATE_SETTINGS.locale,
    timeZone: isValidTimeZone(timeZone)
      ? timeZone
      : DEFAULT_DATE_SETTINGS.timeZone,
  };
}

/**
 * The supported locale matching a browser's languages, for a new workspace:
 * the first exact match ("en-GB"), else en-US (plain "en", other languages).
 */
export function closestWorkspaceLocale(
  languages: readonly string[] | string | null | undefined,
): WorkspaceLocale {
  const list = typeof languages === "string" ? [languages] : (languages ?? []);
  for (const language of list) {
    const match = WORKSPACE_LOCALES.find(
      (l) => l.code.toLowerCase() === language.toLowerCase(),
    );
    if (match) return match.code;
  }
  return DEFAULT_DATE_SETTINGS.locale;
}

export type DateInput = string | number | Date | null | undefined;

/** What a missing or unreadable date shows. */
export const NO_DATE = "—";

function toTime(value: DateInput): number | null {
  if (value === null || value === undefined || value === "") return null;
  const time =
    value instanceof Date
      ? value.getTime()
      : typeof value === "number"
        ? value
        : Date.parse(value);
  return Number.isNaN(time) ? null : time;
}

const DAY_MS = 86_400_000;

export type DateFormatter = {
  readonly settings: DateSettings;
  /** "Dec 15, 2026" (en-US), "15 Dec 2026" (en-GB). */
  date(value: DateInput): string;
  /** "December 15, 2026", "15 December 2026". */
  dateLong(value: DateInput): string;
  /** "Dec 15, 2026, 3:04 PM", "15 Dec 2026, 15:04". */
  dateTime(value: DateInput): string;
  /** "3:04 PM", "15:04". */
  time(value: DateInput): string;
  /** "Dec 15", "15 Dec". */
  monthDay(value: DateInput): string;
  /** "Mon" or "Monday". */
  weekday(value: DateInput, width?: "short" | "long"): string;
  /** "December 2026", or "Dec 2026" when short. */
  monthYear(value: DateInput, width?: "short" | "long"): string;
  /**
   * A calendar day stored as "2026-12-25" (a holiday, a billing date): shown
   * as that day everywhere, never shifted by a time zone.
   */
  calendarDate(
    value: string | null | undefined,
    width?: "short" | "long",
  ): string;
  /** "EST", "GMT+5:30": the zone's name at that moment, for labels. */
  timeZoneName(value?: DateInput): string;
  /** "2026-12-15": the day it falls on in the workspace's zone. */
  dayKey(value: DateInput): string | null;
  /** Whole days from `value` to `now` in the workspace's zone; 0 is today. */
  daysAgo(value: DateInput, now?: number): number | null;
  /** Chat divider: "Today", "Yesterday", "Tuesday" this week, else the date. */
  chatDay(value: DateInput, now?: number): string;
  /** Anything else, still in the workspace's locale and zone. */
  custom(value: DateInput, options: Intl.DateTimeFormatOptions): string;
};

const cache = new Map<string, DateFormatter>();

/** A formatter for these settings; one instance per locale and zone. */
export function createDateFormatter(
  settings: DateSettings = DEFAULT_DATE_SETTINGS,
): DateFormatter {
  const { locale, timeZone } = toDateSettings(
    settings.locale,
    settings.timeZone,
  );
  const key = `${locale}|${timeZone}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const intls = new Map<string, Intl.DateTimeFormat>();
  const intl = (options: Intl.DateTimeFormatOptions, zone = timeZone) => {
    const id = `${zone}|${JSON.stringify(options)}`;
    let f = intls.get(id);
    if (!f) {
      f = new Intl.DateTimeFormat(locale, { ...options, timeZone: zone });
      intls.set(id, f);
    }
    return f;
  };
  const format = (
    value: DateInput,
    options: Intl.DateTimeFormatOptions,
    zone?: string,
  ) => {
    const time = toTime(value);
    return time === null ? NO_DATE : intl(options, zone).format(time);
  };

  const DATE: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "short",
    year: "numeric",
  };
  const TIME: Intl.DateTimeFormatOptions = {
    hour: "numeric",
    minute: "2-digit",
  };

  // en-CA writes ISO order (2026-12-15), whatever the workspace's locale.
  const dayKeyFormat = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone,
  });
  const dayKey = (value: DateInput) => {
    const time = toTime(value);
    return time === null ? null : dayKeyFormat.format(time);
  };
  const daysAgo = (value: DateInput, now = Date.now()) => {
    const then = dayKey(value);
    const today = dayKey(now);
    if (!then || !today) return null;
    return Math.round((Date.parse(today) - Date.parse(then)) / DAY_MS);
  };

  const formatter: DateFormatter = {
    settings: { locale, timeZone },
    date: (value) => format(value, DATE),
    dateLong: (value) => format(value, { ...DATE, month: "long" }),
    dateTime: (value) => format(value, { ...DATE, ...TIME }),
    time: (value) => format(value, TIME),
    monthDay: (value) => format(value, { day: "numeric", month: "short" }),
    weekday: (value, width = "short") => format(value, { weekday: width }),
    monthYear: (value, width = "long") =>
      format(value, { month: width, year: "numeric" }),
    calendarDate: (value, width = "short") => {
      const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? "");
      if (!match) return NO_DATE;
      const [, y, m, d] = match.map(Number);
      // Midday UTC, read in UTC: the stored day whatever the zone.
      return format(
        Date.UTC(y, m - 1, d, 12),
        width === "long" ? { ...DATE, month: "long" } : DATE,
        "UTC",
      );
    },
    timeZoneName: (value = Date.now()) => {
      const time = toTime(value);
      if (time === null) return timeZone;
      return (
        intl({ timeZoneName: "short" })
          .formatToParts(time)
          .find((p) => p.type === "timeZoneName")?.value ?? timeZone
      );
    },
    dayKey,
    daysAgo,
    chatDay: (value, now = Date.now()) => {
      const days = daysAgo(value, now);
      if (days === null) return NO_DATE;
      if (days === 0) return "Today";
      if (days === 1) return "Yesterday";
      if (days > 1 && days < 7) return format(value, { weekday: "long" });
      const sameYear = dayKey(value)?.slice(0, 4) === dayKey(now)?.slice(0, 4);
      return sameYear
        ? format(value, { day: "numeric", month: "short" })
        : format(value, DATE);
    },
    custom: (value, options) => format(value, options),
  };

  cache.set(key, formatter);
  return formatter;
}

/** The platform console's formatter (UTC). */
export const platformDateFormat = createDateFormatter(PLATFORM_DATE_SETTINGS);
