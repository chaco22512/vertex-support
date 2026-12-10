import type { Context } from 'hono';
import type { AppEnv } from '../types';
import { escalateConversation, escalateFollowUp } from '../lib/escalation';
import {
  CUSTOMER_BUCKET,
  CUSTOMER_MAX_BYTES,
  MAX_ATTACHMENTS_PER_CONVERSATION,
  randomId,
  safeFileName,
  sniffFile,
  type StoredAttachment,
} from '../lib/attachments';

/**
 * POST /api/conversations/:token/attachments — ★2026-12-10 a photo or PDF from
 * the customer (multipart field "file"). Owner decision: staff only.
 *
 * - Checked by its bytes (JPEG / PNG / WebP / PDF), max 8 MB, max 10 per chat.
 * - Stored in the PRIVATE bucket under a random name; the original name is kept
 *   for staff only. Never sent to the AI (it sees a placeholder) or to Slack
 *   (the notice says a file arrived, with no name or content).
 * - The conversation is handed to staff like a form; the reply says whether the
 *   chat should still ask for a contact.
 */
export async function postAttachment(c: Context<AppEnv>): Promise<Response> {
  const conversation = c.get('conversation');
  const deps = c.get('deps');
  const { db } = deps;

  const len = Number(c.req.header('content-length') ?? 0);
  if (len > CUSTOMER_MAX_BYTES + 64 * 1024) return c.json({ error: 'too_large' }, 413);

  const body = await c.req.parseBody().catch(() => null);
  const file = body?.file;
  if (!file || typeof file === 'string') return c.json({ error: 'invalid_body' }, 400);
  if (file.size > CUSTOMER_MAX_BYTES) return c.json({ error: 'too_large' }, 413);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffFile(bytes);
  if (!kind || kind.type === 'image/gif') return c.json({ error: 'unsupported_type' }, 415);

  const { count } = await db
    .from('messages')
    .select('id', { count: 'exact', head: true })
    .eq('conversation_id', conversation.id)
    .not('attachments', 'is', null);
  if ((count ?? 0) >= MAX_ATTACHMENTS_PER_CONVERSATION) return c.json({ error: 'too_many' }, 429);

  const path = `${conversation.id}/${randomId()}.${kind.ext}`;
  const up = await db.storage.from(CUSTOMER_BUCKET).upload(path, bytes, { contentType: kind.type, upsert: false });
  if (up.error) return c.json({ error: 'server_error' }, 500);

  const isPdf = kind.type === 'application/pdf';
  const attachment: StoredAttachment = {
    path,
    name: safeFileName(file.name, isPdf ? 'document.pdf' : `photo.${kind.ext}`),
    type: kind.type,
    size: bytes.length,
  };
  const { data: message, error } = await db
    .from('messages')
    .insert({
      conversation_id: conversation.id,
      sender: 'customer',
      body: isPdf ? '📎 PDF' : '📎 Photo',
      attachments: [attachment],
    })
    .select()
    .single();
  if (error || !message) {
    await db.storage.from(CUSTOMER_BUCKET).remove([path]).catch(() => undefined);
    return c.json({ error: 'server_error' }, 500);
  }

  const notice = `📎 The customer sent ${isPdf ? 'a PDF' : 'a photo'} — open the conversation in the admin to see it.`;
  const hasContact = Boolean(conversation.contact_email || conversation.contact_whatsapp);
  try {
    if (conversation.status === 'ai_handling' && !hasContact) {
      await escalateConversation(deps, conversation, 'account_specific', undefined, notice);
    } else {
      await escalateFollowUp(deps, conversation, 'account_specific', notice);
    }
  } catch {
    // Saved and visible in the Inbox even if the status update failed.
  }
  await db.from('conversations').update({ updated_at: new Date().toISOString() }).eq('id', conversation.id);

  // The customer's own copy: no storage path (nothing to fetch it with anyway).
  const m = message as Record<string, unknown>;
  return c.json({
    message: { ...m, attachments: [{ name: attachment.name, type: attachment.type, size: attachment.size }] },
    status: 'escalated',
    needs_contact: !hasContact,
  });
}
