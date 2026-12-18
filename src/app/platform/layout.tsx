import { DemoFrame } from "@/components/shared/demo-banner";
import { DateFormatProvider } from "@/components/shared/date-format-provider";
import { PLATFORM_DATE_SETTINGS } from "@/lib/datetime";
import { SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PlatformSidebar } from "@/features/platform-admin/components/platform-sidebar";
import { PlatformHeader } from "@/features/platform-admin/components/platform-header";
import { requirePlatformAdmin } from "@/features/platform-admin/services/platform-access";

export default async function PlatformLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await requirePlatformAdmin();

  return (
    // UTC across the console: operators match times with log timestamps.
    <DemoFrame>
      <DateFormatProvider settings={PLATFORM_DATE_SETTINGS}>
        {/* A touch wider than the tenant shell so "Subscriptions & Billing"
          fits beside its "Soon" tag. */}
        <SidebarProvider
          className="w-full min-h-[calc(100svh-var(--demo-bar-h,0px))]"
          style={{ "--sidebar-width": "17rem" } as React.CSSProperties}
        >
          <TooltipProvider delayDuration={0}>
            {/* relative: a screen-reader-only label is absolutely positioned, and
            without this it escapes every scroll area below and makes the whole
            document scroll, past the shell into blank space. */}
            <div className="relative flex h-[calc(100dvh-var(--demo-bar-h,0px))] w-full overflow-hidden bg-background text-xs text-slate-800 font-sans antialiased">
              <PlatformSidebar adminName={admin.name} />

              <div className="flex flex-1 flex-col min-w-0 h-full w-full">
                <PlatformHeader
                  adminName={admin.name}
                  adminEmail={admin.email}
                />

                <main className="w-full flex-1 overflow-y-auto p-4 has-data-no-page-scrollbar:scrollbar-none sm:p-6 lg:p-8">
                  {children}
                </main>
              </div>
            </div>
          </TooltipProvider>
        </SidebarProvider>
      </DateFormatProvider>
    </DemoFrame>
  );
}
