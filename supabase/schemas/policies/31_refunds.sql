-- =====================================================
-- File: 31_refunds.sql
-- Description: RLS Policies for Refunds
-- =====================================================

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
