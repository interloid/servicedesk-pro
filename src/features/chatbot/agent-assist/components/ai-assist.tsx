"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Check, Loader2, Lock, RefreshCw, Sparkles, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { DASHBOARD_CARD } from "@/components/shared/dashboard-ui";
import { cn } from "@/lib/utils";

import { AI_SUGGESTION_LABEL } from "../assist";
import {
  decideTriageAction,
  getTriageSuggestionAction,
  summarizeTicketAction,
} from "../agent-assist.actions";
import type { AssistAllowance } from "../agent-assist.service";
import type { StoredTriage } from "../triage.service";

export type AiAssistState = "on" | "locked" | "off";

export const AI_LOCKED_MESSAGE =
  "AI assist is available on the Pro and Business plans.";

const PRIORITY_LABELS: Record<string, string> = {
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
};

/**
 * The mark on everything the model wrote: "AI suggestion", and how many of
 * today's calls the workspace has left once a call has been made.
 */
export function AiSuggestionLabel({
  allowance,
  className,
}: {
  allowance?: AssistAllowance | null;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300",
        className,
      )}
    >
      <Sparkles className="size-3.5 shrink-0" aria-hidden />
      {AI_SUGGESTION_LABEL}
      {allowance && (
        <span className="font-normal text-slate-400 tabular-nums">
          · {Math.max(0, allowance.limit - allowance.used)} of {allowance.limit}{" "}
          left today
        </span>
      )}
    </span>
  );
}

/** A small violet button for an AI action, or a locked one on other plans. */
export function AiActionButton({
  state,
  pending,
  onClick,
  children,
  className,
  disabled,
}: {
  state: AiAssistState;
  pending: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  if (state === "off") return null;
  const locked = state === "locked";
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={pending || disabled}
      onClick={locked ? () => toast.info(AI_LOCKED_MESSAGE) : onClick}
      title={locked ? AI_LOCKED_MESSAGE : undefined}
      className={cn(
        "h-8 gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-violet-700 hover:bg-violet-50 hover:text-violet-800 dark:text-violet-300 dark:hover:bg-violet-950/40",
        locked && "text-slate-400 hover:bg-slate-50 hover:text-slate-500",
        className,
      )}
    >
      {pending ? (
        <Loader2 className="size-3.5 animate-spin" aria-hidden />
      ) : locked ? (
        <Lock className="size-3.5" aria-hidden />
      ) : (
        <Sparkles className="size-3.5" aria-hidden />
      )}
      {children}
    </Button>
  );
}

/**
 * "Summarize" in the conversation's header and the summary under it. The
 * summary is shown to this agent only and never saved.
 */
