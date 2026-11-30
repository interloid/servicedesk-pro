-- =====================================================
-- Refunds: invoice totals and the audit trail
-- =====================================================
--
-- A refund row is written by two paths -- the console's refund action and the
-- PAYMENT.*.REFUNDED webhook (which also sees refunds made in the PayPal
-- dashboard) -- so the invoice side hangs off the table instead of either
-- writer:
--
--   * invoices.amount_refunded is recomputed as the sum of the COMPLETED
--     refunds, never incremented, so a redelivered event or a retry cannot
--     count a refund twice;
--   * invoices.status follows it: 'refunded' once the whole paid amount is
--     back, 'partially_refunded' before that;
--   * each refund that completes is recorded once in the workspace's audit
--     log, under Billing.

create or replace function public.refunds_sync_invoice()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    v_invoice public.invoices;
    v_total numeric(10,2);
    v_paid numeric(10,2);
begin
    select * into v_invoice
    from public.invoices
    where id = new.invoice_id
    for update;

    if not found then
        return null;
    end if;

    select coalesce(sum(r.amount), 0)
    into v_total
    from public.refunds r
    where r.invoice_id = new.invoice_id
      and r.status = 'completed';

    v_paid := coalesce(v_invoice.amount_paid, v_invoice.amount);

    update public.invoices
    set amount_refunded = v_total,
        status = case
            when v_total >= v_paid and v_paid > 0 then 'refunded'::public.invoice_status
            when v_total > 0 then 'partially_refunded'::public.invoice_status
            -- Every refund failed or was reversed: back to what it was.
            when v_invoice.status in ('refunded', 'partially_refunded')
                then 'paid'::public.invoice_status
            else v_invoice.status
        end,
        updated_at = now()
    where id = new.invoice_id
      and (amount_refunded is distinct from v_total
           or status is distinct from case
               when v_total >= v_paid and v_paid > 0 then 'refunded'::public.invoice_status
               when v_total > 0 then 'partially_refunded'::public.invoice_status
               when v_invoice.status in ('refunded', 'partially_refunded')
                   then 'paid'::public.invoice_status
               else v_invoice.status
           end);

    -- Audit: once, when the refund completes.
    if new.status = 'completed'
       and (tg_op = 'INSERT' or old.status is distinct from 'completed') then
        perform set_config(
            'app.audit_fallback_actor',
            coalesce(new.actor_id::text, ''),
            true
        );

        perform public.audit_record(
            new.tenant_id,
            'update',
            'invoice',
            new.invoice_id,
            jsonb_strip_nulls(jsonb_build_object(
                'summary', format(
                    'Refunded %s %s of %s%s',
                    new.currency,
                    to_char(new.amount, 'FM999999990.00'),
                    coalesce(
                        'invoice ' || nullif(v_invoice.invoice_number, ''),
                        'an invoice'
                    ),
                    case when new.source = 'paypal'
                        then ' (in PayPal)'
                        else ''
                    end
                ),
                'amount', new.amount,
                'currency', new.currency,
                'invoice_number', v_invoice.invoice_number,
                'reason', new.reason,
                'ended_access', case when new.ended_access then true end,
                'related', jsonb_strip_nulls(jsonb_build_object(
                    'paypal_refund_id', new.paypal_refund_id,
                    'paypal_txn_id', new.paypal_txn_id
                ))
            ))
        );

        perform set_config('app.audit_fallback_actor', '', true);
    end if;

    return null;
end;
$$;

revoke execute
on function public.refunds_sync_invoice()
from public, anon, authenticated;

drop trigger if exists refunds_sync_invoice on public.refunds;

create trigger refunds_sync_invoice
after insert or update of status, amount on public.refunds
for each row
execute function public.refunds_sync_invoice();
