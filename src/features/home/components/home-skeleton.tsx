import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DASHBOARD_CARD } from "@/components/shared/dashboard-ui";
import { REPORT_STAT_GRID } from "@/features/reports/components/styles";
import { cn } from "@/lib/utils";

/**
 * The home screen while it loads, mirroring HomeDashboard: the header, five
 * KPI tiles (the paid layout; Free shows four), the status panel and the "My
 * open tickets" list, each bar sized to the line box of the text it stands
 * for, so nothing jumps when the figures land.
 */

function StatSkeleton() {
  return (
    <Card className={cn(DASHBOARD_CARD, "min-w-0 gap-3 p-4 sm:p-5")}>
      <div className="flex items-start justify-between gap-3">
        <Skeleton className="mt-1 h-3.5 w-24 max-w-full" />
        <Skeleton className="size-8 shrink-0 rounded-full" />
      </div>
      <div className="flex flex-col gap-1.5">
        <Skeleton className="h-6.5 w-14" />
        <Skeleton className="h-3 w-28 max-w-full" />
      </div>
    </Card>
  );
}

function PanelSkeleton({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className={cn(DASHBOARD_CARD, "min-w-0 gap-0 p-0", className)}>
      <div className="flex items-start gap-3 px-5 pt-5">
        <Skeleton className="size-9 shrink-0 rounded-full" />
        <div className="flex flex-col gap-1.5 pt-0.5">
          <Skeleton className="h-5 w-40 max-w-full" />
          <Skeleton className="h-3.5 w-52 max-w-full" />
        </div>
      </div>
      {children}
    </Card>
  );
}

const STATUS_WIDTHS = ["w-[70%]", "w-[45%]", "w-[55%]", "w-[25%]"];
const SUBJECT_WIDTHS = ["w-64", "w-52", "w-72", "w-48", "w-60"];

export function HomeSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading home"
      className="h-full overflow-x-hidden overflow-y-auto p-4 sm:p-6 lg:p-8"
    >
      <div className="mx-auto flex flex-col gap-6" aria-hidden>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-9 w-28" />
            <Skeleton className="h-5 w-80 max-w-full" />
          </div>
          <Skeleton className="h-10 w-44 rounded-lg" />
        </div>

        <div className={REPORT_STAT_GRID}>
          {[0, 1, 2, 3, 4].map((i) => (
            <StatSkeleton key={i} />
          ))}
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 xl:grid-cols-3">
          <PanelSkeleton>
            <div className="flex items-center gap-6 p-5">
              <Skeleton className="size-28 shrink-0 rounded-full" />
              <div className="flex flex-1 flex-col gap-2.5">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-5 w-full" />
                ))}
              </div>
            </div>
          </PanelSkeleton>
          <PanelSkeleton>
            <div className="flex flex-col gap-3 p-5">
              <Skeleton className="h-7.5 w-20" />
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-2.5 w-full rounded-full" />
            </div>
          </PanelSkeleton>
          <PanelSkeleton className="lg:col-span-2 xl:col-span-1">
            <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-24 rounded-xl" />
              ))}
            </div>
          </PanelSkeleton>
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
          <div className="flex min-w-0 flex-col gap-6 xl:col-span-2">
            <PanelSkeleton>
              <div className="flex flex-col gap-4 p-5">
                {STATUS_WIDTHS.map((width, i) => (
                  <div key={i} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <Skeleton className="h-5 w-20" />
                      <Skeleton className="h-5 w-6" />
                    </div>
                    <div className="h-2 rounded-full bg-slate-100">
                      <Skeleton className={cn("h-2 rounded-full", width)} />
                    </div>
                  </div>
                ))}
              </div>
            </PanelSkeleton>
            <PanelSkeleton>
              <div className="flex flex-col gap-2.5 p-5">
                {STATUS_WIDTHS.map((width, i) => (
                  <div key={i} className="flex items-center gap-4">
                    <Skeleton className="h-5 w-32" />
                    <div className="h-2 flex-1 rounded-full bg-slate-100">
                      <Skeleton className={cn("h-2 rounded-full", width)} />
                    </div>
                    <Skeleton className="h-5 w-5" />
                  </div>
                ))}
              </div>
            </PanelSkeleton>
          </div>

          <PanelSkeleton className="xl:col-span-3">
            <div className="flex flex-col px-2 pt-3 pb-2">
              {SUBJECT_WIDTHS.map((width, i) => (
                <div key={i} className="flex items-center gap-3 px-3 py-3">
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <Skeleton className={cn("h-5 max-w-full", width)} />
                    <Skeleton className="h-4 w-36 max-w-full" />
                  </div>
                  <Skeleton className="h-6 w-24 shrink-0 rounded-full" />
                </div>
              ))}
            </div>
          </PanelSkeleton>
        </div>
      </div>
    </div>
  );
}
