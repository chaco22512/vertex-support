import { describe, expect, it } from 'vitest';
import type { LlmClient, LlmGenerateRequest } from '@vertex/ai';
import type { Role } from '@vertex/shared';
import { createApp } from '../index';
import { FakeSupabase } from '../testing/fakeSupabase';
import { fakeKv, fakeSendEmail, fakeSendSlack, fakeVerifyStaff, goodResponse, mockLlm } from '../testing/mocks';
import type { ApiBindings } from '../types';
import { CUSTOMER_BUCKET, RULE_FILES_BUCKET } from '../lib/attachments';

/** 2026-12-10 attachments: staff only, never to the AI or Slack (information protection). */

const CHAT = { Origin: 'http://localhost:5173' };
const ADMIN = { Origin: 'http://localhost:5174', Authorization: 'Bearer tok' };
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const PDF = new TextEncoder().encode('%PDF-1.7 test');

function setup(opts: { role?: Role; pages?: string[]; llm?: LlmClient } = {}) {
  const db = new FakeSupabase();
  db.tables.kb_rules.push({
    id: 'R1', category: 'GENERAL RULES', rule_text: 'Be helpful.', fee_amounts_jpy: [], links: [],
    audience: 'customer', ai_can_answer: true, status: 'active',
  });
  const slack = fakeSendSlack();
  const env: ApiBindings = {
    SUPABASE_URL: 'x', SUPABASE_ANON_KEY: 'x', SUPABASE_SERVICE_ROLE_KEY: 'x', GEMINI_API_KEY: 'x',
    SLACK_WEBHOOK_URL: 'x', RESEND_API_KEY: 'x', ADMIN_BASE_URL: 'http://localhost:5174',
    CHAT_BASE_URL: 'http://localhost:5173', RATE_LIMIT: fakeKv(),
  };
  const app = createApp((e) => ({
    db: db.asClient(), llm: opts.llm ?? mockLlm([goodResponse()]), kv: fakeKv(), adminOrigin: e.ADMIN_BASE_URL,
    chatOrigin: e.CHAT_BASE_URL ?? '', verifyStaff: fakeVerifyStaff(opts.role ?? 'admin', opts.pages),
    sendSlack: slack, sendEmail: fakeSendEmail(), emailFrom: 'test@resend.dev',
  }));
  return { app, db, env, slack };
}

async function start(s: ReturnType<typeof setup>): Promise<string> {
  const r = await s.app.request('/api/conversations', {
    method: 'POST', headers: { ...CHAT, 'Content-Type': 'application/json' }, body: JSON.stringify({ topic_category: 'others' }),
  }, s.env);
  return ((await r.json()) as { token: string }).token;
}

function upload(s: ReturnType<typeof setup>, path: string, bytes: Uint8Array, name: string, headers: Record<string, string>) {
  const fd = new FormData();
  fd.append('file', new File([bytes], name));
  return s.app.request(path, { method: 'POST', headers, body: fd }, s.env);
}

describe('customer attachments (staff only)', () => {
  it('stores a real photo privately under a random name and hands the chat to staff', async () => {
    const s = setup();
    const token = await start(s);
    const res = await upload(s, `/api/conversations/${token}/attachments`, JPEG, 'my residence card.jpg', CHAT);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { needs_contact: boolean; message: { attachments: Record<string, unknown>[] } };
    expect(body.needs_contact).toBe(true);
    // The customer's copy has no storage path.
    expect(body.message.attachments[0]).toEqual({ name: 'my residence card.jpg', type: 'image/jpeg', size: JPEG.length });
    const stored = [...s.db.objects.get(CUSTOMER_BUCKET)!.keys()];
    expect(stored).toHaveLength(1);
    expect(stored[0]).not.toContain('residence');
    expect(s.db.tables.conversations[0]!.status).toBe('escalated');
    const slack = s.slack.calls.join('\n');
    expect(slack).toContain('The customer sent a photo');
    expect(slack).not.toContain('residence');
  });

  it('refuses files that are not really an image or PDF (the name does not matter)', async () => {
    const s = setup();
    const token = await start(s);
    const fake = new TextEncoder().encode('<script>alert(1)</script>');
    const res = await upload(s, `/api/conversations/${token}/attachments`, fake, 'photo.jpg', CHAT);
    expect(res.status).toBe(415);
    expect(s.db.objects.get(CUSTOMER_BUCKET)?.size ?? 0).toBe(0);
  });

  it('the AI only sees a placeholder, never the file or its name', async () => {
    const seen: string[] = [];
    const llm: LlmClient = {
      model: 'm',
      generate: async (r: LlmGenerateRequest) => {
        seen.push(r.messages.map((m) => m.text).join('\n'));
        return mockLlm([goodResponse()]).generate(r);
      },
    };
    const s = setup({ llm });
    const token = await start(s);
    await upload(s, `/api/conversations/${token}/attachments`, PDF, 'bill-taro-yamada.pdf', CHAT);
    await s.app.request(`/api/conversations/${token}/messages`, {
      method: 'POST', headers: { ...CHAT, 'Content-Type': 'application/json' }, body: JSON.stringify({ body: 'Did you get it?' }),
    }, s.env);
    expect(seen.at(-1)).toContain('attached a photo or PDF');
    expect(seen.at(-1)).not.toContain('yamada');
  });

  it('staff get a short-lived link; the customer GET never exposes the storage path', async () => {
    const s = setup();
    const token = await start(s);
    await upload(s, `/api/conversations/${token}/attachments`, JPEG, 'a.jpg', CHAT);
    const id = s.db.tables.conversations[0]!.id as string;
    const detail = (await (await s.app.request(`/api/admin/conversations/${id}`, { headers: ADMIN }, s.env)).json()) as {
      messages: { attachments?: { url: string | null }[] }[];
    };
    const url = detail.messages.find((m) => m.attachments)!.attachments![0]!.url!;
    expect(url).toContain('expires=300');
    const mine = (await (await s.app.request(`/api/conversations/${token}/messages`, { headers: CHAT }, s.env)).json()) as {
      messages: { attachments?: Record<string, unknown>[] | null }[];
    };
    expect(mine.messages.find((m) => m.attachments)!.attachments![0]).not.toHaveProperty('path');
  });

  it('staff without Inbox access cannot open the conversation (and so the files)', async () => {
    const s = setup({ role: 'staff', pages: ['knowledge'] });
    const token = await start(s);
    await upload(s, `/api/conversations/${token}/attachments`, JPEG, 'a.jpg', CHAT);
    const id = s.db.tables.conversations[0]!.id as string;
    expect((await s.app.request(`/api/admin/conversations/${id}`, { headers: ADMIN }, s.env)).status).toBe(403);
  });

  it('Clear out deletes the stored files too', async () => {
    const s = setup();
    const token = await start(s);
    await upload(s, `/api/conversations/${token}/attachments`, JPEG, 'a.jpg', CHAT);
    expect(s.db.objects.get(CUSTOMER_BUCKET)!.size).toBe(1);
    const res = await s.app.request('/api/admin/conversations/clear-out', {
      method: 'POST', headers: { ...ADMIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope: 'all', confirm: 'DELETE', confirm_count: 1 }),
    }, s.env);
    expect(res.status).toBe(200);
    expect(s.db.objects.get(CUSTOMER_BUCKET)!.size).toBe(0);
  });
});

