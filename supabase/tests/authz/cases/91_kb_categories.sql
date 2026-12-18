-- Knowledge base categories (migration 20261216120000). Each workspace has its
-- own list, starting with the seven defaults. Staff read it; Workspace Admins
-- and Managers manage it. Alpha's published article is in 'Account' and its
-- draft in 'Billing and payments'.

-- Reading ------------------------------------------------------------------------

SELECT authz.expect_rows(
    'control',
    format('%s reads the workspace''s seven default categories', v.role),
    authz.claims(v.usr, 'a_tenant', v.role),
    'authenticated',
    format('SELECT 1 FROM public.kb_categories WHERE tenant_id = %L', authz.id('a_tenant')),
    7
)
FROM (VALUES
    ('a_admin', 'tenant_admin'),
    ('a_manager', 'manager'),
    ('a_agent', 'agent')
) AS v(usr, role);

SELECT authz.expect_rows(
    'attack',
    format('%s cannot read the category table', v.role),
    authz.claims(v.usr, 'a_tenant', v.role),
    'authenticated',
    'SELECT 1 FROM public.kb_categories',
    0
)
FROM (VALUES
    ('a_billing', 'billing_admin'),
    ('a_customer_user', 'customer')
) AS v(usr, role);

SELECT authz.expect_refused(
    'a signed-out visitor cannot read the category table',
    NULL,
    'anon',
    'SELECT 1 FROM public.kb_categories',
    ARRAY['0rows', '42501']
);

SELECT authz.expect_refused(
    'a signed-in user with no workspace cannot read any category',
    authz.claims('outsider'),
    'authenticated',
    'SELECT 1 FROM public.kb_categories',
    ARRAY['0rows', '42501']
);

SELECT authz.expect_refused(
    'Beta''s Workspace Admin cannot read Alpha''s categories',
    authz.claims('b_admin', 'b_tenant', 'tenant_admin'),
    'authenticated',
    format('SELECT 1 FROM public.kb_categories WHERE tenant_id = %L', authz.id('a_tenant')),
    ARRAY['0rows', '42501']
);

-- The portal ---------------------------------------------------------------------

SELECT authz.expect_rows(
    'control',
    'the portal lists only categories with a published article',
    NULL,
    'anon',
    format('SELECT 1 FROM public.kb_portal_categories(%L) WHERE name = ''Account''', authz.id('a_tenant')),
    1
);

SELECT authz.expect_rows(
    'attack',
    'the portal does not reveal a category that holds only a draft',
    NULL,
    'anon',
    format(
        'SELECT 1 FROM public.kb_portal_categories(%L) WHERE name <> ''Account''',
        authz.id('a_tenant')
    ),
    0
);

-- Adding -------------------------------------------------------------------------

SELECT authz.expect_allowed(
    format('%s adds a category', v.role),
    authz.claims(v.usr, 'a_tenant', v.role),
    'authenticated',
    format(
        $sql$INSERT INTO public.kb_categories (tenant_id, name) VALUES (%L, 'Shipping')$sql$,
        authz.id('a_tenant')
    )
)
FROM (VALUES
    ('a_admin', 'tenant_admin'),
    ('a_manager', 'manager')
) AS v(usr, role);

SELECT authz.expect_refused(
    format('%s cannot add a category', v.role),
    authz.claims(v.usr, 'a_tenant', v.role),
    'authenticated',
    format(
        $sql$INSERT INTO public.kb_categories (tenant_id, name) VALUES (%L, 'Shipping')$sql$,
        authz.id('a_tenant')
    ),
    ARRAY['42501']
)
FROM (VALUES
    ('a_agent', 'agent'),
    ('a_billing', 'billing_admin'),
    ('a_customer_user', 'customer')
) AS v(usr, role);

SELECT authz.expect_refused(
    'Beta''s Workspace Admin cannot add a category to Alpha',
    authz.claims('b_admin', 'b_tenant', 'tenant_admin'),
    'authenticated',
    format(
        $sql$INSERT INTO public.kb_categories (tenant_id, name) VALUES (%L, 'Shipping')$sql$,
        authz.id('a_tenant')
    ),
    ARRAY['42501']
);

SELECT authz.expect_refused(
    'a category name is unique in a workspace, whatever its case',
    authz.claims('a_manager', 'a_tenant', 'manager'),
    'authenticated',
    format(
        $sql$INSERT INTO public.kb_categories (tenant_id, name) VALUES (%L, '  account ')$sql$,
        authz.id('a_tenant')
    ),
    ARRAY['23505']
);

-- Changing and deleting ----------------------------------------------------------

SELECT authz.expect_allowed(
    'a Manager renames and describes a category',
    authz.claims('a_manager', 'a_tenant', 'manager'),
    'authenticated',
    format(
        $sql$UPDATE public.kb_categories SET name = 'Policies and terms', description = 'How we work.'
             WHERE tenant_id = %L AND name = 'Policies'$sql$,
        authz.id('a_tenant')
    )
);

SELECT authz.expect_refused(
    format('%s cannot change a category', v.who),
    authz.claims(v.usr, v.tenant, v.role),
    'authenticated',
    format(
        $sql$UPDATE public.kb_categories SET name = 'Hijacked' WHERE tenant_id = %L AND name = 'Policies'$sql$,
        authz.id('a_tenant')
    ),
    ARRAY['0rows', '42501']
)
FROM (VALUES
    ('an agent', 'a_agent', 'a_tenant', 'agent'),
    ('Beta''s Manager', 'b_manager', 'b_tenant', 'manager')
) AS v(who, usr, tenant, role);

