-- =====================================================
-- Refunds
--
-- * public.refunds: one row per PayPal refund, issued from the platform
--   console or learned from the PAYMENT.*.REFUNDED webhook.
-- * invoices.amount_refunded: the sum of the completed refunds, kept by a
--   trigger, with invoice_status 'partially_refunded' until all of it is back.
-- * Each completed refund is recorded in the workspace's audit log.
-- =====================================================

alter type public.invoice_status add value if not exists 'partially_refunded';

alter table public.invoices
    add column if not exists amount_refunded numeric(10,2) not null default 0;

alter table public.invoices
    drop constraint if exists chk_invoice_amount_refunded,
    add constraint chk_invoice_amount_refunded check (amount_refunded >= 0);

alter table public.invoices
    drop constraint if exists invoices_tenant_id_id_key,
    add constraint invoices_tenant_id_id_key unique (tenant_id, id);

-- Invoices already marked refunded by the old webhook were whole refunds.
update public.invoices
set amount_refunded = coalesce(amount_paid, amount)
where status = 'refunded'
  and amount_refunded = 0;

create table if not exists public.refunds
(
    id uuid primary key
        default gen_random_uuid(),

    tenant_id uuid
        not null
        references public.tenants(id)
        on delete cascade,

    invoice_id uuid
        not null,

    paypal_refund_id text
        unique,

    -- The capture / sale that was refunded (invoices.paypal_txn_id).
    paypal_txn_id text
        not null,

    amount numeric(10,2)
        not null,

    currency text
        not null
        default 'USD',

    status text
        not null
        default 'pending',

    reason text,

    source text
        not null
        default 'admin',

    -- The platform admin who issued it; null for a PayPal-side refund.
    actor_id uuid
        references public.users(id)
        on delete set null,

    -- Also cancelled the subscription and moved the workspace to Free.
    ended_access boolean
        not null
        default false,

    failure_reason text,

    created_at timestamptz
        not null
        default now(),

    updated_at timestamptz
        not null
        default now(),

    constraint chk_refund_amount
        check (amount > 0),

    constraint chk_refund_status
        check (status in ('pending', 'completed', 'failed')),

    constraint chk_refund_source
        check (source in ('admin', 'paypal')),

    -- Tenant-consistent (SEC-032): a refund stays in its invoice's workspace.
    constraint refunds_invoice_id_fkey
        foreign key (tenant_id, invoice_id)
        references public.invoices (tenant_id, id)
        on delete cascade
);

create index if not exists idx_refunds_tenant
on public.refunds (tenant_id, created_at desc);

create index if not exists idx_refunds_invoice
on public.refunds (invoice_id);

comment on table public.refunds is
'Refunds of PayPal charges, one per PayPal refund. Service role writes only.';

ALTER TABLE public.refunds
ENABLE ROW LEVEL SECURITY;

-- Same readers as the invoices they belong to.
CREATE POLICY "refunds_select"
ON public.refunds
FOR SELECT
TO authenticated
USING (
    tenant_id = public.current_tenant_id()
    AND public.is_active_membership()
    AND public.current_tenant_role() IN (
        'tenant_admin',
        'billing_admin'
    )
);

-- No INSERT, UPDATE or DELETE for signed-in users: refunds are issued and
-- recorded only by the billing Edge Functions with the service role.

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
