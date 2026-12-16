"use client";

import { createContext, useContext } from "react";

import {
  createDateFormatter,
  DEFAULT_DATE_SETTINGS,
  type DateFormatter,
  type DateSettings,
} from "@/lib/datetime";

const DateSettingsContext = createContext<DateSettings>(DEFAULT_DATE_SETTINGS);

/**
 * Carries the workspace's locale and time zone from the staff and portal
 * layouts to every client component under them.
 */
export function DateFormatProvider({
  settings,
  children,
}: {
  settings: DateSettings;
  children: React.ReactNode;
}) {
  return (
    <DateSettingsContext.Provider value={settings}>
      {children}
    </DateSettingsContext.Provider>
  );
}

/** The workspace's date formatter (src/lib/datetime.ts). */
export function useDateFormat(): DateFormatter {
  return createDateFormatter(useContext(DateSettingsContext));
}
