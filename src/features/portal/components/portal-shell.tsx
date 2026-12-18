import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { BrandTheme } from "@/components/shared/layout/brand-theme";
import { PortalChatWidget } from "@/features/chatbot/components/portal-chat-widget";
import { PORTAL_ROUTES, portalPath } from "@/features/portal/portal";
import { APP_ROUTES } from "@/lib/routes";
import type {
  PortalCustomer,
  PortalSupportHours,
  PortalTenant,
} from "@/features/portal/portal";
import { PortalHeaderNav } from "@/features/portal/components/portal-header-nav";
import {
  PortalGuestMenu,
  PortalUserMenu,
} from "@/features/portal/components/portal-user-menu";
import { cn } from "@/lib/utils";

/**
 * The portal wears the tenant's brand, not ours: BrandTheme rewrites the
 * --brand-* custom properties from branding_json, so the header bar and every
 * primary button below pick up the customer's supplier colour without a single
 * hard-coded hex in this tree.
 */
export function PortalShell({
  tenant,
  customer,
  supportHours,
  chatEnabled = false,
  children,
}: {
  tenant: PortalTenant;
  customer?: PortalCustomer | null;
  supportHours: PortalSupportHours;
  /** Show the support assistant. Signed-in customers only. */
  chatEnabled?: boolean;
  children: ReactNode;
}) {
  return (
    // A page marked `data-portal-fill` (the request thread, laid out as a chat
    // window) gets exactly one screen: the shell stops growing with its
    // content, <main> hands its child the height left over, and only the
    // thread inside scrolls. The min-h keeps a short landscape phone usable
    // -- below it the page scrolls as any other would.
    // bg-background, not a fixed tint: BrandTheme points --background at the
    // tenant's background colour, which a hard-coded shade never showed.
    // data-portal-root: the page scrollbar is styled for the portal in
    // globals.css (a full-width, visible bar instead of the app's thin one).
    <div
      data-portal-root
      className="group/portal flex min-h-[calc(100dvh-var(--demo-bar-h,0px))] flex-col bg-background has-data-portal-fill:h-[calc(100dvh-var(--demo-bar-h,0px))] has-data-portal-fill:min-h-136"
    >
      <BrandTheme
        primary={tenant.primaryColor}
        text={tenant.textColor}
        background={tenant.backgroundColor}
      />

      <PortalHeader tenant={tenant} customer={customer} />

      {/* flex-col is what lets PortalCentered's flex-1 fill this element, so
          the sign-in and confirmation cards can centre in the space between the
          header and the footer. Every page renders a single child here, so
          column flex is otherwise indistinguishable from block flow. Don't drop
          it without checking those three screens still centre. */}
      {/* h-full + overflow-auto: main is its own scroll container; pb-2.5!
          (10px) at every breakpoint, over the py-* values above. */}
      {/* Phones only: with the assistant on, the bottom padding is the
          launcher's footprint (size-14 + bottom-4), so at the end of the page
          the launcher rests on the footer without covering the last row
          (pagination, a submit button). From sm up the usual 10px stays. The
          thread page hides the launcher, so it keeps 10px too. */}
      <main
        className={cn(
          "flex h-full flex-1 flex-col overflow-auto px-4 py-8 pb-2.5! sm:px-5 md:px-6 md:py-12 group-has-data-portal-fill/portal:min-h-0 group-has-data-portal-fill/portal:py-4 md:group-has-data-portal-fill/portal:py-6",
          chatEnabled &&
            customer &&
            "pb-20! sm:pb-2.5! group-has-data-portal-fill/portal:pb-2.5!",
        )}
      >
        {children}
      </main>

      <PortalFooter tenant={tenant} supportHours={supportHours} />

      {chatEnabled && customer ? (
        <PortalChatWidget
          slug={tenant.slug}
          customerId={customer.id}
          customerName={customer.fullName}
        />
      ) : null}
    </div>
  );
}

function PortalHeader({
  tenant,
  customer,
}: {
  tenant: PortalTenant;
  customer?: PortalCustomer | null;
}) {
  return (
    // `border-current/15`, not a fixed dark or light hairline: currentColor is
    // already the readable foreground for this brand, so the edge stays visible
    // whether the tenant picked navy or pale yellow.
    <header className="sticky top-0 z-40 border-b border-current/15 bg-brand-accent text-brand-accent-foreground shadow-[0_1px_0_rgba(15,23,42,0.04),0_4px_16px_rgba(15,23,42,0.06)]">
      {/* Same max width as the footer, so the logo and the footer's name
          line up on a wide screen instead of sitting at opposite gutters. */}
      <div className="mx-auto flex h-15 w-full max-w-7xl items-center gap-3 px-4 sm:h-16 sm:gap-6 sm:px-5 md:px-6">
        <Link
          href={portalPath(tenant.slug, PORTAL_ROUTES.REQUESTS)}
          // The colour is set here, not inherited from the header. globals.css
          // carries `a { @apply text-primary }`, and --primary IS the brand
          // colour, so an anchor on the brand bar would vanish into it. The
          // hover variant is needed for the same reason.
          className="flex min-w-0 items-center gap-3 rounded-md text-brand-accent-foreground outline-none hover:text-brand-accent-foreground focus-visible:ring-2 focus-visible:ring-current/60"
        >
          {/* Switched off in branding: no logo and no initial tile either --
              the name alone still reads as the workspace. */}
          {tenant.showLogoOnPortal ? (
            <TenantMark
              tenant={tenant}
              className="bg-current/15 ring-1 ring-current/20"
            />
          ) : null}

          {/* min-w-0 + truncate so a long workspace name shortens instead of
              squeezing the actions off the right edge on a narrow screen. */}
          <span className="flex min-w-0 items-center gap-2.5">
            <span className="min-w-0 truncate text-base font-bold tracking-tight">
              {tenant.name}
            </span>
            <span
              aria-hidden
              className="hidden h-4 w-px shrink-0 bg-current/30 sm:block"
            />
            <span className="hidden shrink-0 text-sm font-medium text-current/80 sm:inline">
              Support
            </span>
            <span className="sr-only sm:hidden"> Support</span>
          </span>
        </Link>

        <div className="ml-auto flex shrink-0 items-center gap-1.5 self-stretch sm:gap-4">
          <PortalHeaderNav
            tenantSlug={tenant.slug}
            signedIn={Boolean(customer)}
          />

          {customer ? (
            <>
              <span
                aria-hidden
                className="hidden h-6 w-px bg-current/20 sm:block"
              />
              <PortalUserMenu tenantSlug={tenant.slug} customer={customer} />
            </>
          ) : (
            <PortalGuestMenu tenantSlug={tenant.slug} />
          )}
        </div>
      </div>
    </header>
  );
}

