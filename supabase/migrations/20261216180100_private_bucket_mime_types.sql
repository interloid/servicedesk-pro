-- Content-type limits on the private buckets (SEC-11). Mirrors
-- schemas/storage/buckets.sql, which explains each list.

update storage.buckets
set allowed_mime_types = '{application/pdf}'
where id = 'invoices';

update storage.buckets
set allowed_mime_types = ARRAY[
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
where id = 'ticket-attachments';
