-- Knowledge base articles (migration 20261216110000). The table is staff-only;
-- the portal reads published articles through kb_portal_articles and
-- kb_portal_article, which never return a draft. Each workspace has a
-- published article (x_article) and an agent's draft (x_draft).

-- Reading the table -------------------------------------------------------------

SELECT authz.expect_rows(
    'control',
    format('%s reads the workspace''s drafts and published articles', v.role),
    authz.claims(v.usr, 'a_tenant', v.role),
    'authenticated',
    format('SELECT 1 FROM public.kb_articles WHERE tenant_id = %L', authz.id('a_tenant')),
    2
)
FROM (VALUES
    ('a_admin', 'tenant_admin'),
    ('a_manager', 'manager'),
    ('a_agent', 'agent')
) AS v(usr, role);

SELECT authz.expect_rows(
    'attack',
    format('%s cannot read the article table, drafts or published', v.role),
    authz.claims(v.usr, 'a_tenant', v.role),
    'authenticated',
    format('SELECT 1 FROM public.kb_articles WHERE tenant_id = %L', authz.id('a_tenant')),
    0
)
FROM (VALUES
    ('a_billing', 'billing_admin'),
    ('a_customer_user', 'customer')
) AS v(usr, role);

SELECT authz.expect_refused(
    'a signed-out visitor cannot read the article table',
    NULL,
    'anon',
    'SELECT 1 FROM public.kb_articles',
    ARRAY['0rows', '42501']
);

SELECT authz.expect_refused(
    'a signed-in user with no workspace cannot read any article',
    authz.claims('outsider'),
    'authenticated',
    'SELECT 1 FROM public.kb_articles',
    ARRAY['0rows', '42501']
);

SELECT authz.expect_refused(
    format('%s of another workspace cannot read Alpha''s %s', v.role, v.what),
    authz.claims(v.usr, 'b_tenant', v.role),
    'authenticated',
    format('SELECT 1 FROM public.kb_articles WHERE id = %L', authz.id(v.article)),
    ARRAY['0rows', '42501']
)
FROM (VALUES
    ('b_admin', 'tenant_admin', 'a_draft', 'draft'),
    ('b_admin', 'tenant_admin', 'a_article', 'published article'),
    ('b_agent', 'agent', 'a_draft', 'draft'),
    ('b_customer_user', 'customer', 'a_article', 'published article')
) AS v(usr, role, article, what);

-- The portal's published-only reads ---------------------------------------------

SELECT authz.expect_rows(
    'control',
    'the portal lists only the workspace''s published article',
    NULL,
    'anon',
    format('SELECT 1 FROM public.kb_portal_articles(%L)', authz.id('a_tenant')),
    1
);

SELECT authz.expect_rows(
    'control',
    'portal search finds a published article by its words',
    authz.claims('a_customer_user', 'a_tenant', 'customer'),
    'authenticated',
    format('SELECT 1 FROM public.kb_portal_articles(%L, %L)', authz.id('a_tenant'), 'forgot my password'),
    1
);

SELECT authz.expect_rows(
    'attack',
    'portal search never finds a draft''s words',
    NULL,
    'anon',
    format('SELECT 1 FROM public.kb_portal_articles(%L, %L)', authz.id('a_tenant'), 'price changes March'),
    0
);

SELECT authz.expect_rows(
    'attack',
    'the portal cannot open a draft by its id',
    authz.claims('a_customer_user', 'a_tenant', 'customer'),
    'authenticated',
    format('SELECT 1 FROM public.kb_portal_article(%L, %L)', authz.id('a_tenant'), authz.id('a_draft')),
    0
);

SELECT authz.expect_rows(
    'attack',
    'one workspace''s portal cannot open another workspace''s article',
    NULL,
    'anon',
    format('SELECT 1 FROM public.kb_portal_article(%L, %L)', authz.id('b_tenant'), authz.id('a_article')),
    0
);

SELECT authz.expect_rows(
    'control',
    'the portal opens a published article',
    NULL,
    'anon',
    format('SELECT 1 FROM public.kb_portal_article(%L, %L)', authz.id('a_tenant'), authz.id('a_article')),
    1
);

-- Writing -----------------------------------------------------------------------

SELECT authz.expect_allowed(
    'an agent writes a draft as its author',
    authz.claims('a_agent', 'a_tenant', 'agent'),
    'authenticated',
    format(
        $sql$INSERT INTO public.kb_articles (tenant_id, title, body, category, status, author_id)
             VALUES (%L, 'New draft', 'Text', 'General', 'draft', %L)$sql$,
        authz.id('a_tenant'), authz.id('a_agent')
    )
);

SELECT authz.expect_refused(
    'an agent cannot create a published article',
    authz.claims('a_agent', 'a_tenant', 'agent'),
    'authenticated',
    format(
        $sql$INSERT INTO public.kb_articles (tenant_id, title, body, category, status, author_id)
             VALUES (%L, 'Sneaky', 'Text', 'General', 'published', %L)$sql$,
        authz.id('a_tenant'), authz.id('a_agent')
    ),
    ARRAY['42501']
);

