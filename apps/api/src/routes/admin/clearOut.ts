import type { Context } from 'hono';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AppEnv } from '../../types';
import { clearOutSchema, chatSettingsSchema } from '../../dto';
import { attachmentPathsFor, removeAttachments, removeConversationFolders } from '../../lib/attachments';

/**
 * ★2026-12-01 ② Inbox "Clear out" (admin only). Permanently deletes the selected
 * conversations — or all of them — with their messages and reply drafts, in one
 * database transaction (admin_purge_conversations). The admin must type DELETE
 * and the count they saw must still match. Recorded in admin_action_log
 * (Change history) and posted to Slack.
 */
export async function clearConversations(c: Context<AppEnv>): Promise<Response> {
  const deps = c.get('deps');
  const staff = c.get('staff');
  const parsed = clearOutSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success)
    return c.json({ error: 'confirm_required', message: 'Type DELETE to confirm.' }, 400);

  const all = parsed.data.scope === 'all';
  // ★2026-12-10: note the customer files first; they are removed once the
  // conversations are gone (the database delete is the step that must succeed).
  const paths = await attachmentPathsFor(deps.db, parsed.data.scope === 'all' ? null : parsed.data.ids);
  const { data, error } = await deps.db.rpc('admin_purge_conversations', {
    p_ids: parsed.data.scope === 'all' ? null : parsed.data.ids,
    p_confirm_count: parsed.data.confirm_count,
    p_by: staff.userId,
    p_by_name: staff.name,
  });
  if (error) {
    return error.message.includes('count_mismatch')
      ? c.json(
          {
            error: 'count_changed',
            message: 'The conversations changed meanwhile (a new chat may have started). Reload and try again.',
          },
          409,
        )
      : c.json({ error: 'server_error', message: 'Nothing was deleted. Please try again.' }, 500);
  }
  const deleted = Number(data ?? 0);
  if (deleted > 0) {
    await removeAttachments(deps.db, paths);
    await removeConversationFolders(deps.db, parsed.data.scope === 'all' ? null : parsed.data.ids);
  }
  if (deleted > 0) {
    await deps.sendSlack(
      `🧹 Inbox cleared by ${staff.name}: ${deleted} conversation(s) permanently deleted` +
        (all ? ' (all conversations).' : '.'),
    );
  }
  return c.json({ deleted });
}

/** GET /api/admin/admin-actions — Clear out / settings changes, newest first (Change history). */
export async function listAdminActions(c: Context<AppEnv>): Promise<Response> {
  const { data, error } = await c
    .get('deps')
    .db.from('admin_action_log')
    .select('*')
    .order('done_at', { ascending: false })
    .limit(100);
  // Before the 2026-12-01 migration the table does not exist: show nothing.
  if (error) return c.json({ entries: [] });
  return c.json({ entries: data ?? [] });
}

// --- ④ chat settings --------------------------------------------------------

export interface ChatSettings {
  /** Reloading the chat page starts a new chat (testing). Email links still reopen. */
  reset_on_reload: boolean;
}

/**
 * Read the chat switches. Missing table/row (migration not applied) → the
 * previous behaviour: a reload keeps the conversation.
 */
export async function loadChatSettings(db: SupabaseClient): Promise<ChatSettings> {
  try {
    const { data, error } = await db
      .from('app_settings')
      .select('key,value')
      .eq('key', 'chat_reset_on_reload')
      .maybeSingle();
    if (error || !data) return { reset_on_reload: false };
    return { reset_on_reload: (data as { value: unknown }).value === true };
  } catch {
    return { reset_on_reload: false };
  }
}

/** GET /api/admin/settings (admin). */
export async function getSettings(c: Context<AppEnv>): Promise<Response> {
  return c.json({ settings: await loadChatSettings(c.get('deps').db) });
}

/** PUT /api/admin/settings (admin) — recorded in admin_action_log. */
export async function putSettings(c: Context<AppEnv>): Promise<Response> {
  const deps = c.get('deps');
  const staff = c.get('staff');
  const parsed = chatSettingsSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid_body' }, 400);
  const before = await loadChatSettings(deps.db);
  const row = {
    value: parsed.data.reset_on_reload,
    updated_by: staff.userId,
    updated_at: new Date().toISOString(),
  };
  // Update the row the migration seeded; insert it if it is missing.
  const upd = await deps.db
    .from('app_settings')
    .update(row)
    .eq('key', 'chat_reset_on_reload')
    .select('key');
  let error = upd.error;
  if (!error && ((upd.data as unknown[] | null) ?? []).length === 0) {
    error = (await deps.db.from('app_settings').insert({ key: 'chat_reset_on_reload', ...row })).error;
  }
  if (error) return c.json({ error: 'server_error', message: 'Could not save. Please try again.' }, 500);
  if (before.reset_on_reload !== parsed.data.reset_on_reload) {
    await deps.db.from('admin_action_log').insert({
      action: 'chat_reset_on_reload',
      detail: { before: before.reset_on_reload, after: parsed.data.reset_on_reload },
      done_by: staff.userId,
      done_by_name: staff.name,
    });
  }
  return c.json({ settings: { reset_on_reload: parsed.data.reset_on_reload } });
}

/** GET /api/admin/conversations/count (admin) — how many "Delete all" would remove. */
export async function countConversations(c: Context<AppEnv>): Promise<Response> {
  const { count, error } = await c
    .get('deps')
    .db.from('conversations')
    .select('id', { count: 'exact', head: true });
  if (error) return c.json({ error: 'server_error' }, 500);
  return c.json({ count: count ?? 0 });
}
