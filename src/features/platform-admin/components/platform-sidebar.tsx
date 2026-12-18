"use client";

import { usePlatformBrand } from "@/components/shared/platform-brand";
import Link from "@/components/shared/hover-prefetch-link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Building2,
  Users,
  Settings,
  CreditCard,
  Layers,
  BarChart3,
  ScrollText,
  Activity,
  PanelLeft,
  TerminalSquare,
  ShieldCheck,
} from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
  SidebarTrigger,
  SidebarFooter,
} from "@/components/ui/sidebar";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

interface PlatformNavItem {
  label: string;
  href: string;
  icon: React.ElementType;
  // No page behind it yet: shown greyed out with a "Soon" tag, not linked.
  comingSoon?: boolean;
}

interface PlatformNavGroup {
  label: string;
  items: PlatformNavItem[];
}

export const PLATFORM_NAV: PlatformNavGroup[] = [
  {
    label: "Manage platform",
    items: [
      { label: "Overview", href: "/platform", icon: LayoutDashboard },
      { label: "Workspaces", href: "/platform/tenants", icon: Building2 },
      { label: "Users", href: "/platform/users", icon: Users },
      { label: "Roles", href: "/platform/roles", icon: ShieldCheck },
    ],
  },
  {
    label: "Billing & product",
    items: [
      {
        label: "Subscriptions & Billing",
        href: "/platform/billing",
        icon: CreditCard,
      },
      {
        label: "Plans & Features",
        href: "/platform/plans",
        icon: Layers,
      },
      {
        label: "Analytics & Reports",
        href: "/platform/analytics",
        icon: BarChart3,
      },
    ],
  },
  {
    label: "Operations",
    items: [
      {
        label: "Audit Logs",
        href: "/platform/audit-logs",
        icon: ScrollText,
      },
      {
        label: "System Health",
        href: "/platform/health",
        icon: Activity,
      },
      {
        label: "Application Logs",
        href: "/platform/logs",
        icon: TerminalSquare,
      },
    ],
  },
  {
    label: "Configuration",
    items: [
      {
        label: "Platform Settings",
        href: "/platform/settings",
        icon: Settings,
      },
    ],
  },
];

const NAV_BUTTON_CLASS = cn(
  "h-10 w-full gap-3 rounded-lg px-3 text-sm font-medium text-slate-600 [&_svg]:text-slate-600",
  "transition-colors hover:bg-slate-100 hover:text-slate-900 hover:[&_svg]:text-slate-900",
  // Active: a light wash of the brand teal, a 3px accent on the leading edge (dropped when the
  // sidebar collapses to icons), brand icon.
  "data-[active=true]:bg-brand-700/10 data-[active=true]:font-semibold data-[active=true]:text-brand-800 data-[active=true]:hover:bg-brand-700/10 data-[active=true]:hover:text-brand-800 data-[active=true]:shadow-[inset_3px_0_0_var(--brand-700)] data-[active=true]:[&_svg]:text-brand-700 data-[active=true]:hover:[&_svg]:text-brand-700",
  "group-data-[collapsible=icon]:data-[active=true]:shadow-none",
  "group-data-[collapsible=icon]:h-10",
  "group-data-[collapsible=icon]:w-10",
  "group-data-[collapsible=icon]:justify-center",
  "group-data-[collapsible=icon]:p-0",
);