SELECT authz.expect_refused(
    'an agent cannot write a draft in someone else''s name',
    authz.claims('a_agent', 'a_tenant', 'agent'),
    'authenticated',
    format(
        $sql$INSERT INTO public.kb_articles (tenant_id, title, body, category, status, author_id)
             VALUES (%L, 'Draft', 'Text', 'General', 'draft', %L)$sql$,
        authz.id('a_tenant'), authz.id('a_manager')
    ),
    ARRAY['42501']
);

SELECT authz.expect_refused(
    'an agent cannot publish a draft',
    authz.claims('a_agent', 'a_tenant', 'agent'),
    'authenticated',
    format($sql$UPDATE public.kb_articles SET status = 'published' WHERE id = %L$sql$, authz.id('a_draft')),
    ARRAY['42501']
);

SELECT authz.expect_refused(
    'an agent cannot edit or unpublish a published article',
    authz.claims('a_agent', 'a_tenant', 'agent'),
    'authenticated',
    format($sql$UPDATE public.kb_articles SET status = 'draft', title = 'Changed' WHERE id = %L$sql$, authz.id('a_article')),
    ARRAY['0rows', '42501']
);

SELECT authz.expect_refused(
    'an agent cannot delete a published article',
    authz.claims('a_agent', 'a_tenant', 'agent'),
    'authenticated',
    format('DELETE FROM public.kb_articles WHERE id = %L', authz.id('a_article')),
    ARRAY['0rows', '42501']
);

SELECT authz.expect_allowed(
    'an agent edits their own draft',
    authz.claims('a_agent', 'a_tenant', 'agent'),
    'authenticated',
    format($sql$UPDATE public.kb_articles SET title = 'Edited' WHERE id = %L$sql$, authz.id('a_draft'))
);

SELECT authz.expect_allowed(
    'an agent deletes their own draft',
    authz.claims('a_agent', 'a_tenant', 'agent'),
    'authenticated',
    format('DELETE FROM public.kb_articles WHERE id = %L', authz.id('a_draft'))
);

SELECT authz.expect_allowed(
    format('%s publishes a draft', v.role),
    authz.claims(v.usr, 'a_tenant', v.role),
    'authenticated',
    format($sql$UPDATE public.kb_articles SET status = 'published' WHERE id = %L$sql$, authz.id('a_draft'))
)
FROM (VALUES
    ('a_admin', 'tenant_admin'),
    ('a_manager', 'manager')
) AS v(usr, role);

SELECT authz.expect_refused(
    format('%s cannot write an article', v.role),
    authz.claims(v.usr, 'a_tenant', v.role),
    'authenticated',
    format(
        $sql$INSERT INTO public.kb_articles (tenant_id, title, body, category, status, author_id)
             VALUES (%L, 'Draft', 'Text', 'General', 'draft', %L)$sql$,
        authz.id('a_tenant'), authz.id(v.usr)
    ),
    ARRAY['42501']
)
FROM (VALUES
    ('a_billing', 'billing_admin'),
    ('a_customer_user', 'customer')
) AS v(usr, role);

SELECT authz.expect_refused(
    'a tenant admin cannot write an article into another workspace',
    authz.claims('a_admin', 'a_tenant', 'tenant_admin'),
    'authenticated',
    format(
        $sql$INSERT INTO public.kb_articles (tenant_id, title, body, category, status, author_id)
             VALUES (%L, 'Planted', 'Text', 'General', 'published', %L)$sql$,
        authz.id('b_tenant'), authz.id('a_admin')
    ),
    ARRAY['42501']
);

SELECT authz.expect_rows(
    'attack',
    'a manager cannot move an article to another workspace',
    authz.claims('a_manager', 'a_tenant', 'manager'),
    'authenticated',
    format(
        $sql$WITH u AS (UPDATE public.kb_articles SET tenant_id = %L WHERE id = %L RETURNING tenant_id)
             SELECT 1 FROM u WHERE tenant_id <> %L$sql$,
        authz.id('b_tenant'), authz.id('a_article'), authz.id('a_tenant')
    ),
    0
);

-- Bookkeeping the client can't forge --------------------------------------------

SELECT authz.expect_rows(
    'attack',
    'an article''s author cannot be rewritten',
    authz.claims('a_manager', 'a_tenant', 'manager'),
    'authenticated',
    format(
        $sql$WITH u AS (UPDATE public.kb_articles SET author_id = %L WHERE id = %L RETURNING author_id)
             SELECT 1 FROM u WHERE author_id IS DISTINCT FROM %L$sql$,
        authz.id('a_manager'), authz.id('a_draft'), authz.id('a_agent')
    ),
    0
);

SELECT authz.expect_rows(
    'control',
    'publishing records who published it, whatever the client sends',
    authz.claims('a_manager', 'a_tenant', 'manager'),
    'authenticated',
    format(
        $sql$WITH u AS (
                 UPDATE public.kb_articles
                 SET status = 'published', published_by = %L, published_at = '2000-01-01'
                 WHERE id = %L
                 RETURNING published_by, published_at)
             SELECT 1 FROM u WHERE published_by = %L AND published_at > now() - interval '1 minute'$sql$,
        authz.id('a_admin'), authz.id('a_draft'), authz.id('a_manager')
    ),
    1
);
