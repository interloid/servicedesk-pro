import "server-only";

import * as Sentry from "@sentry/nextjs";

import { startOfDayIn } from "@/features/audit/types/audit";
import { getChatProvider } from "@/features/chatbot/providers";
import {
  ChatProviderError,
  type ChatProvider,
  type TokenUsage,
} from "@/features/chatbot/providers/types";
import {
  getActorOrNull,
  getTenantPlanRecord,
} from "@/features/team/services/team.service";
import { getTenantIdBySlug } from "@/features/tenancy/services/tenant-resolver";
import { createDateFormatter } from "@/lib/datetime";
import { getWorkspaceDateSettings } from "@/lib/datetime.server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import {
  readAiAssistPlan,
  type AssistAction,
  type AssistMessage,
  type AssistPrompt,
  type AssistTicket,
} from "./assist";

/** A refusal the agent sees, in plain words. */
export class AssistError extends Error {
  constructor(
    message: string,
    readonly code:
      | "not_allowed"
      | "locked"
      | "capped"
      | "unavailable"
      | "not_found"
      | "unreadable",
  ) {
    super(message);
    this.name = "AssistError";
  }
}

/** The workspace's allowance after a call: shown beside the suggestion. */
export type AssistAllowance = { used: number; limit: number };

export type AssistContext = {
  tenantId: string;
  userId: string;
  agentName: string;
  ticketId: string;
  ticket: AssistTicket;
  dailyLimit: number;
};

const STAFF = new Set(["Workspace Admin", "Manager", "Agent"]);

/** Who may use AI assist here, and whether the plan has it. No ticket read. */
export async function getAssistAccess(tenantSlug: string): Promise<{
  tenantId: string;
  userId: string;
  dailyLimit: number;
}> {
  const [actor, tenantId] = await Promise.all([
    getActorOrNull(),
    getTenantIdBySlug(tenantSlug),
  ]);
  if (!actor || !tenantId || actor.tenantId !== tenantId) {
    throw new AssistError(
      "Sign in to this workspace to use AI assist.",
      "not_allowed",
    );
  }
  if (!actor.role || !STAFF.has(actor.role)) {
    throw new AssistError("AI assist is for the support team.", "not_allowed");
  }
  const plan = readAiAssistPlan(
    (await getTenantPlanRecord(tenantId))?.featuresJson as
      Record<string, unknown> | null | undefined,
  );
  if (!plan.enabled) {
    throw new AssistError(
      "AI assist is available on the Pro and Business plans.",
      "locked",
    );
  }
  return { tenantId, userId: actor.userId, dailyLimit: plan.dailyLimit };
}

/**
 * The ticket and ITS OWN messages, read with the agent's own client, so RLS
 * decides what they can see, and filtered to this workspace and this ticket
 * on top. Nothing from any other ticket is read.
 */
export async function loadAssistContext(
  tenantSlug: string,
  ticketId: string,
): Promise<AssistContext> {
  const access = await getAssistAccess(tenantSlug);
  const supabase = await createSupabaseServerClient();

  const [
    { data: ticket },
    { data: messages, error: messagesError },
    { data: me },
  ] = await Promise.all([
    supabase
      .from("tickets")
      .select(
        "id, subject, description, status, priority, requester:customers!tickets_requester_customer_id_fkey(full_name)",
      )
      .eq("id", ticketId)
      .eq("tenant_id", access.tenantId)
      .maybeSingle(),
    supabase
      .from("ticket_messages")
      .select("author_type, body, visibility, created_at")
      .eq("ticket_id", ticketId)
      .eq("tenant_id", access.tenantId)
      .order("created_at", { ascending: true })
      .limit(500),
    supabase
      .from("users")
      .select("full_name")
      .eq("id", access.userId)
      .maybeSingle(),
  ]);

  if (!ticket) {
    throw new AssistError("That ticket wasn't found.", "not_found");
  }
  if (messagesError) {
    console.error("[ai-assist] messages load failed:", messagesError.message);
    throw new AssistError(
      "Couldn't read this ticket's messages. Try again.",
      "unavailable",
    );
  }

  const requester = Array.isArray(ticket.requester)
    ? ticket.requester[0]
    : ticket.requester;

  return {
    tenantId: access.tenantId,
    userId: access.userId,
    agentName: me?.full_name ?? "",
    ticketId,
    dailyLimit: access.dailyLimit,
    ticket: {
      subject: ticket.subject,
      description: ticket.description,
      status: ticket.status,
      priority: ticket.priority,
      requesterName: requester?.full_name ?? "",
      messages: (messages ?? []).map((m): AssistMessage => ({
        author: m.author_type,
        internal: m.visibility === "internal",
        body: m.body,
      })),
    },
  };
}

