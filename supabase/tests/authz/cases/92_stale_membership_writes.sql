-- A token outlives the membership it was minted from (SEC-005, SEC-030).
-- Migration 20261216180000: writes on tickets, messages, tags, customers,
-- business hours and SLA need a live membership with the token's role.
--
-- Each person below acts with the same claims before and after their
-- membership changes, the way a browser keeps its token for up to an hour.
-- Their own users, so the other case files' fixtures are untouched.

DO $$
DECLARE
    v_user uuid;
    v_customer uuid;
    v_ticket uuid;
    p record;
BEGIN
    FOR p IN
        SELECT * FROM (VALUES
            ('a_leaver', 'agent'),
            ('a_demoted', 'manager'),
            ('a_lapsed_customer_user', 'customer')
        ) AS t(key, role)
    LOOP
        INSERT INTO auth.users (email, email_confirmed_at)
        VALUES (format('%s@authz-alpha.authz.test', p.key), now())
        RETURNING id INTO v_user;

        INSERT INTO public.users (id, email, full_name)
        VALUES (v_user, format('%s@authz-alpha.authz.test', p.key), initcap(replace(p.key, '_', ' ')));

        INSERT INTO public.memberships (tenant_id, user_id, role, status)
        VALUES (authz.id('a_tenant'), v_user, p.role, 'active');

        INSERT INTO authz.ids VALUES (p.key, v_user);
    END LOOP;

    INSERT INTO public.customers (tenant_id, email, full_name, portal_user_id)
    VALUES (authz.id('a_tenant'), 'a_lapsed_customer_user@authz-alpha.authz.test',
            'Lapsed Customer', authz.id('a_lapsed_customer_user'))
    RETURNING id INTO v_customer;

    INSERT INTO public.tickets (tenant_id, subject, description, requester_customer_id)
    VALUES (authz.id('a_tenant'), 'Lapsed customer ticket', 'Still waiting.', v_customer)
    RETURNING id INTO v_ticket;

    INSERT INTO authz.ids VALUES
        ('a_lapsed_customer', v_customer),
        ('a_lapsed_ticket', v_ticket);

    -- A reply the leaver posted while they were still on the team.
    INSERT INTO public.ticket_messages (tenant_id, ticket_id, author_type, author_id, body)
    VALUES (authz.id('a_tenant'), authz.id('a_ticket'), 'agent', authz.id('a_leaver'), 'Checking the logs.');

    -- An SLA policy with no targets yet, for the demoted manager to try.
    INSERT INTO public.sla_policies (tenant_id, name)
    VALUES (authz.id('a_tenant'), 'Weekend cover')
    RETURNING id INTO v_ticket;

    INSERT INTO authz.ids VALUES ('a_bare_policy', v_ticket);
END;
$$;

-- Before: each of them can write ------------------------------------------------

SELECT authz.expect_allowed(
    'an active agent can update a ticket (before removal)',
    authz.claims('a_leaver', 'a_tenant', 'agent'),
    'authenticated',
    format($sql$UPDATE public.tickets SET subject = 'Still looking' WHERE id = %L$sql$, authz.id('a_ticket'))
);

SELECT authz.expect_allowed(
    'an active agent can reply on a ticket (before removal)',
    authz.claims('a_leaver', 'a_tenant', 'agent'),
    'authenticated',
    format(
        $sql$INSERT INTO public.ticket_messages (tenant_id, ticket_id, author_type, author_id, body)
             VALUES (%L, %L, 'agent', %L, 'On it.')$sql$,
        authz.id('a_tenant'), authz.id('a_ticket'), authz.id('a_leaver')
    )
);

SELECT authz.expect_allowed(
    'an active manager can change an SLA policy (before demotion)',
    authz.claims('a_demoted', 'a_tenant', 'manager'),
    'authenticated',
    format($sql$UPDATE public.sla_policies SET name = name WHERE id = %L$sql$, authz.id('a_policy'))
);

SELECT authz.expect_allowed(
    'an active customer can reply on their own ticket (before their access lapses)',
    authz.claims('a_lapsed_customer_user', 'a_tenant', 'customer'),
    'authenticated',
    format(
        $sql$INSERT INTO public.ticket_messages (tenant_id, ticket_id, author_type, author_id, body, visibility)
             VALUES (%L, %L, 'customer', %L, 'Any news?', 'public')$sql$,
        authz.id('a_tenant'), authz.id('a_lapsed_ticket'), authz.id('a_lapsed_customer')
    )
);

-- The membership changes; the tokens don't ------------------------------------

DELETE FROM public.memberships
WHERE tenant_id = authz.id('a_tenant') AND user_id = authz.id('a_leaver');

UPDATE public.memberships
SET role = 'agent'
WHERE tenant_id = authz.id('a_tenant') AND user_id = authz.id('a_demoted');

UPDATE public.memberships
SET status = 'disabled'
WHERE tenant_id = authz.id('a_tenant') AND user_id = authz.id('a_lapsed_customer_user');

-- After: a removed agent's old token writes nothing ----------------------------