export function initialsOf(name: string): string {
  return (
    name
      .split(/[\s@.]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "PA"
  );
}

export function PlatformSidebar({ adminName }: { adminName: string }) {
  const pathname = usePathname();
  const { platformName } = usePlatformBrand();
  const { isMobile, setOpenMobile } = useSidebar();

  return (
    <Sidebar collapsible="icon" className="select-none border-r">
      <SidebarHeader className="h-15 shrink-0 justify-center border-b border-sidebar-border px-3.5 py-0 group-data-[collapsible=icon]:h-auto group-data-[collapsible=icon]:px-2 group-data-[collapsible=icon]:py-3">
        <div className="flex items-center gap-2.5 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:gap-2">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-sidebar-primary text-sm font-extrabold text-sidebar-primary-foreground">
            {platformName.charAt(0).toUpperCase()}
          </div>

          <div className="flex min-w-0 flex-1 flex-col group-data-[collapsible=icon]:hidden">
            <span className="block min-w-0 truncate font-sans text-sm font-bold tracking-tight text-foreground">
              {platformName}
            </span>
            <span className="truncate text-xs text-muted-foreground">
              Platform console
            </span>
          </div>

          <SidebarTrigger
            icon={<PanelLeft />}
            className="hidden size-8 shrink-0 border border-border bg-card text-muted-foreground hover:bg-muted md:flex"
          />
        </div>
      </SidebarHeader>

      <SidebarContent className="gap-5 px-3 py-4 group-data-[collapsible=icon]:px-2 group-data-[collapsible=icon]:py-3">
        {PLATFORM_NAV.map((group) => (
          <SidebarGroup key={group.label} className="gap-1 p-0">
            <SidebarGroupLabel className="h-auto px-3 pb-2 text-[11px] font-semibold tracking-[0.08em] text-slate-400 uppercase group-data-[collapsible=icon]:hidden">
              {group.label}
            </SidebarGroupLabel>

            <SidebarGroupContent>
              <SidebarMenu className="gap-1">
                {group.items.map((item) => {
                  const Icon = item.icon;

                  if (item.comingSoon) {
                    return (
                      <SidebarMenuItem
                        key={item.href}
                        className="group-data-[collapsible=icon]:flex group-data-[collapsible=icon]:justify-center"
                      >
                        <SidebarMenuButton
                          aria-disabled="true"
                          tooltip={`${item.label} (coming soon)`}
                          className={cn(
                            NAV_BUTTON_CLASS,
                            "cursor-default text-muted-foreground/70 hover:bg-transparent hover:text-muted-foreground/70",
                          )}
                        >
                          <Icon
                            className="size-[18px] shrink-0"
                            strokeWidth={1.75}
                          />
                          <span className="truncate group-data-[collapsible=icon]:hidden">
                            {item.label}
                          </span>
                          <span className="ml-auto shrink-0 rounded-sm bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground group-data-[collapsible=icon]:hidden">
                            Soon
                          </span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  }

                  const isActive =
                    pathname === item.href ||
                    (item.href !== "/platform" &&
                      pathname.startsWith(`${item.href}/`));

                  return (
                    <SidebarMenuItem
                      key={item.href}
                      className="group-data-[collapsible=icon]:flex group-data-[collapsible=icon]:justify-center"
                    >
                      <SidebarMenuButton
                        asChild
                        isActive={isActive}
                        tooltip={item.label}
                        className={NAV_BUTTON_CLASS}
                      >
                        <Link
                          href={item.href}
                          className="flex min-w-0 items-center gap-3 group-data-[collapsible=icon]:justify-center"
                          onClick={() => {
                            if (isMobile) {
                              setOpenMobile(false);
                            }
                          }}
                        >
                          <Icon
                            className="size-[18px] shrink-0"
                            strokeWidth={1.75}
                          />
                          <span className="truncate group-data-[collapsible=icon]:hidden">
                            {item.label}
                          </span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-3 group-data-[collapsible=icon]:px-2 group-data-[collapsible=icon]:py-3">
        <div className="flex items-center gap-2.5 rounded-lg bg-slate-50 p-2 ring-1 ring-slate-200/70 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:p-0 group-data-[collapsible=icon]:ring-0">
          <Avatar className="size-8 shrink-0">
            <AvatarFallback className="bg-brand-700 text-xs font-bold text-white">
              {initialsOf(adminName)}
            </AvatarFallback>
          </Avatar>

          <div className="flex min-w-0 flex-1 flex-col group-data-[collapsible=icon]:hidden">
            <span className="truncate text-sm font-semibold text-foreground">
              {adminName}
            </span>
            <span className="truncate text-xs text-muted-foreground">
              Platform Admin
            </span>
          </div>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
