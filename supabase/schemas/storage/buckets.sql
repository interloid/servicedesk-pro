-- =====================================================
-- File: buckets.sql
-- Description: Supabase Storage Buckets
-- =====================================================


-- =====================================================
-- 1. Invoices
-- Private
-- 10 MB
-- PDF only
-- =====================================================
--
-- Only the PayPal webhook writes here (uploadInvoicePdf, service role), and
-- only PDFs. The type limit makes the bucket refuse anything else whoever
-- uploads it (SEC-11).

INSERT INTO storage.buckets (
    id,
    name,
    public,
    file_size_limit,
    allowed_mime_types
)
VALUES (
    'invoices',
    'invoices',
    false,
    10485760,
    '{application/pdf}'
)
ON CONFLICT (id) DO UPDATE
SET allowed_mime_types = EXCLUDED.allowed_mime_types;


-- =====================================================
-- 2. Branding
-- Public
-- 2 MB
-- png / jpeg / webp only
-- =====================================================
--
-- Workspace logos, one folder per tenant: `<tenant id>/logo-<ts>.<ext>`.
-- Uploads only happen with a signed URL the server issues to a Tenant Admin
-- (prepareLogoUpload), so there are no client write policies. The bucket is
-- public, so the type and size limits here are the backstop, as for avatars.

INSERT INTO storage.buckets (
    id,
    name,
    public,
    file_size_limit,
    allowed_mime_types
)
VALUES (
    'branding',
    'branding',
    true,
    2097152,
    '{image/png,image/jpeg,image/webp}'
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    allowed_mime_types = EXCLUDED.allowed_mime_types,
    file_size_limit = EXCLUDED.file_size_limit;


-- =====================================================
-- 3. Avatars
-- Public
-- 5 MB
-- png / jpeg / gif / webp only
-- =====================================================
--
-- This bucket is public and served from the project's own origin, so anything in
-- it is reachable by anyone who can guess the URL -- and an avatar path is
-- `<user id>.png`, which is not a secret. Restricting the content types is
-- therefore load bearing rather than cosmetic: without it a customer can POST an
-- SVG or an HTML file with the .png extension, and it is served from the same
-- origin as the app with whatever content type it was stored under.
--
-- The four types here are the four the application accepts (AVATAR_MIME_TYPES in
-- src/features/portal/portal.ts). Storage does not check the extension against
-- the content type, so the bucket has to be the backstop for the prepare call.

INSERT INTO storage.buckets (
    id,
    name,
    public,
    file_size_limit,
    allowed_mime_types
)
VALUES (
    'avatars',
    'avatars',
    true,
    5242880,
    '{image/png,image/jpeg,image/gif,image/webp}'
)
ON CONFLICT (id) DO UPDATE
SET allowed_mime_types = EXCLUDED.allowed_mime_types,
    file_size_limit = EXCLUDED.file_size_limit;


-- =====================================================
-- 4. Ticket Attachments
-- Private
-- 20 MB
-- =====================================================
--
-- Was 50 MB here while the application enforced and advertised 20 MB
-- (MAX_ATTACHMENT_BYTES in src/features/portal/portal.ts, and the copy in the
-- attachment picker). The effective limit was whichever was checked first, so the
-- advertised number was simply wrong. 20 MB is the number the product settled
-- on; the bucket now agrees with it instead of the other way round.
--
-- The types are the distinct content types in TICKET_ATTACHMENT_TYPES
-- (src/features/tickets/lib/attachments.ts), which the composer, the portal and
-- email ingest all store under; attachments.test.ts fails if this list and that
-- table drift apart. The app picks the type from the extension, never from the
-- browser, so without this limit only the app's own code stood between a
-- hand-made signed upload and an object stored as text/html or image/svg+xml
-- (SEC-11).

INSERT INTO storage.buckets (
    id,
    name,
    public,
    file_size_limit,
    allowed_mime_types
)
VALUES (
    'ticket-attachments',
    'ticket-attachments',
    false,
    20971520,
    ARRAY[
        'image/png',
        'image/jpeg',
        'image/gif',
        'image/webp',
        'image/bmp',
        'image/tiff',
        'image/heic',
        'image/heif',
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.ms-powerpoint',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'application/vnd.oasis.opendocument.text',
        'application/vnd.oasis.opendocument.spreadsheet',
        'application/vnd.oasis.opendocument.presentation',
        'application/rtf',
        'text/plain',
        'text/csv',
        'text/tab-separated-values',
        'application/json',
        'message/rfc822',
        'application/vnd.ms-outlook',
        'application/zip',
        'application/x-7z-compressed',
        'application/vnd.rar',
        'application/gzip',
        'application/x-tar',
        'video/mp4',
        'video/quicktime',
        'video/webm',
        'audio/mpeg',
        'audio/wav',
        'audio/mp4'
    ]
)
ON CONFLICT (id) DO UPDATE
SET file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;
