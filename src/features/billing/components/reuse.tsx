import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { ReactNode } from "react";
import { X } from "lucide-react";
import { IconType, PillTone } from "../types";

const INVOICES_PER_PAGE = 5;
const PILL_TONES: Record<
  PillTone,
  { pill: string; dot: string; text: string }
> = {
  emerald: {
    pill: "bg-emerald-50 text-emerald-700 ring-emerald-600/15 dark:bg-emerald-950/60 dark:text-emerald-300",
    dot: "bg-emerald-500",
    text: "text-emerald-700",
  },
  sky: {
    pill: "bg-sky-50 text-sky-700 ring-sky-600/15 dark:bg-sky-950/60 dark:text-sky-300",
    dot: "bg-sky-500",
    text: "text-sky-700",
  },
  amber: {
    pill: "bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-300",
    dot: "bg-amber-500",
    text: "text-amber-800",
  },
  red: {
    pill: "bg-red-50 text-red-700 ring-red-600/15 dark:bg-red-950/60 dark:text-red-300",
    dot: "bg-red-500",
    text: "text-red-700",
  },
  slate: {
    pill: "bg-slate-100 text-slate-600 ring-slate-500/15",
    dot: "bg-slate-400",
    text: "text-slate-500",
  },
};

/** Round icon tints, from the palette the platform pages use. */
const ICON_TONES = {
  teal: "bg-brand-50 text-brand-700",
  blue: "bg-sky-50 text-sky-600 dark:bg-sky-950 dark:text-sky-300",
  violet:
    "bg-violet-50 text-violet-600 dark:bg-violet-950 dark:text-violet-300",
  amber: "bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-300",
} as const;

type IconTone = keyof typeof ICON_TONES;

export function IconTile({
  icon: Icon,
  tone,
}: {
  icon: IconType;
  tone: IconTone;
}) {
  return (
    <span
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-full",
        ICON_TONES[tone],
      )}
    >
      <Icon className="size-5" />
    </span>
  );
}

export function StatusPill({ tone, label }: { tone: PillTone; label: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center rounded-md px-2 text-xs font-semibold whitespace-nowrap ring-1 ring-inset",
        PILL_TONES[tone].pill,
      )}
    >
      {label}
    </span>
  );
}

export function StatusText({
  tone,
  children,
}: {
  tone: PillTone;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 font-semibold",
        PILL_TONES[tone].text,
      )}
    >
      {children}
    </span>
  );
}

export function DetailRow({
  icon: Icon,
  label,
  value,
}: {
  icon: IconType;
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="flex items-center gap-2.5 text-slate-500">
        <Icon className="size-4 text-slate-400" />
        {label}
      </dt>
      <dd className="text-right font-semibold text-foreground tabular-nums">
        {value}
      </dd>
    </div>
  );
}

const HEADER_ICON_TONES = {
  teal: "bg-brand-soft text-brand-ink",
  blue: "bg-sky-50 text-sky-600 dark:bg-sky-950 dark:text-sky-300",
  violet:
    "bg-violet-50 text-violet-600 dark:bg-violet-950 dark:text-violet-300",
  amber: "bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-300",
} as const;

export function DashboardCard({
  icon: Icon,
  iconTone,
  label,
  aside,
  children,
  footer,
}: {
  icon: IconType;
  iconTone: IconTone;
  label: string;
  /** Shown at the right of the card header (a status pill, say). */
  aside?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <section className="group/card relative flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-shadow duration-200 hover:shadow-[0_6px_20px_-8px_rgba(15,23,42,0.14)]">
      <header className="flex items-center gap-3 border-b border-border px-5 py-3.5">
        <span
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-lg",
            HEADER_ICON_TONES[iconTone],
          )}
        >
          <Icon className="size-4" />
        </span>
        <h2 className="min-w-0 flex-1 truncate font-heading text-sm leading-snug font-bold tracking-tight text-foreground">
          {label}
        </h2>
        {aside}
      </header>
      <div className="flex flex-1 flex-col px-5 py-5">{children}</div>
      {footer && (
        <div className="flex flex-col gap-3 border-t border-border bg-slate-50/60 px-5 py-3.5 sm:flex-row sm:flex-wrap dark:bg-muted/20 [&>button]:w-full [&>button]:lg:h-9 [&>button]:lg:w-auto">
          {footer}
        </div>
      )}
    </section>
  );
}

/** A small labelled figure, for the stat tiles inside a card. */
export function StatTile({
  label,
  value,
  className,
}: {
  label: string;
  value: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-xl border border-border bg-slate-50/70 px-3 py-2.5 dark:bg-muted/30",
        className,
      )}
    >
      <dt className="truncate text-[11px] font-semibold tracking-[0.06em] text-slate-500 uppercase">
        {label}
      </dt>
      <dd className="mt-1 font-heading text-lg leading-none font-bold text-foreground tabular-nums">
        {value}
      </dd>
    </div>
  );
}

