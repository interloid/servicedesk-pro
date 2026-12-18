"use server";

import { TICKET_REPLY_MAX } from "@/features/tickets/lib/schemas";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/uuid";

import {
  parseReply,
  parseSummary,
  parseTriage,
  replyPrompt,
  summaryPrompt,
  triagePrompt,
  type TriageSuggestion,
} from "./assist";
import {
  AssistError,
  loadAssistContext,
  runAssist,
  type AssistAllowance,
} from "./agent-assist.service";
import { readStoredTriage, type StoredTriage } from "./triage.service";

export type AssistResult<T> =
  | { ok: true; data: T; allowance: AssistAllowance | null }
  | { ok: false; code: AssistError["code"] | "invalid"; message: string };

function invalid<T>(): AssistResult<T> {
  return { ok: false, code: "invalid", message: "That ticket can't be used." };
}

async function guard<T>(
  run: () => Promise<AssistResult<T>>,
): Promise<AssistResult<T>> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof AssistError) {
      return { ok: false, code: error.code, message: error.message };
    }
    console.error("[ai-assist] action failed:", error);
    return {
      ok: false,
      code: "unavailable",
      message: "Something went wrong. Try again in a moment.",
    };
  }
}

/** A 3-5 line summary of this ticket's conversation. Shown, never saved. */
export async function summarizeTicketAction(
  tenantSlug: string,
  ticketId: string,
): Promise<AssistResult<string[]>> {
  if (typeof tenantSlug !== "string" || !isUuid(ticketId)) return invalid();
  return guard(async () => {
    const ctx = await loadAssistContext(tenantSlug, ticketId);
    const { result, allowance } = await runAssist(
      ctx,
      "summarize",
      summaryPrompt(ctx.ticket),
      parseSummary,
    );
    return { ok: true, data: result, allowance };
  });
}

/**
 * A draft reply for the composer. Returned as text only: nothing is sent or
 * saved here. The agent edits it and sends it themselves.
 */
export async function suggestReplyAction(
  tenantSlug: string,
  ticketId: string,
): Promise<AssistResult<string>> {
  if (typeof tenantSlug !== "string" || !isUuid(ticketId)) return invalid();
  return guard(async () => {
    const ctx = await loadAssistContext(tenantSlug, ticketId);
    const firstName = ctx.agentName.trim().split(/\s+/)[0] ?? "";
    const { result, allowance } = await runAssist(
      ctx,
      "suggest_reply",
      replyPrompt(ctx.ticket, firstName),
      (text) => parseReply(text, TICKET_REPLY_MAX),
    );
    return { ok: true, data: result, allowance };
  });
}

/**
 * The triage suggestion for a new ticket: the one already made, or a new one.
 * The model is asked once per ticket; later visits read the stored one.
 * Nothing is applied to the ticket here.
 */
export async function getTriageSuggestionAction(
  tenantSlug: string,
  ticketId: string,
): Promise<AssistResult<StoredTriage | null>> {
  if (typeof tenantSlug !== "string" || !isUuid(ticketId)) return invalid();
  return guard(async () => {
    const ctx = await loadAssistContext(tenantSlug, ticketId);
    const stored = await readStoredTriage(ctx.tenantId, ticketId);
    if (stored) return { ok: true, data: stored, allowance: null };
    if (ctx.ticket.status !== "new")
      return { ok: true, data: null, allowance: null };

    const supabase = await createSupabaseServerClient();
    const { data: tags } = await supabase
      .from("tags")
      .select("name")
      .eq("tenant_id", ctx.tenantId)
      .order("name")
      .limit(100);

    const { result, allowance } = await runAssist<TriageSuggestion>(
      ctx,
      "triage",
      triagePrompt(
        ctx.ticket,
        (tags ?? []).map((t) => t.name),
      ),
      parseTriage,
    );

    // Two agents opening the ticket at once: the first suggestion stays.
    const { error } = await createSupabaseAdminClient()
      .from("ticket_ai_triage")
      .upsert(
        {
          ticket_id: ticketId,
          tenant_id: ctx.tenantId,
          priority: result.priority,
          tags: result.tags,
          reason: result.reason,
        },
        { onConflict: "ticket_id", ignoreDuplicates: true },
      );
    if (error) console.error("[ai-assist] triage save failed:", error.message);

    return {
      ok: true,
      data: (await readStoredTriage(ctx.tenantId, ticketId)) ?? {
        ...result,
        decision: null,
      },
      allowance,
    };
  });
}

/**
 * Records what the agent did with the triage suggestion. Accepting applies
 * nothing by itself: the page has already set the priority and tags through
 * the normal ticket actions, as if the agent had picked them.
 */
export async function decideTriageAction(
  tenantSlug: string,
  ticketId: string,
  decision: "accepted" | "dismissed",
): Promise<AssistResult<null>> {
  if (
    typeof tenantSlug !== "string" ||
    !isUuid(ticketId) ||
    (decision !== "accepted" && decision !== "dismissed")
  ) {
    return invalid();
  }
  return guard(async () => {
    const ctx = await loadAssistContext(tenantSlug, ticketId);
    const { error } = await createSupabaseAdminClient()
      .from("ticket_ai_triage")
      .update({
        decision,
        decided_by: ctx.userId,
        decided_at: new Date().toISOString(),
      })
      .eq("ticket_id", ticketId)
      .eq("tenant_id", ctx.tenantId)
      .is("decision", null);
    if (error) {
      console.error("[ai-assist] triage decision failed:", error.message);
      throw new AssistError("Couldn't save that. Try again.", "unavailable");
    }
    return { ok: true, data: null, allowance: null };
  });
}
