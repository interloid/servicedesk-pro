-- Platform-wide changes in the audit log (SEC-15).
--
-- The console's plan, role and settings changes belong to no workspace, so they
-- could not be written to audit_logs (tenant_id was NOT NULL) and went only to
-- console.info. A row without a tenant is now allowed for the platform module
-- only, so every workspace event still names its workspace.
--
-- Nothing else changes for workspaces: every tenant policy on audit_logs
-- matches tenant_id = current_tenant_id(), which a null never equals, so these
-- rows are visible only through the service role (the console's Audit page).
-- They are append-only like every other row (audit_logs_immutable), and as no
-- tenant owns them, no workspace deletion cascades them away.

alter table public.audit_logs
    alter column tenant_id drop not null;

alter table public.audit_logs
    drop constraint if exists chk_audit_platform_tenant;

alter table public.audit_logs
    add constraint chk_audit_platform_tenant
    check (tenant_id is not null or module = 'platform');