export function NoticeBanner({
  tone,
  icon: Icon,
  title,
  description,
  action,
  onDismiss,
}: {
  tone: "amber" | "red" | "emerald";
  icon: IconType;
  title: ReactNode;
  description: ReactNode;
  action?: ReactNode;
  onDismiss?: () => void;
}) {
  const styles =
    tone === "red"
      ? {
          box: "border-red-200! bg-red-50 dark:border-red-900/60! dark:bg-red-950/40",
          tile: "bg-white text-red-600 ring-1 ring-red-200 dark:bg-red-950 dark:ring-red-900/60",
          title: "text-red-950",
          text: "text-red-800",
        }
      : tone === "emerald"
        ? {
            box: "border-emerald-200! bg-emerald-50 dark:border-emerald-900/60! dark:bg-emerald-950/40",
            tile: "bg-white text-emerald-600 ring-1 ring-emerald-200 dark:bg-emerald-950 dark:ring-emerald-900/60",
            title: "text-emerald-950",
            text: "text-emerald-800",
          }
        : {
            box: "border-amber-200! bg-amber-50 dark:border-amber-900/60! dark:bg-amber-950/40",
            tile: "bg-white text-amber-600 ring-1 ring-amber-200 dark:bg-amber-950 dark:ring-amber-900/60",
            title: "text-amber-950",
            text: "text-amber-800",
          };

  return (
    <div
      className={cn(
        "relative w-full rounded-xl border",
        "px-4 py-3",
        "sm:px-5 sm:py-4",
        styles.box,
      )}
    >
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notice"
          className={cn(
            "absolute right-2 top-2 z-20",

            // MD+
            "md:right-3 md:top-1/2 md:-translate-y-1/2",

            "flex size-7 shrink-0 items-center justify-center rounded-md",
            "text-current/60 transition-colors",
            "hover:bg-black/5 hover:text-current",
            "focus:outline-none focus:ring-2 focus:ring-current/20",
          )}
        >
          <X className="size-4" />
        </button>
      )}

      <div className="md:hidden">
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center",
            "rounded-full",
            styles.tile,
          )}
        >
          <Icon className="size-4.5" />
        </span>

        <h3
          className={cn(
            "mt-2 pr-8",
            "text-sm font-semibold leading-5",
            "wrap-break-word",
            styles.title,
          )}
        >
          {title}
        </h3>

        <p
          className={cn(
            "mt-1",
            "text-xs leading-5",
            "wrap-break-word",
            styles.text,
          )}
        >
          {description}
        </p>

        {action && (
          <div className={cn("mt-3 w-full", "[&>button]:w-full")}>{action}</div>
        )}
      </div>
      <div
        className={cn(
          "hidden md:grid lg:hidden",
          "grid-cols-[auto_minmax(0,1fr)_auto]",
          "items-center gap-3",
          onDismiss && "pr-10",
        )}
      >
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center",
            "rounded-full",
            styles.tile,
          )}
        >
          <Icon className="size-4.5" />
        </span>

        <div className="min-w-0">
          <h3
            className={cn(
              "text-sm font-semibold leading-5",
              "wrap-break-word",
              styles.title,
            )}
          >
            {title}
          </h3>

          <p
            className={cn(
              "mt-1",
              "text-xs leading-5",
              "wrap-break-word",
              styles.text,
            )}
          >
            {description}
          </p>
        </div>

        {action && (
          <div className={cn("mr-1 shrink-0", "[&>button]:w-auto")}>
            {action}
          </div>
        )}
      </div>

      <div
        className={cn(
          "hidden lg:grid",
          "grid-cols-[auto_minmax(0,1fr)_auto]",
          "items-center gap-4",
          onDismiss && "pr-10",
        )}
      >
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center",
            "rounded-full",
            styles.tile,
          )}
        >
          <Icon className="size-4.5" />
        </span>

        <div className="min-w-0">
          <h3
            className={cn(
              "text-sm font-semibold leading-5",
              "wrap-break-word",
              styles.title,
            )}
          >
            {title}
          </h3>

          <p
            className={cn(
              "mt-1",
              "text-xs leading-5",
              "wrap-break-word",
              styles.text,
            )}
          >
            {description}
          </p>
        </div>
        {action && (
          <div className={cn("mr-1 shrink-0", "[&>button]:w-auto")}>
            {action}
          </div>
        )}
      </div>
    </div>
  );
}