/**
 * One line. The design called for a logo, a tagline, a Support column and a
 * phone disclosure; of everything in those, the only two things not already
 * reachable elsewhere were the tenant's name and its support hours -- the guest
 * menu carries both footer links and the header carries Help centre from sm up.
 * So the name and the hours are what stayed, plus links to the privacy
 * notice and terms, which disclose the AI provider behind the assistant.
 *
 * The band is still the fixed dark one rather than the brand colour: the header
 * already carries the brand, and a second brand bar would fight whatever the
 * tenant picked. slate-400 on slate-900 is 6.9:1, so the small print stays
 * readable.
 */
function PortalFooter({
  tenant,
  supportHours,
}: {
  tenant: PortalTenant;
  supportHours: PortalSupportHours;
}) {
  const details = [supportHours.hours].filter((detail): detail is string =>
    Boolean(detail),
  );

  const items = [
    <span key="name" className="font-semibold text-white">
      {tenant.name} Support
    </span>,
    ...details.map((detail, index) => (
      <span key={`detail-${index}`}>{detail}</span>
    )),
    // The platform's notices, not the workspace's: they say which services
    // (hosting, error reporting, the AI provider) handle what customers send.
    // slate-400 on slate-900, like the rest of the line; the color is set on
    // the anchor because globals.css gives every <a> the brand colour.
    <Link
      key="privacy"
      href={APP_ROUTES.PRIVACY}
      className="text-slate-400 underline-offset-2 hover:text-white hover:underline"
    >
      Privacy
    </Link>,
    <Link
      key="terms"
      href={APP_ROUTES.TERMS}
      className="text-slate-400 underline-offset-2 hover:text-white hover:underline"
    >
      Terms
    </Link>,
  ];

  return (
    // Off on a phone under a full-screen thread: there it wraps to several
    // lines, every one taken from the conversation.
    <footer className="bg-slate-900 text-slate-400 max-md:group-has-data-portal-fill/portal:hidden">
      <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-5 md:px-6">
        {/* flex-wrap rather than one forced line: at 320px the hours and the
            urgent target do not both fit, and truncating them would drop the
            only information the footer carries. Each item sits in its own
            nowrap row together with the separator that follows it, so a wrap
            can never orphan a "·" at the start of a line. */}
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          {items.map((item, index) => (
            <span key={index} className="flex items-center gap-2">
              {item}
              {index < items.length - 1 ? (
                <span aria-hidden className="text-slate-600">
                  ·
                </span>
              ) : null}
            </span>
          ))}
        </p>
      </div>
    </footer>
  );
}

/** The tenant's logo, or its initial on a tinted square when there is none. */
function TenantMark({
  tenant,
  className,
}: {
  tenant: PortalTenant;
  className?: string;
}) {
  if (tenant.logoUrl) {
    return (
      <Image
        src={tenant.logoUrl}
        alt=""
        width={32}
        height={32}
        className="size-8 shrink-0 rounded-md object-cover"
      />
    );
  }

  return (
    <span
      aria-hidden
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-md text-sm font-extrabold",
        className,
      )}
    >
      {tenant.initial}
    </span>
  );
}

/**
 * Centres one block in whatever space the page has left: horizontally, and
 * vertically when there is room to spare.
 *
 * `flex-1` is what fills the space, and it only works because <main> is a
 * column flex container. A percentage (min-h-full) would not: main is a flex-1
 * item in the shell's min-h-dvh column, so it has a used height but no height
 * property, and the percentage has nothing to resolve against. The flex
 * algorithm measures against the used height instead, which is why the stage
 * grows here where min-h-full quietly did nothing.
 *
 * The vertical centring is `my-auto` on the child rather than justify-center
 * on this element. Auto margins collapse to zero once the block is taller than
 * the space; justify-center keeps pushing, which puts the top of the card
 * above the scroll origin -- the page cannot scroll back up to it, so on a
 * short window the heading is simply unreachable.
 *
 * That centres the block between the header and the footer rather than in the
 * raw viewport, which is a few px above true centre now that the footer is a
 * one-line band.
 */
export function PortalCentered({
  width,
  children,
}: {
  width: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("mx-auto flex w-full flex-1 flex-col", width)}>
      <div className="my-auto w-full">{children}</div>
    </div>
  );
}

/** The centred one-card layout every sign-in and onboarding screen uses. */
export function PortalCard({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "mx-auto w-full max-w-120 rounded-2xl border bg-card p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_rgba(15,23,42,0.06)] sm:p-8",
        className,
      )}
    >
      {children}
    </div>
  );
}
