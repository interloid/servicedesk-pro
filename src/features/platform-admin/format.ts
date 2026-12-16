import { platformDateFormat } from "@/lib/datetime";

// Times are shown in UTC (PLATFORM_DATE_SETTINGS): operators compare them with
// UTC log timestamps, and a fixed zone means the server and browser render the
// same text.

/** "Dec 15, 2026". */
export function formatDate(iso: string | null | undefined): string {
  return platformDateFormat.date(iso);
}

/** "Dec 15, 15:04:05": to the second and on a 24-hour clock, like the logs. */
export function formatDateTime(iso: string | null | undefined): string {
  return platformDateFormat.custom(iso, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value);
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined) return "—";

  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = 0;

  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }

  return `${value >= 10 || unit === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[unit]}`;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}
