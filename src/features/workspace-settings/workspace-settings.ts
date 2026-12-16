import { z } from "zod";

import { isWorkspaceLocale, type WorkspaceLocale } from "@/lib/datetime";

/** A zone the workspace can pick: from the timezones table. */
export type TimeZoneOption = { code: string; name: string };

/** What Settings > General edits. */
export type WorkspaceGeneral = {
  name: string;
  locale: WorkspaceLocale;
  timeZone: string;
};

export const updateWorkspaceGeneralSchema = z.object({
  locale: z
    .string()
    .refine(isWorkspaceLocale, "Choose a date format from the list."),
  timeZone: z.string().trim().min(1, "Choose a time zone."),
});

export type UpdateWorkspaceGeneralValues = z.infer<
  typeof updateWorkspaceGeneralSchema
>;

export type WorkspaceGeneralResult =
  { ok: true; data: WorkspaceGeneral } | { ok: false; message: string };
