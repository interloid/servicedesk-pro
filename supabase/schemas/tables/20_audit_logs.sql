-- =====================================================
-- Audit Logs
-- =====================================================

create table if not exists public.audit_logs
(
    id uuid primary key
        default gen_random_uuid(),

    -- Null only for platform-wide changes made in the console (plans, roles,
    -- platform settings), which belong to no workspace; see
    -- chk_audit_platform_tenant below.
    tenant_id uuid
        references public.tenants(id)
        on delete cascade,

    actor_id uuid
        references public.users(id)
        on delete set null,

    action audit_action
        not null,

    entity text
        not null,

    entity_id uuid,

    meta_json jsonb
        default '{}'::jsonb,

    ip inet,

    -- Page section, filled from entity/action by audit_logs_fill().
    -- 'general' is only the default (fill works the module out); sign-ins
    -- recorded before 20261118120000 keep 'authentication' and are hidden.
    module text
        not null
        default 'general'
        constraint chk_audit_module check (
            module in (
                'tickets',
                'conversations',
                'attachments',
                'users',
                'roles',
                'customers',
                'sla',
                'tenant',
                'billing',
                'platform',
                'support',
                'authentication',
                'general'
            )
        ),

    result text
        not null
        default 'success'
        constraint chk_audit_result check (result in ('success', 'failure')),

    user_agent text,

    created_at timestamptz
        not null
        default now(),

    constraint chk_audit_platform_tenant
        check (tenant_id is not null or module = 'platform')
);

create index idx_audit_tenant
on audit_logs(tenant_id);

create index idx_audit_actor
on audit_logs(actor_id);

create index idx_audit_entity
on audit_logs(entity,entity_id);

create index idx_audit_created
on audit_logs(created_at desc);

create index idx_audit_action
on audit_logs(action);

create index idx_audit_tenant_created
on audit_logs(tenant_id, created_at desc);

create index idx_audit_tenant_module_created
on audit_logs(tenant_id, module, created_at desc);
