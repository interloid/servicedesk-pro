-- =====================================================
-- Annual renewal reminder: sent once per billing period
--
-- reconcile-subscriptions used to treat a reminder as sent while its
-- notification existed. Users can delete notifications, so a cleared reminder
-- went out again on the next hourly run. The period it was sent for now lives
-- on the subscription, claimed before sending.
-- =====================================================

alter table public.subscriptions
    add column if not exists renewal_reminder_sent_for date;

comment on column public.subscriptions.renewal_reminder_sent_for is
'Billing period (its end date) the annual renewal reminder was sent for.';

-- Reminders already sent stay sent.
update public.subscriptions s
set renewal_reminder_sent_for = s.current_period_end::date
where s.current_period_end is not null
  and exists (
      select 1
      from public.notifications n
      where n.tenant_id = s.tenant_id
        and n.type = 'billing'
        and n.payload_json ->> 'notice_key'
            = 'renewal:' || s.id || ':' || to_char(s.current_period_end, 'YYYY-MM-DD')
  );