export function useTicketSummary(tenant: string, ticketId: string) {
  const [summary, setSummary] = useState<{
    lines: string[];
    allowance: AssistAllowance | null;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  const summarize = () =>
    startTransition(async () => {
      const res = await summarizeTicketAction(tenant, ticketId);
      if (!res.ok) {
        toast.error("Couldn't summarize the ticket", {
          description: res.message,
        });
        return;
      }
      setSummary({ lines: res.data, allowance: res.allowance });
    });

  return { summary, pending, summarize, close: () => setSummary(null) };
}

export function AiSummaryPanel({
  lines,
  allowance,
  pending,
  onRefresh,
  onClose,
}: {
  lines: string[];
  allowance: AssistAllowance | null;
  pending: boolean;
  onRefresh: () => void;
  onClose: () => void;
}) {
  return (
    <section
      aria-label="AI summary of this ticket"
      className="shrink-0 border-b border-violet-200 bg-violet-50/70 px-4 py-3 sm:px-5 dark:border-violet-900/50 dark:bg-violet-950/20"
    >
      <div className="flex items-center gap-2">
        <AiSuggestionLabel allowance={allowance} />
        <span className="text-[11px] text-slate-500">
          Summary · check it against the thread
        </span>
        <div className="ml-auto flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={onRefresh}
            disabled={pending}
            aria-label="Summarize again"
            title="Summarize again"
            className="text-slate-500"
          >
            {pending ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <RefreshCw className="size-3.5" />
            )}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={onClose}
            aria-label="Close the summary"
            className="text-slate-500"
          >
            <X className="size-3.5" />
          </Button>
        </div>
      </div>
      <ul className="mt-1.5 space-y-0.5 text-sm leading-snug text-slate-700 dark:text-slate-200">
        {lines.map((line, i) => (
          <li key={i} className="flex gap-2">
            <span
              className="mt-2 size-1 shrink-0 rounded-full bg-violet-400"
              aria-hidden
            />
            <span>{line}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * A new ticket's suggested priority and tags. Made once per ticket (the
 * first time a teammate opens it) and applied only when an agent clicks
 * Accept, through the same ticket actions as picking them by hand.
 */
export function TicketAiTriageCard({
  state,
  tenant,
  ticketId,
  isNew,
  initial,
  currentPriority,
  currentTags,
  applying,
  onAccept,
}: {
  state: AiAssistState;
  tenant: string;
  ticketId: string;
  isNew: boolean;
  initial: StoredTriage | null;
  currentPriority: string;
  currentTags: string[];
  applying: boolean;
  /** Applies the priority and tags; resolves true when both saved. */
  onAccept: (s: StoredTriage) => Promise<boolean>;
}) {
  const [triage, setTriage] = useState<StoredTriage | null>(initial);
  const [allowance, setAllowance] = useState<AssistAllowance | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, startLoading] = useTransition();
  const [deciding, startDeciding] = useTransition();
  const asked = useRef(false);

  // First visit to a new ticket with no suggestion yet: ask for one.
  const shouldAsk = state === "on" && isNew && !initial;
  useEffect(() => {
    if (!shouldAsk || asked.current) return;
    asked.current = true;
    startLoading(async () => {
      const res = await getTriageSuggestionAction(tenant, ticketId);
      if (res.ok) {
        setTriage(res.data);
        setAllowance(res.allowance);
      } else {
        setError(res.message);
      }
    });
  }, [shouldAsk, tenant, ticketId]);

  if (state !== "on") return null;
  if (!triage && !loading && !error) return null;
  if (triage?.decision) return null;

  const decide = (decision: "accepted" | "dismissed") =>
    startDeciding(async () => {
      if (!triage) return;
      if (decision === "accepted" && !(await onAccept(triage))) return;
      const res = await decideTriageAction(tenant, ticketId, decision);
      if (!res.ok) {
        toast.error("Couldn't save that", { description: res.message });
        return;
      }
      setTriage({ ...triage, decision });
      if (decision === "accepted") toast.success("Suggestion applied");
    });

  const newTags = triage
    ? triage.tags.filter((t) => !currentTags.includes(t))
    : [];
  const samePriority = triage?.priority === currentPriority;

  return (
    <section
      aria-label="AI triage suggestion"
      className={cn(
        DASHBOARD_CARD,
        "shrink-0 border-violet-200 bg-violet-50/50 p-4 text-xs dark:border-violet-900/50 dark:bg-violet-950/20",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <AiSuggestionLabel allowance={allowance} />
        <span className="text-[11px] text-slate-500">Triage</span>
      </div>

      {loading && !triage ? (
        <p className="mt-2 flex items-center gap-2 text-slate-500">
          <Loader2 className="size-3.5 animate-spin" aria-hidden />
          Reading the ticket…
        </p>
      ) : error && !triage ? (
        <p className="mt-2 text-slate-500">{error}</p>
      ) : triage ? (
        <>
          <dl className="mt-2.5 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5">
            <dt className="text-slate-500">Priority</dt>
            <dd className="font-semibold text-foreground">
              {PRIORITY_LABELS[triage.priority] ?? triage.priority}
              {samePriority && (
                <span className="ml-1 font-normal text-slate-400">
                  (already set)
                </span>
              )}
            </dd>
            <dt className="text-slate-500">Tags</dt>
            <dd className="flex flex-wrap gap-1">
              {triage.tags.length === 0 ? (
                <span className="text-slate-400">None</span>
              ) : (
                triage.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md bg-white px-1.5 py-0.5 font-medium text-slate-700 ring-1 ring-slate-200 dark:bg-muted dark:text-slate-200 dark:ring-border"
                  >
                    {tag}
                  </span>
                ))
              )}
            </dd>
          </dl>
          {triage.reason && (
            <p className="mt-2 leading-snug text-slate-600 dark:text-slate-300">
              {triage.reason}
            </p>
          )}
          <div className="mt-3 flex gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => decide("accepted")}
              disabled={
                deciding || applying || (samePriority && newTags.length === 0)
              }
              className="h-8 flex-1 gap-1.5 rounded-lg bg-violet-600 text-xs font-semibold text-white hover:bg-violet-700"
            >
              {deciding ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
              ) : (
                <Check className="size-3.5" aria-hidden />
              )}
              Accept
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => decide("dismissed")}
              disabled={deciding}
              className="h-8 flex-1 rounded-lg bg-card text-xs font-semibold"
            >
              Dismiss
            </Button>
          </div>
        </>
      ) : null}
    </section>
  );
}
