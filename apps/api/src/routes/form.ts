import type { Context } from 'hono';
import { cleanFormValues, customerForm, formSummary } from '@vertex/shared';
import type { AppEnv } from '../types';
import { formSubmitSchema } from '../dto';
import { escalateConversation, escalateFollowUp } from '../lib/escalation';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * POST /api/conversations/:token/form — ★2026-12-01 ③ a customer form
 * (e.g. personal information update) shown under an AI answer.
 *
 * Stores the submission as a customer message (readable English summary in
 * `body`, the raw values in `form`) and hands it to staff right away: status
 * escalated + Slack (the Slack text names the form only — no personal
 * details). The reply says whether the chat should still ask for a contact
 * (forms where staff reply with information, when none is on file).
 */
export async function postForm(c: Context<AppEnv>): Promise<Response> {
  const conversation = c.get('conversation');
  const deps = c.get('deps');
  const { db } = deps;

  const parsed = formSubmitSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid_body' }, 400);
  const form = customerForm(parsed.data.form);
  if (!form) return c.json({ error: 'unknown_form' }, 400);
  const cleaned = cleanFormValues(form, parsed.data.values);
  if ('error' in cleaned) return c.json({ error: cleaned.error, field: cleaned.field ?? null }, 400);

  const { data: message, error } = await db
    .from('messages')
    .insert({
      conversation_id: conversation.id,
      sender: 'customer',
      body: formSummary(form, cleaned.values),
      form: { id: form.id, values: cleaned.values },
    })
    .select()
    .single();
  if (error || !message) return c.json({ error: 'server_error' }, 500);

  // ★2026-12-10 new order: the form's email / WhatsApp become the reply contact
  // (staff reply emails, and no contact card later).
  let contactEmail = conversation.contact_email;
  let contactWhatsapp = conversation.contact_whatsapp;
  if (form.setsContact) {
    const v = cleaned.values;
    const update: Record<string, string> = {};
    const known = (conversation as { customer_name?: string | null }).customer_name;
    if (v.name && !known) update.customer_name = v.name;
    if (v.email && EMAIL_RE.test(v.email) && !contactEmail) contactEmail = update.contact_email = v.email;
    if (v.messaging && v.preferred === 'whatsapp' && !contactWhatsapp) contactWhatsapp = update.contact_whatsapp = v.messaging;
    if (Object.keys(update).length) await db.from('conversations').update(update).eq('id', conversation.id);
  }

  const notice = `📝 Form sent: ${form.title} — the details are in the admin.`;
  const hadContact = Boolean(conversation.contact_email || conversation.contact_whatsapp);
  const hasContact = Boolean(contactEmail || contactWhatsapp);
  let replyDueAt = conversation.reply_due_at;
  try {
    const r =
      conversation.status === 'ai_handling' && !hadContact
        ? await escalateConversation(deps, conversation, 'account_specific', undefined, notice)
        : await escalateFollowUp(deps, conversation, 'account_specific', notice);
    replyDueAt = r.reply_due_at;
  } catch {
    // The submission is saved and visible in the Inbox even if the status update failed.
  }
  await db.from('conversations').update({ updated_at: new Date().toISOString() }).eq('id', conversation.id);

  return c.json({
    message,
    status: 'escalated',
    reply_due_at: replyDueAt,
    needs_contact: form.askContact && !hasContact,
  });
}