SELECT authz.expect_refused(
    'a removed agent cannot create a ticket with their old token',
    authz.claims('a_leaver', 'a_tenant', 'agent'),
    'authenticated',
    format(
        $sql$INSERT INTO public.tickets (tenant_id, subject, description, requester_customer_id)
             VALUES (%L, 'Parting shot', 'x', %L)$sql$,
        authz.id('a_tenant'), authz.id('a_customer')
    ),
    ARRAY['42501']
);

SELECT authz.expect_refused(
    'a removed agent cannot update a ticket with their old token',
    authz.claims('a_leaver', 'a_tenant', 'agent'),
    'authenticated',
    format($sql$UPDATE public.tickets SET status = 'closed' WHERE id = %L$sql$, authz.id('a_ticket')),
    ARRAY['0rows']
);

SELECT authz.expect_refused(
    'a removed agent cannot reply on a ticket with their old token',
    authz.claims('a_leaver', 'a_tenant', 'agent'),
    'authenticated',
    format(
        $sql$INSERT INTO public.ticket_messages (tenant_id, ticket_id, author_type, author_id, body)
             VALUES (%L, %L, 'agent', %L, 'Goodbye.')$sql$,
        authz.id('a_tenant'), authz.id('a_ticket'), authz.id('a_leaver')
    ),
    ARRAY['42501']
);

SELECT authz.expect_refused(
    'a removed agent cannot edit their own earlier reply with their old token',
    authz.claims('a_leaver', 'a_tenant', 'agent'),
    'authenticated',
    format(
        $sql$UPDATE public.ticket_messages SET body = 'edited' WHERE ticket_id = %L AND author_id = %L$sql$,
        authz.id('a_ticket'), authz.id('a_leaver')
    ),
    ARRAY['0rows']
);

SELECT authz.expect_refused(
    'a removed agent cannot create a tag with their old token',
    authz.claims('a_leaver', 'a_tenant', 'agent'),
    'authenticated',
    format($sql$INSERT INTO public.tags (tenant_id, name) VALUES (%L, 'gone')$sql$, authz.id('a_tenant')),
    ARRAY['42501']
);

SELECT authz.expect_refused(
    'a removed agent cannot untag a ticket with their old token',
    authz.claims('a_leaver', 'a_tenant', 'agent'),
    'authenticated',
    format($sql$DELETE FROM public.ticket_tags WHERE ticket_id = %L$sql$, authz.id('a_ticket')),
    ARRAY['0rows']
);

-- After: a demoted manager keeps none of the manager's writes ------------------

-- (Changing or deleting an existing policy already found nothing: the SLA
-- tables' SELECT policies check the membership, and UPDATE and DELETE only
-- reach rows SELECT can see. Creating one did not need to see anything.)
SELECT authz.expect_refused(
    'a demoted manager cannot create an SLA policy with their old token',
    authz.claims('a_demoted', 'a_tenant', 'manager'),
    'authenticated',
    format($sql$INSERT INTO public.sla_policies (tenant_id, name) VALUES (%L, 'Lax')$sql$, authz.id('a_tenant')),
    ARRAY['42501']
);

SELECT authz.expect_refused(
    'a demoted manager cannot add an SLA target with their old token',
    authz.claims('a_demoted', 'a_tenant', 'manager'),
    'authenticated',
    format(
        $sql$INSERT INTO public.sla_policy_targets
                 (tenant_id, policy_id, priority_scope, first_response_mins, resolution_mins,
                  first_response_unit, resolution_unit)
             VALUES (%L, %L, 'low', 9999, 9999, 'minutes', 'minutes')$sql$,
        authz.id('a_tenant'), authz.id('a_bare_policy')
    ),
    ARRAY['42501']
);

SELECT authz.expect_refused(
    'a demoted manager cannot change business hours with their old token',
    authz.claims('a_demoted', 'a_tenant', 'manager'),
    'authenticated',
    format($sql$UPDATE public.business_hours SET updated_at = now() WHERE id = %L$sql$, authz.id('a_hours')),
    ARRAY['0rows']
);

SELECT authz.expect_refused(
    'a demoted manager cannot add a customer with their old token',
    authz.claims('a_demoted', 'a_tenant', 'manager'),
    'authenticated',
    format(
        $sql$INSERT INTO public.customers (tenant_id, email, full_name) VALUES (%L, 'x@example.test', 'X')$sql$,
        authz.id('a_tenant')
    ),
    ARRAY['42501']
);

SELECT authz.expect_refused(
    'a demoted manager cannot delete a reply with their old token',
    authz.claims('a_demoted', 'a_tenant', 'manager'),
    'authenticated',
    format($sql$DELETE FROM public.ticket_messages WHERE id = %L$sql$, authz.id('a_message')),
    ARRAY['0rows']
);

-- SEC-030: no stale token can grant itself a new membership.
SELECT authz.expect_refused(
    'a demoted manager cannot re-grant themselves a membership with their old token',
    authz.claims('a_demoted', 'a_tenant', 'manager'),
    'authenticated',
    format(
        $sql$INSERT INTO public.memberships (tenant_id, user_id, role, status) VALUES (%L, %L, 'tenant_admin', 'active')$sql$,
        authz.id('a_tenant'), authz.id('a_leaver')
    ),
    ARRAY['42501']
);

