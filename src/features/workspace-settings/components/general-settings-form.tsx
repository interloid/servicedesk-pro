"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, Globe2, LockKeyhole, Settings2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DASHBOARD_BUTTON,
  DASHBOARD_CARD,
  DashboardPageHeader,
} from "@/components/shared/dashboard-ui";
import {
  createDateFormatter,
  WORKSPACE_LOCALES,
  type WorkspaceLocale,
} from "@/lib/datetime";
import { cn } from "@/lib/utils";

import { updateWorkspaceGeneralAction } from "../workspace-settings-actions";
import type { TimeZoneOption, WorkspaceGeneral } from "../workspace-settings";

const PAGE_BUTTON = `${DASHBOARD_BUTTON} gap-1.5 text-sm`;
const PAGE_BUTTON_PRIMARY = `${PAGE_BUTTON} bg-brand-accent text-brand-accent-foreground hover:bg-brand-accent/90`;
const FIELD_CLASS = "h-10 w-full rounded-lg text-sm";

/** A fixed moment for the preview, so the server and browser show the same. */
const SAMPLE_AT = Date.UTC(2027, 2, 9, 14, 30);

/**
 * Settings > General: how the workspace writes dates. One locale and one zone
 * for everybody, so an agent and their customer read the same date.
 */
export function GeneralSettingsForm({
  tenantSlug,
  initial,
  timeZones,
  canEdit,
}: {
  tenantSlug: string;
  initial: WorkspaceGeneral;
  timeZones: TimeZoneOption[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [locale, setLocale] = useState<WorkspaceLocale>(initial.locale);
  const [timeZone, setTimeZone] = useState(initial.timeZone);
  const [pending, startTransition] = useTransition();

  const dirty = locale !== saved.locale || timeZone !== saved.timeZone;
  // A zone saved before the list had it still shows, rather than a blank.
  const zones = timeZones.some((z) => z.code === saved.timeZone)
    ? timeZones
    : [{ code: saved.timeZone, name: saved.timeZone }, ...timeZones];
  const preview = createDateFormatter({ locale, timeZone });

  const save = () => {
    startTransition(async () => {
      const result = await updateWorkspaceGeneralAction(tenantSlug, {
        locale,
        timeZone,
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setSaved(result.data);
      toast.success("Settings saved", {
        description: "Dates now follow the new format everywhere.",
      });
      router.refresh();
    });
  };

  return (
    <div className="h-full overflow-y-auto p-4 font-sans text-slate-900 sm:p-6 lg:p-8 dark:text-foreground">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <DashboardPageHeader
          eyebrow="Settings"
          icon={Settings2}
          title="General"
          description={`How ${saved.name} writes dates and times, for your team and your customers.`}
          action={
            canEdit ? (
              <Button
                onClick={save}
                disabled={pending || !dirty}
                className={PAGE_BUTTON_PRIMARY}
              >
                {pending ? "Saving…" : "Save changes"}
              </Button>
            ) : undefined
          }
        />

        {!canEdit && (
          <p className="flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-3 text-sm text-slate-600 dark:text-muted-foreground">
            <LockKeyhole
              className="size-4 shrink-0 text-slate-400"
              aria-hidden
            />
            Only a Workspace Admin can change these settings.
          </p>
        )}

        <section
          className={cn(DASHBOARD_CARD, "flex flex-col gap-5 p-4 sm:p-5")}
        >
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-700/20 dark:text-brand-100">
              <Globe2 className="size-4.5" strokeWidth={1.75} aria-hidden />
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <h2 className="font-heading text-[15px] font-bold tracking-tight text-foreground">
                Dates and time zone
              </h2>
              <p className="text-sm text-muted-foreground">
                Used on every page, in the customer portal, and on invoices and
                email.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ws-locale" className="text-sm font-semibold">
                Date format
              </Label>
              <Select
                value={locale}
                onValueChange={(v) => setLocale(v as WorkspaceLocale)}
                disabled={!canEdit || pending}
              >
                <SelectTrigger id="ws-locale" className={FIELD_CLASS}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  className="w-(--radix-select-trigger-width)"
                >
                  {WORKSPACE_LOCALES.map((l) => (
                    <SelectItem key={l.code} value={l.code}>
                      {l.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ws-time-zone" className="text-sm font-semibold">
                Time zone
              </Label>
              <Select
                value={timeZone}
                onValueChange={setTimeZone}
                disabled={!canEdit || pending}
              >
                <SelectTrigger id="ws-time-zone" className={FIELD_CLASS}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  className="max-h-[50vh] w-(--radix-select-trigger-width)"
                >
                  {zones.map((z) => (
                    <SelectItem key={z.code} value={z.code}>
                      {z.name === z.code ? z.code : `${z.name} (${z.code})`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div
            className="flex items-start gap-3 rounded-xl border border-border bg-slate-50/60 px-4 py-3 dark:bg-muted/40"
            aria-live="polite"
          >
            <CalendarClock
              className="mt-0.5 size-4 shrink-0 text-slate-400"
              aria-hidden
            />
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-muted-foreground">Date</dt>
              <dd className="font-medium">{preview.date(SAMPLE_AT)}</dd>
              <dt className="text-muted-foreground">Date and time</dt>
              <dd className="font-medium">
                {preview.dateTime(SAMPLE_AT)} ({preview.timeZoneName(SAMPLE_AT)}
                )
              </dd>
            </dl>
          </div>
        </section>
      </div>
    </div>
  );
}
