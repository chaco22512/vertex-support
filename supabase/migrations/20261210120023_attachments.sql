-- 2026-12-10 attachments (owner decisions). Additive only.
--
-- 1. customer-attachments: photos / PDFs a customer sends from the chat.
--    PRIVATE bucket, no storage policies → only the API (service role) can
--    read or write. Staff see a file through a short-lived signed link in the
--    admin conversation (Inbox access). Never sent to the AI or to Slack.
--    8 MB, JPEG / PNG / WebP / PDF only (the API also checks the file's bytes).
-- 2. rule-files: guide images / PDFs CS attaches to rules for the bot to show
--    customers. PUBLIC bucket (approved, non-personal content only), 10 MB.
-- 3. messages.attachments: [{path, name, type, size}] on a customer message.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'customer-attachments', 'customer-attachments', false, 8388608,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'rule-files', 'rule-files', true, 10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf']
)
on conflict (id) do nothing;

alter table messages add column if not exists attachments jsonb;