SELECT authz.expect_refused(
    format('%s cannot delete a category', v.who),
    authz.claims(v.usr, v.tenant, v.role),
    'authenticated',
    format(
        $sql$DELETE FROM public.kb_categories WHERE tenant_id = %L AND name = 'Policies'$sql$,
        authz.id('a_tenant')
    ),
    ARRAY['0rows', '42501']
)
FROM (VALUES
    ('an agent', 'a_agent', 'a_tenant', 'agent'),
    ('Beta''s Workspace Admin', 'b_admin', 'b_tenant', 'tenant_admin')
) AS v(who, usr, tenant, role);

SELECT authz.expect_allowed(
    'a Manager deletes a category with no articles',
    authz.claims('a_manager', 'a_tenant', 'manager'),
    'authenticated',
    format(
        $sql$DELETE FROM public.kb_categories WHERE tenant_id = %L AND name = 'Policies'$sql$,
        authz.id('a_tenant')
    )
);

SELECT authz.expect_refused(
    format('a Workspace Admin cannot delete a category that holds %s', v.what),
    authz.claims('a_admin', 'a_tenant', 'tenant_admin'),
    'authenticated',
    format(
        $sql$DELETE FROM public.kb_categories WHERE tenant_id = %L AND name = %L$sql$,
        authz.id('a_tenant'), v.category
    ),
    ARRAY['23503']
)
FROM (VALUES
    ('Account', 'a published article'),
    ('Billing and payments', 'a draft')
) AS v(category, what);

SELECT authz.expect_rows(
    'attack',
    'moving a category to another workspace leaves it where it was',
    authz.claims('a_admin', 'a_tenant', 'tenant_admin'),
    'authenticated',
    format(
        $sql$WITH u AS (
                 UPDATE public.kb_categories SET tenant_id = %L
                 WHERE tenant_id = %L AND name = 'Policies'
                 RETURNING tenant_id
             )
             SELECT 1 FROM u WHERE tenant_id <> %L$sql$,
        authz.id('b_tenant'), authz.id('a_tenant'), authz.id('a_tenant')
    ),
    0
);

-- Articles and their category ----------------------------------------------------

SELECT authz.expect_refused(
    format('an article cannot use %s', v.what),
    authz.claims('a_manager', 'a_tenant', 'manager'),
    'authenticated',
    format(
        $sql$INSERT INTO public.kb_articles (tenant_id, title, body, category, status, author_id)
             VALUES (%L, 'Stray', 'Text', %L, 'draft', %L)$sql$,
        authz.id('a_tenant'), v.category, authz.id('a_manager')
    ),
    ARRAY['23503']
)
FROM (VALUES
    ('Not a category', 'a category the workspace does not have'),
    ('Shipping', 'a category only another workspace has')
) AS v(category, what);

SELECT authz.expect_rows(
    'control',
    'an article''s category takes the workspace''s spelling',
    authz.claims('a_agent', 'a_tenant', 'agent'),
    'authenticated',
    format(
        $sql$WITH i AS (
                 INSERT INTO public.kb_articles (tenant_id, title, body, category, status, author_id)
                 VALUES (%L, 'Case', 'Text', ' troubleshooting ', 'draft', %L)
                 RETURNING category
             )
             SELECT 1 FROM i WHERE category = 'Troubleshooting'$sql$,
        authz.id('a_tenant'), authz.id('a_agent')
    ),
    1
);

-- Renaming a category renames it on its articles, without counting as an edit
-- of them. Needs two statements, so it runs here rather than through the
-- one-statement helpers; the outer exception undoes it.
DO $rename$
DECLARE
    v_before_at timestamptz;
    v_before_by uuid;
    v_after_category text;
    v_after_at timestamptz;
    v_after_by uuid;
    v_error text;
    v_tenant uuid := authz.id('a_tenant');
    v_claims text := authz.claims('a_admin', 'a_tenant', 'tenant_admin')::text;
BEGIN
    BEGIN
        SELECT updated_at, updated_by INTO v_before_at, v_before_by
        FROM public.kb_articles WHERE id = authz.id('a_article');

        PERFORM set_config('request.jwt.claims', v_claims, true);
        SET LOCAL ROLE authenticated;
        UPDATE public.kb_categories SET name = 'Your account'
        WHERE tenant_id = v_tenant AND name = 'Account';
        RESET ROLE;
        PERFORM set_config('request.jwt.claims', '', true);

        SELECT category, updated_at, updated_by
        INTO v_after_category, v_after_at, v_after_by
        FROM public.kb_articles WHERE id = authz.id('a_article');

        -- Undo the rename; the values read above stay in the variables.
        RAISE EXCEPTION USING ERRCODE = 'AZ000';
    EXCEPTION
        WHEN SQLSTATE 'AZ000' THEN NULL;
        WHEN OTHERS THEN v_error := SQLSTATE || ' ' || SQLERRM;
    END;

    RESET ROLE;
    PERFORM set_config('request.jwt.claims', '', true);

    PERFORM authz.record(
        'control',
        'renaming a category renames it on its articles',
        v_error IS NULL AND v_after_category = 'Your account',
        coalesce(v_error, format('article category is %s', v_after_category))
    );
    PERFORM authz.record(
        'control',
        'a category rename does not change who last edited its articles, or when',
        v_error IS NULL
            AND v_after_at = v_before_at
            AND v_after_by IS NOT DISTINCT FROM v_before_by,
        coalesce(v_error, format('updated_at %s -> %s', v_before_at, v_after_at))
    );
END;
$rename$;

-- A new workspace ----------------------------------------------------------------

SELECT authz.expect_rows(
    'control',
    'every workspace starts with its own seven default categories',
    authz.claims('b_admin', 'b_tenant', 'tenant_admin'),
    'authenticated',
    format('SELECT 1 FROM public.kb_categories WHERE tenant_id = %L', authz.id('b_tenant')),
    7
);
