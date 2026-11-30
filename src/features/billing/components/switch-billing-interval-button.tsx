"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, Loader2 } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { changeTenantPlanAction } from "../billing-actions";
import { usePaymentRedirect } from "../hooks/use-payment-redirect";
import type { BillingDashboardData } from "../services/billing-dashboard.service";
import { MODAL_BUTTON, MODAL_BUTTON_PRIMARY } from "./modal-buttons";

type IntervalSwitch = NonNullable<BillingDashboardData["intervalSwitch"]>;

/**
 * "Switch to annual billing" / "Switch to monthly billing": the same tier at
 * the other interval, confirmed first. The switch is scheduled for the
 * renewal date -- the period already paid runs out on the current plan and
 * PayPal bills the new price from then -- so nothing is charged today, and
 * the scheduled change can be undone until it takes effect.
 */
export function SwitchBillingIntervalButton({
  tenantSlug,
  target,
  currentPlanName,
  renewalDate,
  label,
  className,
  variant = "outline",
  onDone,
}: {
  tenantSlug: string;
  target: IntervalSwitch;
  currentPlanName: string;
  renewalDate: string | null;
  label: string;
  className?: string;
  variant?: "outline" | "default" | "link";
  /** Called once the switch is scheduled (e.g. to close an outer dialog). */
  onDone?: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isTransitionPending, startTransition] = useTransition();
  const { redirecting, redirect } = usePaymentRedirect();
  const isPending = isTransitionPending || redirecting;
  const toAnnual = target.interval === "year";
  const charge = `$${target.rateValue.toFixed(2)}/${toAnnual ? "year" : "month"}`;
  const when = renewalDate ?? "your next renewal";

  function confirm() {
    startTransition(async () => {
      const result = await changeTenantPlanAction(tenantSlug, target.planId);

      if (!result.success) {
        toast.error("Couldn't switch billing", {
          description: result.error || undefined,
        });
        return;
      }

      if (result.approvalUrl) {
        redirect(result.approvalUrl);
        return;
      }

      toast.success(`Switching to ${toAnnual ? "annual" : "monthly"} billing`, {
        description: `From ${when}, you'll be billed ${charge}. Nothing is charged today.`,
      });
      setOpen(false);
      onDone?.();
      router.refresh();
    });
  }

  return (
    <>
      <Button
        variant={variant}
        className={cn(className)}
        disabled={isPending}
        onClick={() => setOpen(true)}
      >
        {label}
      </Button>

      <AlertDialog
        open={open}
        onOpenChange={(next) => !isPending && setOpen(next)}
      >
        <AlertDialogContent className="w-[calc(100%-2rem)] max-w-md rounded-xl border border-border bg-background p-5 shadow-[0_24px_48px_-16px_rgba(15,23,42,0.25)] ring-0">
          <AlertDialogHeader className="flex-row items-start gap-3.5 pr-6 text-left">
            <span
              aria-hidden
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700"
            >
              <CalendarClock className="size-5" strokeWidth={1.75} />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <AlertDialogTitle className="font-heading text-lg font-bold tracking-tight text-foreground">
                Switch to {toAnnual ? "annual" : "monthly"} billing?
              </AlertDialogTitle>
              <AlertDialogDescription asChild>
                <div className="space-y-3 text-sm leading-relaxed text-slate-500">
                  <p>
                    Nothing is charged today. You keep {currentPlanName} as it
                    is until {when}; from then PayPal bills{" "}
                    <span className="font-semibold text-foreground">
                      {charge}
                    </span>{" "}
                    for {target.planName}.
                  </p>
                  {toAnnual && target.yearlySaving > 0 && (
                    <p className="font-medium text-emerald-700 dark:text-emerald-400">
                      You save ${target.yearlySaving.toFixed(0)} a year.
                    </p>
                  )}
                  {toAnnual ? (
                    <p>
                      Annual plans renew automatically. We&apos;ll remind you a
                      week before each renewal, and annual payments aren&apos;t
                      refunded if you cancel mid-year.
                    </p>
                  ) : (
                    <p>
                      Your annual plan stays in place until {when}, so nothing
                      is refunded or lost by switching now.
                    </p>
                  )}
                </div>
              </AlertDialogDescription>
            </div>
          </AlertDialogHeader>
          <AlertDialogFooter className="-mx-5 -mb-5 mt-1 flex flex-col-reverse gap-3 border-t border-border bg-slate-50/60 px-5 py-4 sm:flex-row sm:justify-end dark:bg-muted/30">
            <AlertDialogCancel
              disabled={isPending}
              className={cn(MODAL_BUTTON, "mt-0 w-full bg-card sm:w-auto")}
            >
              Not now
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={isPending}
              onClick={(event) => {
                event.preventDefault();
                confirm();
              }}
              className={cn(
                MODAL_BUTTON,
                MODAL_BUTTON_PRIMARY,
                "w-full sm:w-auto",
              )}
            >
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Schedule the switch
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
