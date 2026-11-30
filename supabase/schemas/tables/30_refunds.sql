-- =====================================================
-- Refunds
-- =====================================================
--
-- Every refund of a PayPal charge, whoever made it: a platform admin from the
-- console (source 'admin'), or someone in the PayPal dashboard, learned from
-- the PAYMENT.*.REFUNDED webhook (source 'paypal').
--
-- One row per PayPal refund. `id` is also the PayPal-Request-Id of a refund
-- the console issues, so a retried request can never refund twice, and
-- `paypal_refund_id` is unique, so a redelivered webhook never adds a second
-- row. invoices.amount_refunded is the sum of the completed rows.
--
-- Written only by the service role (the Edge Functions).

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
