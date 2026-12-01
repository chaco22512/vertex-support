-- 2026-12-01 CS requests ①–④. Additive only: no existing table, column or row
-- is dropped or rewritten by this migration.
--
-- ① staff.pages: admin pages a staff member may open (per-person checkboxes).
--    Default = what staff could open before (Dashboard + Inbox). Admins ignore it.
-- ② admin_purge_conversations(): Inbox "Clear out" (admin only, from the API with
--    the service role). Deletes the given conversations — or every conversation
--    when p_ids is null — with their messages and reply drafts, in ONE
--    transaction, after checking the count the admin confirmed on screen.
--    admin_action_log records who cleared how many (the conversations themselves
--    are gone; ai_call_log usage counts are untouched — they have no link).
-- ③ messages.form: a customer form submission ({id, values}); the message body
--    keeps a readable summary for staff. The AI sees only a placeholder.
-- ④ app_settings: small admin switches. chat_reset_on_reload = true → reloading
--    the chat page starts a new chat (testing); set false at go-live.

alter table staff add column if not exists pages text[] not null default '{dashboard,inbox}';

alter table messages add column if not exists form jsonb;

create table if not exists app_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table app_settings enable row level security;
insert into app_settings (key, value) values ('chat_reset_on_reload', 'true'::jsonb)
  on conflict (key) do nothing;

create table if not exists admin_action_log (
  id bigserial primary key,
  action text not null,
  detail jsonb not null default '{}'::jsonb,
  done_by uuid references auth.users(id) on delete set null,
  done_by_name text not null default '',
  done_at timestamptz not null default now()
);
alter table admin_action_log enable row level security;

create or replace function admin_purge_conversations(
  p_ids uuid[],
  p_confirm_count integer,
  p_by uuid,
  p_by_name text
) returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ids uuid[];
  v_count integer;
begin
  if p_ids is null then
    select coalesce(array_agg(id), '{}') into v_ids from conversations;
  else
    select coalesce(array_agg(id), '{}') into v_ids from conversations where id = any(p_ids);
  end if;
  v_count := coalesce(array_length(v_ids, 1), 0);
  if v_count <> p_confirm_count then
    raise exception 'count_mismatch: % to delete, % confirmed', v_count, p_confirm_count;
  end if;
  if v_count = 0 then
    return 0;
  end if;

  delete from reply_drafts where conversation_id = any(v_ids);
  delete from messages where conversation_id = any(v_ids);
  delete from conversations where id = any(v_ids);

  insert into admin_action_log (action, detail, done_by, done_by_name)
  values (
    'clear_conversations',
    jsonb_build_object('count', v_count, 'scope', case when p_ids is null then 'all' else 'selected' end),
    p_by,
    coalesce(p_by_name, '')
  );
  return v_count;
end;
$$;

revoke all on function admin_purge_conversations(uuid[], integer, uuid, text) from public, anon, authenticated;
grant execute on function admin_purge_conversations(uuid[], integer, uuid, text) to service_role;
