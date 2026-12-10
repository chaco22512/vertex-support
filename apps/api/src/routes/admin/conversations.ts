import type { Context } from 'hono';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  draftStaffReply,
  fetchScopedRules,
  resolveIdPrefixes,
  resolveKbCategories,
  translateManyToEnglish,
  translateToEnglish,
  type HistoryMessage,
} from '@vertex/ai';
import { canOpenPage, formPlaceholder } from '@vertex/shared';
import { ATTACHMENT_PLACEHOLDER } from '../messages';
import { signAttachments, type StoredAttachment } from '../../lib/attachments';
import type { AppEnv } from '../../types';
import { loadMenu } from '../../lib/menu';
import { notifyStaffReply } from '../../lib/notify';
import { draftBodySchema, patchConversationSchema, replySchema, translateSchema } from '../../dto';

interface ConversationRow {
  id: string;
  status: string;
  language: string;
  channel: string;
  source_tag: string;
  topic_category: string;
  customer_name: string;
  contact_email: string;
  contact_whatsapp: string;
  assigned_staff: string | null;
  reply_due_at: string | null;
  created_at: string;
}

/** Short human-friendly id from the conversation uuid, e.g. "#4F2A" (§Inbox). */
function shortId(id: string): string {
  return `#${id
    .replace(/[^0-9a-f]/gi, '')
    .slice(0, 4)
    .toUpperCase()}`;
}

async function history(db: SupabaseClient, conversationId: string): Promise<HistoryMessage[]> {
  const { data } = await db
    .from('messages')
    .select('sender,body,form,attachments')
    .eq('conversation_id', conversationId)
    .order('id', { ascending: true })
    .limit(20);
  // ★2026-12-01 ③: form submissions reach the AI draft only as a placeholder.
  return (
    (data ?? []) as {
      sender: HistoryMessage['sender'];
      body: string;
      form?: { id: string } | null;
      attachments?: unknown[] | null;
    }[]
  ).map((m) => ({
    sender: m.sender,
    body: m.form ? formPlaceholder(m.form.id) : m.attachments?.length ? ATTACHMENT_PLACEHOLDER : m.body,
  }));
}

/** GET /api/admin/conversations — Inbox list with filters/search (§7.2). */
export async function listConversations(c: Context<AppEnv>): Promise<Response> {
  const { db } = c.get('deps');
  // ★2026-12-10 (leak review): staff with Dashboard but not Inbox access get
  // statuses and dates only — no names, contacts, questions or text search.
  const full = canOpenPage(c.get('staff'), 'inbox');
  const q = full ? c.req.query('q')?.trim() : undefined;
  const status = c.req.query('status');
  const channel = c.req.query('channel');
  const language = c.req.query('language');
  const assigned = c.req.query('assigned');

  let matchIds: string[] | null = null;
  if (q) {
    const { data } = await db
      .from('messages')
      .select('conversation_id')
      .eq('sender', 'customer')
      .ilike('body', `%${q}%`);
    matchIds = [
      ...new Set(((data ?? []) as { conversation_id: string }[]).map((m) => m.conversation_id)),
    ];
    if (matchIds.length === 0) return c.json({ conversations: [] });
  }

  let query = db.from('conversations').select('*').order('reply_due_at', { ascending: true });
  if (status) query = query.eq('status', status);
  if (channel) query = query.eq('channel', channel);
  if (language) query = query.eq('language', language);
  if (assigned === 'me') query = query.eq('assigned_staff', c.get('staff').userId);
  if (matchIds) query = query.in('id', matchIds);

  const { data, error } = await query;
  if (error) return c.json({ error: 'server_error' }, 500);
  const rows = (data ?? []) as ConversationRow[];

  // Enrich with first customer question + who answered (staff name / AI).
  const ids = rows.map((r) => r.id);
  const questions = new Map<string, string>();
  if (ids.length > 0) {
    const { data: msgs } = await db
      .from('messages')
      .select('conversation_id,sender,body,id')
      .in('conversation_id', ids)
      .eq('sender', 'customer')
      .order('id', { ascending: true });
    for (const m of (msgs ?? []) as { conversation_id: string; body: string }[]) {
      if (!questions.has(m.conversation_id)) questions.set(m.conversation_id, m.body);
    }
  }
  const { data: staffRows } = await db.from('staff').select('id,name');
  const staffNames = new Map(
    ((staffRows ?? []) as { id: string; name: string }[]).map((s) => [s.id, s.name]),
  );

  const conversations = rows.map((r) => redactIf(!full, {
    id: r.id,
    status: r.status,
    language: r.language,
    channel: r.channel,
    source_tag: r.source_tag,
    topic_category: r.topic_category,
    customer_name: r.customer_name ?? '',
    contact_email: r.contact_email ?? '',
    contact_whatsapp: r.contact_whatsapp ?? '',
    short_id: shortId(r.id),
    reply_due_at: r.reply_due_at,
    created_at: r.created_at,
    question: (questions.get(r.id) ?? '').slice(0, 40),
    answered_by:
      r.status === 'staff_replied' && r.assigned_staff
        ? (staffNames.get(r.assigned_staff) ?? 'Staff')
        : 'AI',
  }));
  return c.json({ conversations });
}

