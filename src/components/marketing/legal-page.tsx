import type { ReactNode } from "react";

import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";

/**
 * The frame shared by /privacy and /terms: the marketing header and footer
 * around one readable column of plain text.
 */
export function LegalPage({
  title,
  updated,
  supportEmail,
  children,
}: {
  title: string;
  /** Shown after "Last updated", e.g. "December 16, 2026". */
  updated: string;
  supportEmail?: string | null;
  children: ReactNode;
}) {
  return (
    <div
      data-landing
      className="flex min-h-dvh flex-col justify-between bg-white font-sans text-foreground selection:bg-brand-accent/20 selection:text-brand-accent"
    >
      <SiteHeader />

      <main className="flex-1">
        <article className="mx-auto w-full max-w-3xl px-4 pt-16 pb-20 sm:px-6 sm:pt-24 lg:px-8">
          <h1 className="text-4xl font-bold tracking-tight text-balance text-foreground sm:text-5xl">
            {title}
          </h1>
          <p className="mt-4 text-sm text-slate-500">Last updated {updated}</p>
          <div className="mt-10 space-y-10">{children}</div>
        </article>
      </main>

      <SiteFooter supportEmail={supportEmail} />
    </div>
  );
}

/** One section of a legal page: a heading and its paragraphs. */
export function LegalSection({
  id,
  heading,
  children,
}: {
  id: string;
  heading: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-24">
      <h2
        id={`${id}-heading`}
        className="text-xl font-semibold tracking-tight text-foreground"
      >
        {heading}
      </h2>
      <div className="mt-3 space-y-3 text-base leading-relaxed text-slate-700 [&_li]:pl-1 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
        {children}
      </div>
    </section>
  );
}
