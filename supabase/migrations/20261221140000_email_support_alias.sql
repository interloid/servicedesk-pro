-- Every support address is the connected mailbox with +servicedesk
-- (you@gmail.com -> you+servicedesk@gmail.com). Gmail delivers the alias to
-- the same inbox, and ingest only files mail sent to the exact tagged address,
-- so mail sent to the bare address (often a person's own) stays out of tickets.
--
-- New connections get the alias from the app (supportAlias in
-- supabase/functions/_shared/email/address.ts). This moves existing live
-- channels whose support address is still the bare mailbox. Ticket threads
-- already open keep working: replies are matched by their thread headers,
-- whatever address they were sent to.

UPDATE public.tenant_email_integrations
SET receiving_email = split_part(split_part(connected_email::text, '@', 1), '+', 1)
                      || '+servicedesk@'
                      || split_part(connected_email::text, '@', 2)
WHERE status <> 'disconnected'
  AND receiving_email = connected_email;
