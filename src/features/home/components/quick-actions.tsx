"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Layers,
  Plus,
  UserRoundPlus,
  Zap,
  type LucideIcon,
} from "lucide-react";

import Link from "@/components/shared/hover-prefetch-link";
import { DashboardPanel } from "@/components/shared/dashboard-ui";
import CreateTicketSheet from "@/features/tickets/components/create-ticket-sheet";
import { TENANT_ROUTES, tenantPath } from "@/lib/tenancy";
import { cn } from "@/lib/utils";

const TILE =
  "flex min-h-24 flex-col items-center justify-center gap-2.5 rounded-xl border border-brand-100 bg-brand-50/60 px-2 py-4 text-center text-[13px] font-semibold text-foreground transition-colors outline-none hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-ring/50";

function TileBody({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <>
      <Icon
        className="size-5.5 text-brand-700"
        strokeWidth={1.75}
        aria-hidden
      />
      {label}
    </>
  );
}

/**
 * The shortcuts staff reach for most. Create ticket opens the same form as the
 * queue's New ticket, here on the home screen; the rest go to their pages.
 * Add customer is the Customers page's Share customer portal popup, which only
 * a Workspace Admin can use, so only they see it.
 */
export function QuickActions({
  tenantSlug,
  canAddCustomer,
  className,
}: {
  tenantSlug: string;
  canAddCustomer: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);

  const links: { href: string; icon: LucideIcon; label: string }[] = [
    {
      href: tenantPath(tenantSlug, TENANT_ROUTES.TICKETS),
      icon: Layers,
      label: "View queue",
    },
    ...(canAddCustomer
      ? [
          {
            href: `${tenantPath(tenantSlug, TENANT_ROUTES.CUSTOMERS)}?invite=1`,
            icon: UserRoundPlus,
            label: "Add customer",
          },
        ]
      : []),
    {
      href: tenantPath(tenantSlug, `${TENANT_ROUTES.KNOWLEDGE_BASE}/new`),
      icon: BookOpen,
      label: "Write article",
    },
  ];

  return (
    <DashboardPanel icon={Zap} title="Quick actions" className={className}>
      <div
        className={cn(
          "grid grid-cols-2 gap-3",
          canAddCustomer ? "sm:grid-cols-4" : "sm:grid-cols-3",
        )}
      >
        <button
          type="button"
          className={TILE}
          onClick={() => setCreating(true)}
        >
          <TileBody icon={Plus} label="Create ticket" />
        </button>
        {links.map((link) => (
          <Link key={link.label} href={link.href} className={TILE}>
            <TileBody icon={link.icon} label={link.label} />
          </Link>
        ))}
      </div>

      <CreateTicketSheet
        open={creating}
        onOpenChange={setCreating}
        tenant={tenantSlug}
        onCreated={(id) =>
          router.push(tenantPath(tenantSlug, `${TENANT_ROUTES.TICKETS}/${id}`))
        }
      />
    </DashboardPanel>
  );
}
