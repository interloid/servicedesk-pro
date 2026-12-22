-- Renew Gmail watches once they are 3 days old instead of with under a day
-- left. Watches expire after 7 days; renewing at day 6 left only ~24 hourly
-- retries before Pub/Sub went silent and new mail stopped becoming tickets
-- (reconciliation polling still caught it, but only every 10 minutes).

-- What the cron asks for every minute. Cheap when there is nothing to do.
--   * events due for a retry -> a sync job for their mailbox (the job
--     processes due events after reading history)
--   * reconciliation: a live mailbox not synced for 10 minutes gets a sync,
--     which recovers notifications Pub/Sub never delivered
--   * a watch at least 3 days old (or never set) gets renewed. Gmail
--     watches last 7 days, so renewing at day 3 leaves 4 days of hourly
--     retries before push notifications stop
-- Returns how many jobs it queued.
CREATE OR REPLACE FUNCTION public.email_ingest_schedule()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_count integer := 0;
    v_rows integer;
BEGIN
    INSERT INTO public.email_sync_jobs (tenant_id, integration_id, kind, reason)
    SELECT DISTINCT e.tenant_id, e.integration_id, 'sync', 'retry'
    FROM public.email_inbound_events e
    JOIN public.tenant_email_integrations i ON i.id = e.integration_id
    WHERE i.status IN ('connected', 'error')
      AND (
            (e.status = 'pending' AND e.next_attempt_at <= now())
         OR (e.status = 'processing' AND e.locked_at < now() - interval '5 minutes')
          )
    ON CONFLICT (integration_id, kind) WHERE status = 'pending' DO NOTHING;

    GET DIAGNOSTICS v_rows = ROW_COUNT;
    v_count := v_count + v_rows;

    INSERT INTO public.email_sync_jobs (tenant_id, integration_id, kind, reason)
    SELECT i.tenant_id, i.id, 'sync', 'reconcile'
    FROM public.tenant_email_integrations i
    WHERE i.status IN ('connected', 'error')
      AND i.enabled
      AND i.refresh_token_encrypted IS NOT NULL
      AND (i.last_sync_at IS NULL OR i.last_sync_at < now() - interval '10 minutes')
      AND NOT EXISTS (
          SELECT 1 FROM public.email_sync_jobs j
          WHERE j.integration_id = i.id
            AND j.kind = 'sync'
            AND j.status = 'processing'
      )
    ON CONFLICT (integration_id, kind) WHERE status = 'pending' DO NOTHING;

    GET DIAGNOSTICS v_rows = ROW_COUNT;
    v_count := v_count + v_rows;

    INSERT INTO public.email_sync_jobs (tenant_id, integration_id, kind, reason)
    SELECT i.tenant_id, i.id, 'watch', 'renewal'
    FROM public.tenant_email_integrations i
    WHERE i.status IN ('connected', 'error')
      AND i.refresh_token_encrypted IS NOT NULL
      AND (i.watch_expiration IS NULL OR i.watch_expiration < now() + interval '4 days')
      AND NOT EXISTS (
          SELECT 1 FROM public.email_sync_jobs j
          WHERE j.integration_id = i.id
            AND j.kind = 'watch'
            AND (
                  j.status = 'processing'
                  -- A renewal that failed for good waits an hour before the
                  -- next try instead of being queued every minute.
               OR (j.status = 'failed' AND j.completed_at > now() - interval '1 hour')
                )
      )
    ON CONFLICT (integration_id, kind) WHERE status = 'pending' DO NOTHING;

    GET DIAGNOSTICS v_rows = ROW_COUNT;
    v_count := v_count + v_rows;

    -- Finished jobs are diagnostics, not history: keep a week.
    DELETE FROM public.email_sync_jobs
    WHERE status IN ('completed', 'failed')
      AND completed_at < now() - interval '7 days';

    -- A connected inbox may be a person's own: mail that was not for the
    -- support address is kept only as long as dedupe needs it (Gmail history
    -- is not replayed past a week), and never with its headers.
    DELETE FROM public.email_inbound_events
    WHERE status = 'ignored'
      AND ignore_reason = 'not_support_address'
      AND created_at < now() - interval '30 days';

    RETURN v_count;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.email_ingest_schedule() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.email_ingest_schedule() TO service_role;
