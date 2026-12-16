-- Public privacy and terms pages (2026-12-16). Mirrors the reserved-slug list
-- in supabase/schemas/tables/03_tenants.sql.

-- /privacy and /terms are public pages now, so no new workspace may take them
-- as its address (RESERVED_LABELS in src/lib/tenancy.ts). NOT VALID like the
-- original: existing rows are untouched.
alter table public.tenants
    drop constraint if exists tenants_slug_not_reserved;

alter table public.tenants
    add constraint tenants_slug_not_reserved
    check (
        slug <> all (array[
            'www', 'app', 'api', 'admin', 'auth', 'static', 'assets', 'cdn', 'mail',
            'login', 'signup', 'setup', 'contact-sales', 'forgot-password',
            'reset-password', 'tickets', 'views', 'customers', 'reports', 'settings',
            'account', 'billing', 'plans', 'payment', 'sla', 'kb', 'macros',
            'unauthorized', 'portal', 'platform', 'maintenance', 'blocked', 'home',
            'case-study', 'privacy', 'terms'
        ])
    ) not valid;

comment on constraint tenants_slug_not_reserved on public.tenants is
'Reserved labels are the app''s own paths (RESERVED_LABELS in src/lib/tenancy.ts). A workspace on one of them shadows a central route -- a tenant called "portal" takes /portal/requests for its own queue and makes its own portal unreachable. NOT VALID: enforced for new and updated rows only, so an existing address is never rewritten by a migration.';