describe('rule guide files', () => {
  it('Knowledge access uploads a checked image and gets its public link; others are refused', async () => {
    const s = setup({ role: 'staff', pages: ['knowledge'] });
    const res = await upload(s, '/api/admin/rule-files', JPEG, 'guide.jpg', ADMIN);
    expect(res.status).toBe(200);
    const { url } = (await res.json()) as { url: string };
    expect(url).toContain(`/public/${RULE_FILES_BUCKET}/`);
    expect((await upload(s, '/api/admin/rule-files', new TextEncoder().encode('MZ..'), 'x.pdf', ADMIN)).status).toBe(415);
    const other = setup({ role: 'staff', pages: ['inbox'] });
    expect((await upload(other, '/api/admin/rule-files', JPEG, 'g.jpg', ADMIN)).status).toBe(403);
  });
});

describe('leak review fixes (2026-12-10)', () => {
  it('Dashboard-only staff get statuses but no names, contacts, questions or search', async () => {
    const s = setup({ role: 'staff', pages: ['dashboard'] });
    const token = await start(s);
    await s.app.request(`/api/conversations/${token}/messages`, {
      method: 'POST', headers: { ...CHAT, 'Content-Type': 'application/json' }, body: JSON.stringify({ body: 'my email is taro@example.com' }),
    }, s.env);
    s.db.tables.conversations[0]!.customer_name = 'Taro';
    const r = (await (await s.app.request('/api/admin/conversations?q=taro', { headers: ADMIN }, s.env)).json()) as {
      conversations: Record<string, string>[];
    };
    expect(r.conversations).toHaveLength(1); // the search was ignored, not used as a lookup
    expect(r.conversations[0]).toMatchObject({ customer_name: '', question: '', contact_email: '' });
  });

  it('staff never receive the customer session token', async () => {
    const s = setup();
    await start(s);
    const id = s.db.tables.conversations[0]!.id as string;
    const d = (await (await s.app.request(`/api/admin/conversations/${id}`, { headers: ADMIN }, s.env)).json()) as {
      conversation: Record<string, unknown>;
    };
    expect(d.conversation.session_token).toBeUndefined();
  });

  it('the customer API returns no rule ids or diagnostics', async () => {
    const s = setup();
    const token = await start(s);
    const r = (await (await s.app.request(`/api/conversations/${token}/messages`, {
      method: 'POST', headers: { ...CHAT, 'Content-Type': 'application/json' }, body: JSON.stringify({ body: 'hi' }),
    }, s.env)).json()) as { reply: { ai_meta: Record<string, unknown> } };
    expect(r.reply.ai_meta).not.toHaveProperty('rule_ids');
    expect(r.reply.ai_meta).not.toHaveProperty('diag');
    expect(r.reply.ai_meta.action).toBe('answer');
  });

  it('Translate never sends a form to the AI', async () => {
    const sent: string[] = [];
    const llm: LlmClient = {
      model: 'm',
      generate: async (r: LlmGenerateRequest) => {
        sent.push(r.messages.map((m) => m.text).join('\n'));
        return JSON.stringify(['hello']);
      },
    };
    const s = setup({ llm });
    const token = await start(s);
    await s.app.request(`/api/conversations/${token}/form`, {
      method: 'POST', headers: { ...CHAT, 'Content-Type': 'application/json' },
      body: JSON.stringify({ form: 'new_order', values: { name: 'Hanako Suzuki', email: 'h@example.com' } }),
    }, s.env);
    const id = s.db.tables.conversations[0]!.id as string;
    const res = await s.app.request(`/api/admin/conversations/${id}/translate`, {
      method: 'POST', headers: { ...ADMIN, 'Content-Type': 'application/json' }, body: '{}',
    }, s.env);
    expect(res.status).toBe(200);
    expect(sent.join('\n')).not.toContain('Suzuki');
  });
});
