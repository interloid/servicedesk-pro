"use client";

import { useEffect, useState } from "react";
import { createSupabaseClient } from "@/lib/supabase/client";
import { subscribeWithAuth } from "@/lib/supabase/realtime";
import { useDebouncedRefresh } from "@/hooks/use-debounced-refresh";

/**
 * The list is a full server render for every agent who has it open, so a busy
 * workspace gets one every 30 seconds rather than one per change. An agent's own
 * actions revalidate the list and don't wait for this.
 */
const QUEUE_REFRESH_TIMING = {
  debounceMs: 2_000,
  maxWaitMs: 2_000,
  minGapMs: 30_000,
};

/**
 * Subscribe to realtime changes on `tickets` and `sla_events` for the current
 * tenant and trigger a Next.js server refresh (debounced) so the tickets list
 * re-fetches its server-rendered rows and recomputes the SLA column text.
 * Listeners are filtered to the tenant's rows (RLS still governs delivery),
 * so another tenant's activity doesn't re-render this queue.
 *
 * `tenantId` is taken from a loaded row when there is one; an empty queue
 * looks it up from the slug.
 *
 * Breach and due-soon notifications are sent by the database (sla_tick), not
 * from here, so they go out whether or not anyone has the queue open.
 */
export function useRealtimeTicketsRefresh(
  tenantSlug?: string,
  knownTenantId?: string,
) {
  const { schedule, fire, cancel } = useDebouncedRefresh(QUEUE_REFRESH_TIMING);

  // Remember the tenant id once seen, so a filter that empties the list
  // doesn't drop the subscription.
  const [remembered, setRemembered] = useState<{
    slug: string;
    id: string;
  } | null>(null);
  if (
    tenantSlug &&
    knownTenantId &&
    (remembered?.slug !== tenantSlug || remembered.id !== knownTenantId)
  ) {
    setRemembered({ slug: tenantSlug, id: knownTenantId });
  }
  const tenantId =
    remembered && remembered.slug === tenantSlug ? remembered.id : undefined;

  useEffect(() => {
    if (!tenantSlug || tenantId) return;
    let cancelled = false;
    createSupabaseClient()
      .from("tenants")
      .select("id")
      .eq("slug", tenantSlug)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled && data?.id)
          setRemembered({ slug: tenantSlug, id: data.id });
      });
    return () => {
      cancelled = true;
    };
  }, [tenantSlug, tenantId]);

  useEffect(() => {
    if (!tenantId) return;
    if (typeof window === "undefined" || typeof WebSocket === "undefined")
      return;
    const supabase = createSupabaseClient();
    let joined = false;

    const filter = `tenant_id=eq.${tenantId}`;

    const channel = supabase
      .channel(`realtime-tickets-table-${tenantId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "sla_events", filter },
        schedule,
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "sla_events", filter },
        schedule,
      )
      // No sla_events DELETE listener: Realtime can't filter deletes, and
      // with RLS on the old row carries only its id, so every tenant's
      // deletes would refresh every open queue. The changes that delete
      // clocks (priority, policy) also update the ticket row, caught below.
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "tickets", filter },
        schedule,
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "tickets", filter },
        schedule,
      );

    // Realtime doesn't replay changes missed while the socket was down
    // (a sleeping laptop, dropped wifi): re-read the list on rejoin.
    const unsubscribe = subscribeWithAuth(supabase, channel, (status) => {
      if (status !== "SUBSCRIBED") return;
      if (joined) fire();
      joined = true;
    });

    return () => {
      cancel();
      unsubscribe();
    };
  }, [tenantId, schedule, fire, cancel]);
}
