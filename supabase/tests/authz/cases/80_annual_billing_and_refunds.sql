-- Annual billing (migration 20261130120000) and refunds (20261130130000).

-- Plans ---------------------------------------------------------------------

SELECT authz.expect_rows(
    'control',
    'price_month is the monthly equivalent of an annual price',
    NULL,
    'anon',
    $sql$SELECT 1 FROM public.plans
         WHERE billing_interval = 'year'
           AND price_month = round(price_amount / 12, 2)
         LIMIT 1$sql$,
    1
);

SELECT authz.expect_refused(
    'price_month cannot be written: it is derived from price_amount',
    NULL,
    'service_role',
    $sql$UPDATE public.plans SET price_month = 1 WHERE tier = 'pro'$sql$,
    ARRAY['428C9']
);

SELECT authz.expect_refused(
    'an annual plan cannot be free (price_month = 0 means Free)',
    NULL,
    'service_role',
    $sql$UPDATE public.plans SET price_amount = 0 WHERE billing_interval = 'year'$sql$,
    ARRAY['23514']
);

SELECT authz.expect_refused(
    'a tier has one plan per interval',
    NULL,
    'service_role',
    $sql$INSERT INTO public.plans (code, name, tier, billing_interval, price_amount, seat_limit)
         VALUES ('P-DUPLICATEPRO1', 'Pro Yearly Again', 'pro', 'year', 250, 15)$sql$,
    ARRAY['23505']
);

SELECT authz.expect_refused(
    'a tenant admin cannot change a plan''s price',
    authz.claims('a_admin', 'a_tenant', 'tenant_admin'),
    'authenticated',
    $sql$UPDATE public.plans SET price_amount = 1 WHERE tier = 'pro'$sql$,
    ARRAY['0rows', '42501']
);

-- Refunds -------------------------------------------------------------------

SELECT authz.expect_rows(
    'control',
    'a billing admin of the workspace can read its refunds',
    authz.claims('a_admin', 'a_tenant', 'tenant_admin'),
    'authenticated',
    format(
        'SELECT 1 FROM public.refunds WHERE tenant_id = %L',
        authz.id('a_tenant')
    ),
    1
);

SELECT authz.expect_refused(
    'an agent cannot read refunds',
    authz.claims('a_agent', 'a_tenant', 'agent'),
    'authenticated',
    format(
        'SELECT 1 FROM public.refunds WHERE tenant_id = %L',
        authz.id('a_tenant')
    ),
    ARRAY['0rows', '42501']
);

SELECT authz.expect_refused(
    'a tenant admin cannot record a refund',
    authz.claims('a_admin', 'a_tenant', 'tenant_admin'),
    'authenticated',
    format(
        $sql$INSERT INTO public.refunds (tenant_id, invoice_id, paypal_txn_id, amount)
             VALUES (%L, %L, 'TXN-a', 1)$sql$,
        authz.id('a_tenant'),
        authz.id('a_invoice')
    ),
    ARRAY['42501']
);

SELECT authz.expect_refused(
    'a refund cannot point at another workspace''s invoice',
    NULL,
    'service_role',
    format(
        $sql$INSERT INTO public.refunds (tenant_id, invoice_id, paypal_txn_id, amount)
             VALUES (%L, %L, 'TXN-b', 1)$sql$,
        authz.id('a_tenant'),
        authz.id('b_invoice')
    ),
    ARRAY['23503']
);

SELECT authz.expect_rows(
    'control',
    'a partial refund marks the invoice partially refunded, with the amount',
    NULL,
    'service_role',
    format(
        $sql$SELECT 1 FROM public.invoices
             WHERE id = %L AND status = 'partially_refunded' AND amount_refunded = 9$sql$,
        authz.id('a_invoice')
    ),
    1
);


-- Each case is rolled back, so the follow-on effects of a refund (the
-- trigger's invoice update and audit entry) are read in the same call.
CREATE FUNCTION public.authz_refund_rest_case(p_tenant uuid, p_invoice uuid)
RETURNS TABLE (status text, amount_refunded numeric, audited bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
BEGIN
    INSERT INTO public.refunds
        (tenant_id, invoice_id, paypal_refund_id, paypal_txn_id, amount, status, source)
    VALUES (p_tenant, p_invoice, 'REF-a-rest', 'TXN-a', 20, 'completed', 'admin');

    RETURN QUERY
    SELECT i.status::text,
           i.amount_refunded,
           (SELECT count(*) FROM public.audit_logs a
            WHERE a.tenant_id = p_tenant
              AND a.entity = 'invoice'
              AND a.meta_json ->> 'summary' LIKE 'Refunded USD 20.00%')
    FROM public.invoices i
    WHERE i.id = p_invoice;
END;
$f$;

GRANT EXECUTE ON FUNCTION public.authz_refund_rest_case(uuid, uuid) TO service_role;

SELECT authz.expect_rows(
    'control',
    'refunding the rest marks the invoice refunded, totals the refunds and audits it',
    NULL,
    'service_role',
    format(
        $sql$SELECT 1 FROM public.authz_refund_rest_case(%L, %L)
             WHERE status = 'refunded' AND amount_refunded = 29 AND audited = 1$sql$,
        authz.id('a_tenant'),
        authz.id('a_invoice')
    ),
    1
);

SELECT authz.expect_refused(
    'the same PayPal refund cannot be recorded twice',
    NULL,
    'service_role',
    format(
        $sql$INSERT INTO public.refunds (tenant_id, invoice_id, paypal_refund_id, paypal_txn_id, amount, status, source)
             VALUES (%1$L, %2$L, 'REF-dup', 'TXN-a', 1, 'completed', 'paypal'),
                    (%1$L, %2$L, 'REF-dup', 'TXN-a', 1, 'completed', 'paypal')$sql$,
        authz.id('a_tenant'),
        authz.id('a_invoice')
    ),
    ARRAY['23505']
);

SELECT authz.expect_rows(
    'control',
    'a refund made in PayPal is audited too',
    NULL,
    'service_role',
    format(
        $sql$SELECT 1 FROM public.audit_logs
             WHERE tenant_id = %L AND entity = 'invoice'
               AND meta_json ->> 'summary' LIKE 'Refunded USD 9.00 of %% (in PayPal)'$sql$,
        authz.id('a_tenant')
    ),
    1
);

DROP FUNCTION public.authz_refund_rest_case(uuid, uuid);
