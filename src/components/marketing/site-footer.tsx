import Link from "next/link";

import {
  PlatformInitial,
  PlatformName,
} from "@/components/shared/platform-brand";
import { APP_ROUTES } from "@/lib/routes";

const FOOTER_LINK =
  "text-sm text-slate-600 transition-colors hover:text-foreground";

// Root-relative, so they work from every marketing page, not only "/".
const PRODUCT_LINKS = [
  { href: "/#features", label: "Features" },
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#security", label: "Security" },
  { href: "/#pricing", label: "Pricing" },
  { href: "/#faq", label: "FAQ" },
  { href: APP_ROUTES.CASE_STUDY, label: "Case study" },
];

const LEGAL_LINKS = [
  { href: APP_ROUTES.PRIVACY, label: "Privacy" },
  { href: APP_ROUTES.TERMS, label: "Terms" },
];

/** The footer shared by the landing page and the other marketing pages. */
export function SiteFooter({ supportEmail }: { supportEmail?: string | null }) {
  return (
    <footer className="border-t border-border bg-white">
      <div className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-10 md:flex-row">
          <div className="max-w-xs">
            <div className="flex items-center gap-2 font-semibold text-foreground">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-brand-accent text-xs font-bold text-primary-foreground">
                <PlatformInitial />
              </span>
              <span className="font-heading tracking-tight">
                <PlatformName />
              </span>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              A multi-tenant help desk for teams that work to SLAs.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-10 sm:grid-cols-3 sm:gap-16">
            <nav aria-label="Product">
              <p className="text-sm font-semibold text-foreground">Product</p>
              <ul className="mt-4 space-y-3">
                {PRODUCT_LINKS.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className={FOOTER_LINK}>
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>

            <nav aria-label="Account">
              <p className="text-sm font-semibold text-foreground">Account</p>
              <ul className="mt-4 space-y-3">
                <li>
                  <Link href={APP_ROUTES.SETUP} className={FOOTER_LINK}>
                    Create a workspace
                  </Link>
                </li>
                <li>
                  <Link href={APP_ROUTES.LOGIN} className={FOOTER_LINK}>
                    Sign in
                  </Link>
                </li>
                {supportEmail && (
                  <li>
                    <a href={`mailto:${supportEmail}`} className={FOOTER_LINK}>
                      Contact support
                    </a>
                  </li>
                )}
              </ul>
            </nav>

            <nav aria-label="Legal">
              <p className="text-sm font-semibold text-foreground">Legal</p>
              <ul className="mt-4 space-y-3">
                {LEGAL_LINKS.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className={FOOTER_LINK}>
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </div>

        <div className="mt-12 border-t border-border pt-6 text-xs text-slate-500">
          © {new Date().getFullYear()} <PlatformName />. All rights reserved.
        </div>
      </div>
    </footer>
  );
}