function redactIf<T extends Record<string, unknown>>(redact: boolean, row: T): T {
  return redact ? { ...row, customer_name: '', contact_email: '', contact_whatsapp: '', question: '' } : row;
}

/** GET /api/admin/conversations/:id — full thread + draft (§7.3). */
export async function getConversation(c: Context<AppEnv>): Promise<Response> {
  const { db } = c.get('deps');
  const id = c.req.param('id') ?? '';
  const { data: conversation, error } = await db
    .from('conversations')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) return c.json({ error: 'server_error' }, 500);
  if (!conversation) return c.json({ error: 'not_found' }, 404);

  const { data: messages } = await db
    .from('messages')
    .select('*')
    .eq('conversation_id', id)
    .order('id', { ascending: true });
  const { data: draft } = await db
    .from('reply_drafts')
    .select('body')
    .eq('conversation_id', id)
    .maybeSingle();

  return c.json({
    // ★2026-12-10 (leak review): staff never get the customer's session token.
    conversation: { ...(conversation as Record<string, unknown>), session_token: undefined },
    // ★2026-12-10: customer files as short-lived signed links (private bucket).
    messages: await Promise.all(
      ((messages ?? []) as Record<string, unknown>[]).map(async (m) =>
        Array.isArray(m.attachments) && m.attachments.length
          ? { ...m, attachments: await signAttachments(db, m.attachments as StoredAttachment[]) }
          : m,
      ),
    ),
    draft: (draft as { body: string } | null)?.body ?? '',
  });
}

/** PATCH /api/admin/conversations/:id — status / assignment (Resolve/Reopen/Reassign, §7.3). */
export async function patchConversation(c: Context<AppEnv>): Promise<Response> {
  const { db } = c.get('deps');
  const id = c.req.param('id') ?? '';
  const parsed = patchConversationSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid_body' }, 400);

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (parsed.data.status !== undefined) patch.status = parsed.data.status;
  if (parsed.data.assigned_staff !== undefined) patch.assigned_staff = parsed.data.assigned_staff;

  const { error } = await db.from('conversations').update(patch).eq('id', id);
  if (error) return c.json({ error: 'server_error' }, 500);
  return c.json({ ok: true });
}

/** POST /api/admin/conversations/:id/reply — staff reply (§7.3). */
export async function replyConversation(c: Context<AppEnv>): Promise<Response> {
  const deps = c.get('deps');
  const { db } = deps;
  const staff = c.get('staff');
  const id = c.req.param('id') ?? '';
  const parsed = replySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid_body' }, 400);

  const { data: msg, error } = await db
    .from('messages')
    .insert({
      conversation_id: id,
      sender: 'staff',
      staff_id: staff.userId,
      body: parsed.data.body,
    })
    .select()
    .single();
  if (error || !msg) return c.json({ error: 'server_error' }, 500);

  const now = new Date().toISOString();
  await db.from('conversations').update({ status: 'staff_replied', updated_at: now }).eq('id', id);

  const { data: conv } = await db
    .from('conversations')
    .select('contact_email,language,session_token')
    .eq('id', id)
    .maybeSingle();
  const c2 = conv as { contact_email: string; language: string; session_token: string } | null;
  if (c2?.contact_email) {
    await notifyStaffReply(deps, {
      conversationId: id,
      contactEmail: c2.contact_email,
      language: c2.language,
      sessionToken: c2.session_token,
    });
  }
  return c.json({ message: msg });
}

