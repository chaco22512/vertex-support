-- 2026-12-10 information protection (leak review). No data is changed.
--
-- 1. Customer tables are reachable ONLY through the API (service role), which
--    applies the per-page staff access. The admin browser never reads them
--    directly (it calls the API), but the original policies let ANY signed-in
--    staff member read every conversation and message with the public key —
--    bypassing page access. Remove those policies (RLS stays on → no access).
-- 2. kb_import_snapshots had no RLS at all → turn it on (API-only).

drop policy if exists conversations_select on conversations;
drop policy if exists conversations_insert on conversations;
drop policy if exists conversations_update on conversations;
drop policy if exists messages_select on messages;
drop policy if exists messages_insert on messages;
drop policy if exists messages_update on messages;
drop policy if exists reply_drafts_select on reply_drafts;
drop policy if exists reply_drafts_insert on reply_drafts;
drop policy if exists reply_drafts_update on reply_drafts;
drop policy if exists reply_drafts_delete on reply_drafts;

alter table conversations enable row level security;
alter table messages enable row level security;
alter table reply_drafts enable row level security;

alter table if exists kb_import_snapshots enable row level security;