SELECT authz.expect_allowed(
    'a demoted manager can still work as an agent once their token carries the new role',
    authz.claims('a_demoted', 'a_tenant', 'agent'),
    'authenticated',
    format($sql$UPDATE public.tickets SET subject = 'Picked up' WHERE id = %L$sql$, authz.id('a_ticket'))
);

-- After: a disabled customer's portal token posts nothing ----------------------

SELECT authz.expect_refused(
    'a disabled customer cannot reply on their own ticket with their old token',
    authz.claims('a_lapsed_customer_user', 'a_tenant', 'customer'),
    'authenticated',
    format(
        $sql$INSERT INTO public.ticket_messages (tenant_id, ticket_id, author_type, author_id, body, visibility)
             VALUES (%L, %L, 'customer', %L, 'Hello?', 'public')$sql$,
        authz.id('a_tenant'), authz.id('a_lapsed_ticket'), authz.id('a_lapsed_customer')
    ),
    ARRAY['42501']
);

-- Everyone else is unaffected ----------------------------------------------------

SELECT authz.expect_allowed(
    'an agent who is still a member can update a ticket',
    authz.claims('a_agent', 'a_tenant', 'agent'),
    'authenticated',
    format($sql$UPDATE public.tickets SET subject = 'Fixed' WHERE id = %L$sql$, authz.id('a_ticket'))
);

SELECT authz.expect_allowed(
    'a manager who is still a member can change an SLA policy',
    authz.claims('a_manager', 'a_tenant', 'manager'),
    'authenticated',
    format($sql$UPDATE public.sla_policies SET name = name WHERE id = %L$sql$, authz.id('a_policy'))
);


-- Platform-wide audit rows (SEC-15, migration 20261216180200) --------------------

INSERT INTO public.audit_logs (tenant_id, action, entity, module, meta_json)
VALUES (NULL, 'update', 'plan', 'platform', '{"summary": "Updated a plan''s limits and features"}');

SELECT authz.expect_allowed(
    'the console records a platform-wide change with no workspace',
    NULL,
    'service_role',
    $sql$INSERT INTO public.audit_logs (tenant_id, action, entity, module, meta_json)
         VALUES (NULL, 'update', 'platform_settings', 'platform', '{"summary": "Updated the platform settings"}')$sql$
);

SELECT authz.expect_refused(
    'only a platform entry may have no workspace',
    NULL,
    'service_role',
    $sql$INSERT INTO public.audit_logs (tenant_id, action, entity, module) VALUES (NULL, 'update', 'ticket', 'tickets')$sql$,
    ARRAY['23514']
);

SELECT authz.expect_rows(
    'attack',
    'a tenant admin does not see platform-wide audit entries',
    authz.claims('a_admin', 'a_tenant', 'tenant_admin'),
    'authenticated',
    $sql$SELECT 1 FROM public.audit_logs WHERE tenant_id IS NULL$sql$,
    0
);

SELECT authz.expect_refused(
    'a tenant admin cannot write a platform-wide audit entry',
    authz.claims('a_admin', 'a_tenant', 'tenant_admin'),
    'authenticated',
    $sql$INSERT INTO public.audit_logs (tenant_id, actor_id, action, entity, module)
         VALUES (NULL, auth.uid(), 'export', 'audit_log', 'platform')$sql$,
    ARRAY['42501']
);

SELECT authz.expect_refused(
    'a platform-wide audit entry cannot be changed',
    NULL,
    'service_role',
    $sql$UPDATE public.audit_logs SET entity = 'x' WHERE tenant_id IS NULL$sql$,
    ARRAY['42501']
);


-- Private bucket content types (SEC-11) -----------------------------------------
-- Storage enforces allowed_mime_types in its API, not in Postgres, so this
-- checks the configuration the API reads.

SELECT authz.record(
    'attack',
    format('the %s bucket refuses %s', b.id, t.mime),
    b.allowed_mime_types IS NOT NULL AND NOT (t.mime = ANY (b.allowed_mime_types)),
    format('allowed_mime_types = %s', coalesce(b.allowed_mime_types::text, 'any'))
)
FROM storage.buckets AS b
CROSS JOIN (VALUES ('text/html'), ('image/svg+xml'), ('application/javascript')) AS t(mime)
WHERE b.id IN ('ticket-attachments', 'invoices')
ORDER BY b.id, t.mime;

SELECT authz.record(
    'control',
    'the invoices bucket takes PDFs',
    'application/pdf' = ANY (allowed_mime_types),
    format('allowed_mime_types = %s', allowed_mime_types)
)
FROM storage.buckets WHERE id = 'invoices';

SELECT authz.record(
    'control',
    'the ticket-attachments bucket takes PDFs, images and logs',
    allowed_mime_types @> ARRAY['application/pdf', 'image/png', 'text/plain'],
    format('allowed_mime_types = %s', allowed_mime_types)
)
FROM storage.buckets WHERE id = 'ticket-attachments';