/** POST /api/admin/conversations/:id/translate — customer text → English (§7.3). */
export async function translate(c: Context<AppEnv>): Promise<Response> {
  const { db, llm } = c.get('deps');
  const id = c.req.param('id') ?? '';
  const body: unknown = await c.req.json().catch(() => null);
  // Legacy single-text form (kept for an admin tab opened before the deploy).
  if (body && typeof body === 'object' && 'text' in body) {
    const parsed = translateSchema.safeParse(body);
    if (!parsed.success) return c.json({ error: 'invalid_body' }, 400);
    return c.json({ translation: await translateToEnglish(llm, parsed.data.text) });
  }

  // ★2026-11-07: every customer message of the conversation, in ONE model call;
  // translations are saved, so re-opening the conversation never calls the AI.
  const { data, error } = await db
    .from('messages')
    .select('id,body,translation_en,form,attachments')
    .eq('conversation_id', id)
    .eq('sender', 'customer')
    .order('id', { ascending: true });
  if (error) return c.json({ error: 'server_error' }, 500);
  const all = (data ?? []) as {
    id: number;
    body: string;
    translation_en: string | null;
    form?: unknown;
    attachments?: unknown[] | null;
  }[];
  const translations: Record<number, string> = {};
  // ★2026-12-10 (leak review): forms and files are already English summaries
  // and hold personal details — shown as they are, never sent to the AI.
  for (const r of all) if (r.form || r.attachments?.length) translations[r.id] = r.body;
  const rows = all.filter((r) => !r.form && !r.attachments?.length);
  for (const r of rows) if (r.translation_en) translations[r.id] = r.translation_en;
  const pending = rows.filter((r) => !r.translation_en).slice(-TRANSLATE_BATCH_MAX);
  if (pending.length === 0) return c.json({ translations, calls: 0 });

  let out: string[];
  try {
    out = await translateManyToEnglish(
      llm,
      pending.map((r) => r.body),
    );
  } catch {
    return c.json({ translations, error: 'translation_failed' }, 502);
  }
  await Promise.all(
    pending.map(async (r, i) => {
      translations[r.id] = out[i]!;
      await db.from('messages').update({ translation_en: out[i] }).eq('id', r.id);
    }),
  );
  return c.json({ translations, calls: 1 });
}

/** At most this many untranslated messages go into one translate call. */
const TRANSLATE_BATCH_MAX = 30;

/**
 * POST /api/admin/conversations/:id/ai-draft — generate a reply draft (§7.3).
 * Returns text for the reply box only; it is never auto-sent (Hard rule 4).
 */
export async function aiDraft(c: Context<AppEnv>): Promise<Response> {
  const { db, llm } = c.get('deps');
  const id = c.req.param('id') ?? '';
  const { data: conv } = await db
    .from('conversations')
    .select('language,topic_category')
    .eq('id', id)
    .maybeSingle();
  if (!conv) return c.json({ error: 'not_found' }, 404);
  const conversation = conv as { language: string; topic_category: string };

  const menu = await loadMenu(db);
  const categories = resolveKbCategories(conversation.topic_category, menu);
  const rules = await fetchScopedRules(
    db,
    categories,
    resolveIdPrefixes(conversation.topic_category, menu),
  );
  const draft = await draftStaffReply(llm, {
    rules,
    history: await history(db, id),
    language: conversation.language,
  });
  return c.json({ draft });
}

/** GET/PUT /api/admin/conversations/:id/draft — autosave (§7.3, 3s). */
export async function putDraft(c: Context<AppEnv>): Promise<Response> {
  const { db } = c.get('deps');
  const staff = c.get('staff');
  const id = c.req.param('id') ?? '';
  const parsed = draftBodySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid_body' }, 400);
  const { error } = await db.from('reply_drafts').upsert({
    conversation_id: id,
    staff_id: staff.userId,
    body: parsed.data.body,
    updated_at: new Date().toISOString(),
  });
  if (error) return c.json({ error: 'server_error' }, 500);
  return c.json({ ok: true });
}