export function PayPalMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={className}
      fill="#003087"
    >
      <path d="M7.016 19.198h-4.2a.562.562 0 0 1-.555-.65L5.093.584A.692.692 0 0 1 5.776 0h7.222c3.417 0 5.904 2.488 5.846 5.5-.006.25-.027.5-.066.747A6.794 6.794 0 0 1 12.071 12H8.743a.69.69 0 0 0-.682.583l-.325 2.056-.013.083-.692 4.39-.015.087z" />
      <path
        fill="#0070e0"
        d="M19.79 6.142c-.01.087-.01.175-.023.261a7.76 7.76 0 0 1-7.695 6.598H9.007l-.283 1.795-.013.083-.692 4.39-.134.843-.014.088H6.86l-.497 3.15a.562.562 0 0 0 .555.65h3.94c.34 0 .63-.249.683-.585l.952-6.031a.692.692 0 0 1 .683-.584h2.126a6.793 6.793 0 0 0 6.707-5.752c.306-1.95-.466-3.744-1.84-4.84z"
      />
    </svg>
  );
}

function CardSkeleton() {
  return (
    <div className="flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex items-center gap-3 border-b border-border px-5 py-3.5">
        <Skeleton className="size-8 rounded-lg bg-slate-100" />
        <Skeleton className="h-4 w-28 bg-slate-100" />
      </div>

      <div className="flex flex-1 flex-col px-5 py-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <Skeleton className="h-8 w-4/5 max-w-44 bg-slate-100" />
            <Skeleton className="mt-1 h-8 w-28 bg-slate-100" />
          </div>
          <Skeleton className="mt-1 h-6 w-16 shrink-0 rounded-md bg-slate-100" />
        </div>

        <Skeleton className="mt-2 h-4 w-3/4 bg-slate-100" />

        <div className="mt-5 space-y-3 border-t border-slate-100 pt-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Skeleton className="size-4 bg-slate-100" />
              <Skeleton className="h-5 w-20 bg-slate-100" />
            </div>
            <Skeleton className="h-5 w-16 bg-slate-100" />
          </div>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Skeleton className="size-4 bg-slate-100" />
              <Skeleton className="h-5 w-24 bg-slate-100" />
            </div>
            <Skeleton className="h-5 w-20 bg-slate-100" />
          </div>
        </div>
      </div>

      <div className="border-t border-border bg-slate-50/60 px-5 py-3.5">
        <Skeleton className="h-10 w-full rounded-lg bg-slate-100 lg:h-9 lg:w-40" />
      </div>
    </div>
  );
}

export function LoadingState({ showBanner }: { showBanner: boolean }) {
  return (
    <div className="h-full p-4 font-sans text-foreground sm:p-6 lg:p-8">
      <div className="mx-auto space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-4 w-24 bg-slate-200" />
            <Skeleton className="h-9 w-32 bg-slate-200" />
            <Skeleton className="h-5 w-72 max-w-full bg-slate-200" />
          </div>
          <Skeleton className="h-10 w-full rounded-lg bg-slate-200 sm:w-36" />
        </div>
        {showBanner && (
          <Skeleton className="h-20 w-full rounded-xl bg-slate-100 lg:h-16" />
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
        <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <header className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <Skeleton className="size-10 rounded-full bg-slate-100" />
              <div className="space-y-2">
                <Skeleton className="h-4 w-28 bg-slate-100" />
                <Skeleton className="h-3 w-16 bg-slate-100" />
              </div>
            </div>
          </header>
          <div className="border-t border-slate-100">
            <div className="flex h-10 items-center gap-4 border-b border-border bg-slate-50 px-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton
                  key={i}
                  className="h-3 bg-slate-100 first:w-16 nth-2:w-20 nth-3:flex-1 nth-4:w-14 nth-5:w-24"
                />
              ))}
            </div>
            <div className="divide-y divide-slate-100">
              {Array.from({ length: INVOICES_PER_PAGE }).map((_, i) => (
                <div key={i} className="flex items-center gap-4 px-4 py-4">
                  <Skeleton className="h-3 w-16 shrink-0 bg-slate-100" />
                  <Skeleton className="h-3 w-20 shrink-0 bg-slate-100" />
                  <Skeleton className="hidden h-3 flex-1 bg-slate-100 sm:block" />
                  <Skeleton className="h-3 w-14 shrink-0 bg-slate-100" />
                  <Skeleton className="h-6 w-14 shrink-0 rounded-md bg-slate-100" />
                </div>
              ))}
            </div>
            <nav className="flex flex-col gap-3 border-t border-border bg-slate-50/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <Skeleton className="h-4 w-40 bg-slate-100" />
              <div className="flex items-center justify-between gap-2 sm:justify-end sm:gap-2">
                <Skeleton className="size-9 rounded-lg bg-slate-100" />
                <div className="hidden items-center gap-1.5 sm:flex">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <Skeleton
                      key={i}
                      className="size-9 rounded-lg bg-slate-100"
                    />
                  ))}
                </div>
                <Skeleton className="size-9 rounded-lg bg-slate-100" />
              </div>
            </nav>
          </div>
        </section>
      </div>
    </div>
  );
}
