-- ==========================================================
-- File: 20261216170000_email_thread_replies.sql
-- Description: Customer replies that continue a ticket's thread are filed
--              even when not sent to the support address, and "Replies
--              added" counts the team's Gmail replies too.
--
-- A customer answering an agent who replied from the plain Gmail address
-- writes to that address, not the +tag support address, so the reply was
-- ignored as not_support_address. The worker now sends such an email with
-- reply_only = true when its In-Reply-To / References match a filed message;
-- email_ingest_commit then only ever adds it to that ticket (never a new
-- ticket, never a new customer when the match fails).
--
-- Canonical copy: schemas/functions/37_email_ingest.sql.
-- ==========================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.email_ingest_commit(
    p_event_id uuid,
    p_input jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_event       public.email_inbound_events%rowtype;
    v_integration public.tenant_email_integrations%rowtype;
    v_customer    public.customers%rowtype;
    v_ticket      public.tickets%rowtype;
    v_email       citext;
    v_name        text;
    v_subject     text;
    v_body        text;
    v_message_id  text := nullif(trim(p_input ->> 'message_id'), '');
    v_match_id    uuid;
    v_match_src   text := p_input ->> 'match_source';
    v_reply_only  boolean := coalesce((p_input ->> 'reply_only')::boolean, false);
    v_message     uuid;
    v_outcome     text;
    v_reason      text;
BEGIN
    SELECT * INTO v_event
    FROM public.email_inbound_events
    WHERE id = p_event_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'email_ingest_commit: event % not found', p_event_id
            USING errcode = 'P0002';
    END IF;

    -- Already done (a retry after a crash, a duplicate claim): report it.
    IF v_event.ticket_id IS NOT NULL OR v_event.status IN ('processed', 'ignored') THEN
        RETURN jsonb_build_object(
            'status', CASE WHEN v_event.status = 'ignored' THEN 'ignored' ELSE 'committed' END,
            'outcome', v_event.outcome,
            'ticket_id', v_event.ticket_id,
            'ticket_message_id', v_event.ticket_message_id,
            'customer_id', v_event.customer_id,
            'ignore_reason', v_event.ignore_reason,
            'replayed', true
        );
    END IF;

    v_email := lower(trim(p_input ->> 'sender_email'));

    BEGIN
        v_match_id := nullif(p_input ->> 'match_ticket_id', '')::uuid;
    EXCEPTION WHEN invalid_text_representation THEN
        v_match_id := NULL;
    END;

    SELECT * INTO v_integration
    FROM public.tenant_email_integrations
    WHERE id = v_event.integration_id
      AND tenant_id = v_event.tenant_id;

    --------------------------------------------------------
    -- Reasons to file nothing
    --------------------------------------------------------
    IF NOT FOUND OR v_integration.status = 'disconnected' OR NOT v_integration.enabled THEN
        v_reason := 'integration_inactive';
    ELSIF v_reply_only AND (
        v_match_id IS NULL
        OR coalesce(v_match_src, '') NOT IN ('in_reply_to', 'references')
        OR NOT EXISTS (
            SELECT 1 FROM public.tickets t
            WHERE t.id = v_match_id AND t.tenant_id = v_event.tenant_id
        )
    ) THEN
        v_reason := 'not_support_address';
    ELSIF NOT EXISTS (
        SELECT 1 FROM public.tenants t
        WHERE t.id = v_event.tenant_id AND t.status = 'active'
    ) THEN
        v_reason := 'tenant_inactive';
    ELSIF v_email IS NULL
       OR v_email::text !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
        v_reason := 'invalid_sender';
    ELSIF v_email = v_integration.connected_email
       OR v_email = v_integration.receiving_email THEN
        -- The mailbox writing to itself: a loop, never a customer.
        v_reason := 'sender_is_mailbox';
    ELSIF v_message_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.email_inbound_events e
        WHERE e.tenant_id = v_event.tenant_id
          AND e.message_id = v_message_id
          AND e.id <> v_event.id
          AND (e.ticket_id IS NOT NULL OR e.status IN ('processing', 'processed'))
    ) THEN
        v_reason := 'duplicate_message';
    ELSIF EXISTS (
        SELECT 1
        FROM public.users u
        JOIN public.memberships m ON m.user_id = u.id
        WHERE lower(u.email) = v_email::text
          AND m.tenant_id = v_event.tenant_id
          AND m.status = 'active'
          AND m.role IN ('tenant_admin', 'manager', 'agent', 'billing_admin')
    ) THEN
        -- Staff mail (a forward, a reply sent from Gmail) is not a customer
        -- request, and filing it would turn the team into requesters.
        v_reason := 'sender_is_team';
    END IF;

    IF v_reason IS NULL THEN
        SELECT * INTO v_customer
        FROM public.customers
        WHERE tenant_id = v_event.tenant_id
          AND email = v_email;

        IF NOT FOUND THEN
            IF NOT v_integration.auto_create_customer THEN
                v_reason := 'unknown_sender';
            ELSE
                v_name := coalesce(
                    nullif(left(trim(p_input ->> 'sender_name'), 200), ''),
                    initcap(replace(split_part(v_email::text, '@', 1), '.', ' '))
                );

                -- Not linked to any sign-in: an address in a From header is
                -- not proof of identity. Claiming the record still takes the
                -- portal's emailed link (portal_link_user).
                INSERT INTO public.customers (tenant_id, email, full_name)
                VALUES (v_event.tenant_id, v_email, v_name)
                ON CONFLICT (tenant_id, email) DO NOTHING;

                SELECT * INTO v_customer
                FROM public.customers
                WHERE tenant_id = v_event.tenant_id
                  AND email = v_email;
            END IF;
        ELSIF EXISTS (
            SELECT 1 FROM public.memberships m
            WHERE m.tenant_id = v_event.tenant_id
              AND m.user_id = v_customer.portal_user_id
              AND m.status = 'disabled'
        ) THEN
            -- Same rule as the portal: a customer the team turned off.
            v_reason := 'customer_disabled';
        END IF;
    END IF;

    IF v_reason IS NOT NULL THEN
        UPDATE public.email_inbound_events
        SET status = 'ignored',
            ignore_reason = v_reason,
            -- Mail that was not for the support address keeps no headers.
            sender_email = CASE WHEN v_reason = 'not_support_address'
                                THEN sender_email
                                ELSE coalesce(v_email, sender_email) END,
            processed_at = now(),
            locked_at = NULL,
            error_message = NULL,
            error_category = NULL
        WHERE id = v_event.id;

        RETURN jsonb_build_object(
            'status', 'ignored',
            'ignore_reason', v_reason,
            'replayed', false
        );
    END IF;

    v_body := nullif(trim(p_input ->> 'body'), '');
    v_subject := coalesce(nullif(left(trim(p_input ->> 'subject'), 300), ''), '(no subject)');

    --------------------------------------------------------
    -- Thread: the matcher's candidate, re-checked here
    --------------------------------------------------------
    IF v_match_id IS NOT NULL THEN
        SELECT * INTO v_ticket
        FROM public.tickets
        WHERE id = v_match_id
          AND tenant_id = v_event.tenant_id
        FOR UPDATE;

        IF NOT FOUND THEN
            v_match_id := NULL;
        ELSIF coalesce(v_match_src, 'subject') NOT IN ('in_reply_to', 'references')
              AND v_ticket.requester_customer_id <> v_customer.id THEN
            -- A ticket number in a subject is guessable; only the requester
            -- may add to a ticket that way. Header matches carry an id
            -- nobody outside the thread has seen, so a CC'd colleague's reply
            -- threads too.
            v_match_id := NULL;
        END IF;
    END IF;

    -- reply_only was checked above; the ticket could still have gone since.
    -- Never let such an email fall through to a new ticket.
    IF v_reply_only AND v_match_id IS NULL THEN
        UPDATE public.email_inbound_events
        SET status = 'ignored',
            ignore_reason = 'not_support_address',
            processed_at = now(),
            locked_at = NULL,
            error_message = NULL,
            error_category = NULL
        WHERE id = v_event.id;

        RETURN jsonb_build_object(
            'status', 'ignored',
            'ignore_reason', 'not_support_address',
            'replayed', false
        );
    END IF;

    IF v_match_id IS NOT NULL THEN
        INSERT INTO public.ticket_messages (
            tenant_id, ticket_id, author_type, author_id, body, visibility,
            source, email_message_id, email_in_reply_to, email_references,
            created_at
        )
        VALUES (
            v_event.tenant_id,
            v_ticket.id,
            'customer',
            v_customer.id,
            coalesce(v_body, '(This email had no text.)'),
            'public',
            'email',
            v_message_id,
            nullif(left(p_input ->> 'in_reply_to', 2000), ''),
            nullif(left(p_input ->> 'references', 8000), ''),
            now()
        )
        RETURNING id INTO v_message;

        -- The portal's reply rule (portal_reply_bumps_status): a reply puts a
        -- ticket that was waiting on the customer back in the queue. A
        -- resolved or closed ticket stays as it is -- reopening is an
        -- explicit action -- and the assignee hears about the reply through
        -- notify_ticket_message either way.
        UPDATE public.tickets
        SET status = 'open'
        WHERE id = v_ticket.id
          AND status IN ('pending', 'on_hold');

        v_outcome := 'reply_appended';
    ELSE
        -- Same defaults as a portal request (PORTAL_REQUEST_PRIORITY = low,
        -- status new); number, SLA policy, notifications and audit come from
        -- the tickets triggers.
        INSERT INTO public.tickets (
            tenant_id, subject, description, status, priority,
            requester_customer_id, source
        )
        VALUES (
            v_event.tenant_id,
            v_subject,
            coalesce(v_body, '(This email had no text.)'),
            'new',
            'low',
            v_customer.id,
            'email'
        )
        RETURNING * INTO v_ticket;

        v_outcome := 'ticket_created';
    END IF;

    UPDATE public.email_inbound_events
    SET ticket_id = v_ticket.id,
        ticket_message_id = v_message,
        customer_id = v_customer.id,
        outcome = v_outcome,
        sender_email = v_email,
        sender_name = nullif(left(trim(p_input ->> 'sender_name'), 200), ''),
        recipient_email = nullif(lower(trim(p_input ->> 'recipient_email')), ''),
        subject = left(p_input ->> 'subject', 500),
        message_id = v_message_id,
        in_reply_to = nullif(left(p_input ->> 'in_reply_to', 2000), ''),
        references_header = nullif(left(p_input ->> 'references', 8000), ''),
        error_message = NULL,
        error_category = NULL
    WHERE id = v_event.id;

    RETURN jsonb_build_object(
        'status', 'committed',
        'outcome', v_outcome,
        'ticket_id', v_ticket.id,
        'ticket_number', v_ticket.number,
        'ticket_message_id', v_message,
        'customer_id', v_customer.id,
        'replayed', false
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.email_channel_stats(
    p_since timestamptz DEFAULT now() - interval '7 days'
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_tenant uuid := public.current_tenant_id();
    v_result jsonb;
BEGIN
    IF v_tenant IS NULL
       OR public.current_tenant_role() IS DISTINCT FROM 'tenant_admin'
       OR NOT public.is_active_membership() THEN
        RAISE EXCEPTION 'email_channel_stats: not allowed' USING errcode = '42501';
    END IF;

    SELECT jsonb_build_object(
        'received', count(*),
        'tickets_created', count(*) FILTER (WHERE outcome = 'ticket_created'),
        -- Customer replies and the team's replies sent from Gmail alike.
        'replies_appended', count(*) FILTER (WHERE outcome IN ('reply_appended', 'agent_reply_appended')),
        'ignored', count(*) FILTER (WHERE status = 'ignored'),
        'failed', count(*) FILTER (WHERE status = 'failed'),
        'queued', count(*) FILTER (WHERE status IN ('pending', 'processing')),
        'avg_latency_seconds', round(avg(extract(epoch FROM (processed_at - coalesce(received_at, created_at))))
            FILTER (WHERE status = 'processed'))
    )
    INTO v_result
    FROM public.email_inbound_events
    WHERE tenant_id = v_tenant
      AND created_at >= p_since;

    RETURN v_result || jsonb_build_object(
        'sync_in_progress', EXISTS (
            SELECT 1 FROM public.email_sync_jobs j
            WHERE j.tenant_id = v_tenant
              AND j.kind = 'sync'
              AND j.status = 'processing'
              AND j.locked_at > now() - interval '5 minutes'
        )
    );
END;
$$;


-- Unchanged permissions, restated (create or replace keeps them anyway).
REVOKE EXECUTE ON FUNCTION public.email_ingest_commit(uuid, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.email_ingest_commit(uuid, jsonb) TO service_role;
REVOKE EXECUTE ON FUNCTION public.email_channel_stats(timestamptz) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.email_channel_stats(timestamptz) TO authenticated, service_role;

COMMIT;
