import "server-only";

import { getChatProvider } from "@/features/chatbot/providers";
import {
  getActorOrNull,
  getTenantPlanRecord,
} from "@/features/team/services/team.service";
import { createSupabaseServerClient } from "@/lib/supabase/server";

import { readAiAssistPlan, type TriageSuggestion } from "./assist";

export type StoredTriage = TriageSuggestion & {
  decision: "accepted" | "dismissed" | null;
};

/** The stored triage suggestion, read with the agent's own client (RLS). */
export async function readStoredTriage(
  tenantId: string,
  ticketId: string,
): Promise<StoredTriage | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("ticket_ai_triage")
    .select("priority, tags, reason, decision")
    .eq("ticket_id", ticketId)
    .eq("tenant_id", tenantId)
    .maybeSingle();
  if (!data) return null;
  return {
    priority: data.priority,
    tags: data.tags ?? [],
    reason: data.reason ?? "",
    decision:
      data.decision === "accepted" || data.decision === "dismissed"
        ? data.decision
        : null,
  };
}

/**
 * Whether the ticket page offers AI assist: "on", "locked" (the plan doesn't
 * have it: shown, with an upgrade note), or "off" (no model configured on this
 * server, or not a support-team member: not shown at all).
 */
export async function getAiAssistState(
  tenantId: string,
): Promise<"on" | "locked" | "off"> {
  if (!getChatProvider()) return "off";
  const actor = await getActorOrNull();
  if (
    !actor ||
    actor.tenantId !== tenantId ||
    !["Workspace Admin", "Manager", "Agent"].includes(actor.role ?? "")
  ) {
    return "off";
  }
  const plan = readAiAssistPlan(
    (await getTenantPlanRecord(tenantId))?.featuresJson as
      Record<string, unknown> | null | undefined,
  );
  return plan.enabled ? "on" : "locked";
}