/** Calls this workspace has used today (in its own time zone), and the cap. */
export async function readAllowance(
  tenantId: string,
  limit: number,
): Promise<AssistAllowance> {
  const since = await workspaceDayStart(tenantId);
  const { count } = await createSupabaseAdminClient()
    .from("ai_usage_events")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", tenantId)
    .gte("created_at", since)
    .neq("status", "failed");
  return { used: Math.min(count ?? 0, limit), limit };
}

async function workspaceDayStart(tenantId: string): Promise<string> {
  const settings = await getWorkspaceDateSettings(tenantId);
  const today =
    createDateFormatter(settings).dayKey(Date.now()) ??
    new Date().toISOString().slice(0, 10);
  return startOfDayIn(today, settings.timeZone);
}

/**
 * One model call for one ticket: reserve it against the workspace's daily cap
 * (atomically, in Postgres), ask the model, then record the tokens from the
 * response's usage field. A provider failure releases the reservation.
 */
export async function runAssist<T>(
  ctx: AssistContext,
  action: AssistAction,
  prompt: AssistPrompt,
  parse: (text: string) => T | null,
  provider: ChatProvider | null = getChatProvider(),
): Promise<{ result: T; allowance: AssistAllowance }> {
  if (!provider) {
    throw new AssistError(
      "AI assist isn't set up on this server.",
      "unavailable",
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: eventId, error: reserveError } = await admin.rpc(
    "ai_reserve_call",
    {
      p_tenant_id: ctx.tenantId,
      p_user_id: ctx.userId,
      p_ticket_id: ctx.ticketId,
      p_action: action,
      p_limit: ctx.dailyLimit,
      p_since: await workspaceDayStart(ctx.tenantId),
    },
  );
  if (reserveError) {
    console.error("[ai-assist] reserve failed:", reserveError.message);
    throw new AssistError(
      "AI assist isn't available right now. Try again.",
      "unavailable",
    );
  }
  if (!eventId) {
    throw new AssistError(
      `Your workspace has used today's ${ctx.dailyLimit} AI suggestions. They reset at midnight in your workspace's time zone.`,
      "capped",
    );
  }
  const reservedId: string = eventId;

  const finish = async (status: "ok" | "failed", usage: TokenUsage) => {
    const { error } = await admin
      .from("ai_usage_events")
      .update({
        status,
        provider: provider.name,
        model: provider.model,
        input_tokens: usage.inputTokens,
        output_tokens: usage.outputTokens,
        finished_at: new Date().toISOString(),
      })
      .eq("id", reservedId);
    if (error) console.error("[ai-assist] usage update failed:", error.message);
    console.info(
      `[ai-assist] ${action} tenant=${ctx.tenantId} ${provider.name}/${provider.model} ${status} in=${usage.inputTokens} out=${usage.outputTokens}`,
    );
  };

  let completion;
  try {
    completion = await provider.complete(prompt);
  } catch (error) {
    await finish("failed", { inputTokens: 0, outputTokens: 0 });
    if (error instanceof ChatProviderError) {
      if (error.kind !== "busy" && error.kind !== "timeout") {
        Sentry.captureException(error, {
          tags: { feature: "agent-assist", provider: provider.name },
        });
      }
      throw new AssistError(
        error.kind === "busy"
          ? "The AI is busy right now. Try again in a minute."
          : error.kind === "timeout"
            ? "The AI took too long to answer. Try again."
            : "AI assist couldn't be reached. Try again in a moment.",
        "unavailable",
      );
    }
    throw error;
  }

  // Tokens were spent either way, so the call counts.
  await finish("ok", completion.usage);

  const result = completion.refused ? null : parse(completion.text);
  if (result === null) {
    throw new AssistError(
      "The AI couldn't make a useful suggestion for this ticket.",
      "unreadable",
    );
  }

  return {
    result,
    allowance: await readAllowance(ctx.tenantId, ctx.dailyLimit),
  };
}
