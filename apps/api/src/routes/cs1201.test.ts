import { describe, expect, it } from 'vitest';
import type { LlmClient, LlmGenerateRequest } from '@vertex/ai';
import type { Role } from '@vertex/shared';
import { createApp } from '../index';
import { FakeSupabase } from '../testing/fakeSupabase';
import {
  fakeKv,
  fakeSendEmail,
  fakeSendSlack,
  fakeVerifyStaff,
  goodResponse,
  mockLlm,
} from '../testing/mocks';
import type { ApiBindings } from '../types';

/** 2026-12-01 CS requests: ① page access, ② Clear out, ③ customer forms, ④ chat reload switch. */

const CHAT_ORIGIN = 'http://localhost:5173';
const ADMIN_ORIGIN = 'http://localhost:5174';
const chatHeaders = { 'Content-Type': 'application/json', Origin: CHAT_ORIGIN };
const adminHeaders = { 'Content-Type': 'application/json', Origin: ADMIN_ORIGIN, Authorization: 'Bearer tok' };

function setup(opts: { role?: Role; pages?: string[]; llm?: LlmClient } = {}) {
  const db = new FakeSupabase();
  db.tables.kb_rules.push({
    id: 'CNE009',
    category: 'Customer Notices & Notification Explanations',
    rule_text: 'Customers who want to update their contact information may submit it through the chatbot.',
    fee_amounts_jpy: [],
    links: [],
    audience: 'customer',
    ai_can_answer: true,
    status: 'active',
  });
  const kv = fakeKv();
  const slack = fakeSendSlack();
  const env: ApiBindings = {
    SUPABASE_URL: 'x',
    SUPABASE_ANON_KEY: 'x',
    SUPABASE_SERVICE_ROLE_KEY: 'x',
    GEMINI_API_KEY: 'x',
    SLACK_WEBHOOK_URL: 'x',
    RESEND_API_KEY: 'x',
    ADMIN_BASE_URL: ADMIN_ORIGIN,
    CHAT_BASE_URL: CHAT_ORIGIN,
    RATE_LIMIT: kv,
  };
  const app = createApp((e) => ({
    db: db.asClient(),
    llm: opts.llm ?? mockLlm([goodResponse()]),
    kv,
    adminOrigin: e.ADMIN_BASE_URL,
    chatOrigin: e.CHAT_BASE_URL ?? '',
    verifyStaff: fakeVerifyStaff(opts.role ?? 'admin', opts.pages),
    sendSlack: slack,
    sendEmail: fakeSendEmail(),
    emailFrom: 'test@resend.dev',
  }));
  const req = (method: string, path: string, body?: unknown, headers: Record<string, string> = adminHeaders) =>
    app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }, env);
  return { app, db, env, slack, req };
}

async function startChat(s: ReturnType<typeof setup>): Promise<string> {
  const res = await s.req('POST', '/api/conversations', { topic_category: 'notices' }, chatHeaders);
  return ((await res.json()) as { token: string }).token;
}

describe('① per-page access', () => {
  it('a staff member without pages set keeps the old access: Dashboard + Inbox only', async () => {
    const s = setup({ role: 'staff' });
    expect((await s.req('GET', '/api/admin/conversations')).status).toBe(200);
    expect((await s.req('GET', '/api/admin/rules/export')).status).toBe(403);
    expect((await s.req('GET', '/api/admin/tiles')).status).toBe(403);
  });

  it('ticked pages open their API; unticked stay closed; Staff and Clear out stay admin-only', async () => {
    const s = setup({ role: 'staff', pages: ['knowledge', 'history'] });
    expect((await s.req('GET', '/api/admin/conversations')).status).toBe(403);
    expect((await s.req('GET', '/api/admin/rules')).status).toBe(200);
    expect((await s.req('GET', '/api/admin/changelog')).status).toBe(200);
    expect((await s.req('GET', '/api/admin/ai-behaviour')).status).toBe(403);
    expect((await s.req('GET', '/api/admin/staff')).status).toBe(403);
    expect(
      (await s.req('POST', '/api/admin/conversations/clear-out', { scope: 'all', confirm: 'DELETE', confirm_count: 1 }))
        .status,
    ).toBe(403);
  });

  it('Review queue access can approve rules; Dashboard access can read the conversation list', async () => {
    const s = setup({ role: 'staff', pages: ['review', 'dashboard'] });
    expect((await s.req('POST', '/api/admin/rules/approve', { ids: ['CNE009'] })).status).not.toBe(403);
    expect((await s.req('GET', '/api/admin/conversations')).status).toBe(200);
    expect((await s.req('GET', '/api/admin/conversations/x-1')).status).toBe(403);
  });

  it('admins create staff with chosen pages; unknown page names are refused', async () => {
    const s = setup();
    const bad = await s.req('PATCH', '/api/admin/staff/abc', { pages: ['inbox', 'everything'] });
    expect(bad.status).toBe(400);
    s.db.tables.staff = [{ id: 'abc', name: 'A', role: 'staff', is_active: true, pages: ['inbox'] }];
    const ok = await s.req('PATCH', '/api/admin/staff/abc', { pages: ['inbox', 'knowledge', 'inbox'] });
    expect(ok.status).toBe(200);
    expect(s.db.tables.staff[0]!.pages).toEqual(['inbox', 'knowledge']);
  });
});

describe('② Inbox Clear out (admin)', () => {
  async function seed(s: ReturnType<typeof setup>) {
    const a = await startChat(s);
    const b = await startChat(s);
    await s.req('POST', `/api/conversations/${a}/messages`, { body: 'hello' }, chatHeaders);
    const ids = s.db.tables.conversations.map((c) => c.id as string);
    return { a, b, ids };
  }

  it('needs DELETE typed; deletes the selected conversations with their messages; logs who', async () => {
    const s = setup();
    const { ids } = await seed(s);
    expect((await s.req('POST', '/api/admin/conversations/clear-out', { scope: 'selected', ids: [ids[0]], confirm_count: 1 })).status).toBe(400);

    const res = await s.req('POST', '/api/admin/conversations/clear-out', {
      scope: 'selected',
      ids: [ids[0]],
      confirm: 'DELETE',
      confirm_count: 1,
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ deleted: 1 });
    expect(s.db.tables.conversations.map((c) => c.id)).toEqual([ids[1]]);
    expect(s.db.tables.messages.some((m) => m.conversation_id === ids[0])).toBe(false);
    expect(s.db.tables.admin_action_log).toEqual([
      expect.objectContaining({ action: 'clear_conversations', done_by_name: 'Test Staff', detail: { count: 1, scope: 'selected' } }),
    ]);
    expect(s.slack.calls.at(-1)).toContain('1 conversation(s) permanently deleted');
  });

  it('Delete all checks the count the admin saw (a new chat meanwhile → 409, nothing deleted)', async () => {
    const s = setup();
    await seed(s);
    const count = ((await (await s.req('GET', '/api/admin/conversations/count')).json()) as { count: number }).count;
    expect(count).toBe(2);
    await startChat(s); // a customer started a chat meanwhile
    const stale = await s.req('POST', '/api/admin/conversations/clear-out', { scope: 'all', confirm: 'DELETE', confirm_count: count });
    expect(stale.status).toBe(409);
    expect(s.db.tables.conversations).toHaveLength(3);
    const ok = await s.req('POST', '/api/admin/conversations/clear-out', { scope: 'all', confirm: 'DELETE', confirm_count: 3 });
    expect(await ok.json()).toEqual({ deleted: 3 });
    expect(s.db.tables.conversations).toHaveLength(0);
  });
});

describe('④ chat reload switch', () => {
  it('is off until set (no row), rides on GET /api/menu, and changes are logged', async () => {
    const s = setup();
    const menu = async () => ((await (await s.req('GET', '/api/menu', undefined, chatHeaders)).json()) as { settings: unknown }).settings;
    expect(await menu()).toEqual({ reset_on_reload: false });
    const put = await s.req('PUT', '/api/admin/settings', { reset_on_reload: true });
    expect(put.status).toBe(200);
    expect(await menu()).toEqual({ reset_on_reload: true });
    expect(s.db.tables.admin_action_log).toEqual([
      expect.objectContaining({ action: 'chat_reset_on_reload', detail: { before: false, after: true } }),
    ]);
  });

  it('only admins may change it', async () => {
    const s = setup({ role: 'staff', pages: ['inbox'] });
    expect((await s.req('PUT', '/api/admin/settings', { reset_on_reload: false })).status).toBe(403);
  });
});

describe('③ customer forms', () => {
  it('the AI may ask for an offered form on an answer; the form id reaches the chat', async () => {
    const prompts: string[] = [];
    const llm: LlmClient = {
      model: 'mock',
      generate: async (r: LlmGenerateRequest) => {
        prompts.push(r.system);
        return JSON.stringify({ ...JSON.parse(await mockLlm([goodResponse()]).generate(r)), form: 'contact_update' });
      },
    };
    const s = setup({ llm });
    const token = await startChat(s);
    const res = await s.req('POST', `/api/conversations/${token}/messages`, { body: 'Update my address' }, chatHeaders);
    const body = (await res.json()) as { reply: { ai_meta: { form: string | null } } };
    expect(body.reply.ai_meta.form).toBe('contact_update');
    expect(prompts[0]).toContain('- contact_update: when the customer wants to change');
  });

  it('an unknown form id from the AI is dropped', async () => {
    const llm: LlmClient = {
      model: 'mock',
      generate: async (r: LlmGenerateRequest) =>
        JSON.stringify({ ...JSON.parse(await mockLlm([goodResponse()]).generate(r)), form: 'bank_password' }),
    };
    const s = setup({ llm });
    const token = await startChat(s);
    const res = await s.req('POST', `/api/conversations/${token}/messages`, { body: 'x' }, chatHeaders);
    expect(((await res.json()) as { reply: { ai_meta: { form: string | null } } }).reply.ai_meta.form).toBeNull();
  });

  it('a submission is stored, handed to staff without personal details in Slack, and hidden from the AI', async () => {
    const seen: string[] = [];
    const llm: LlmClient = {
      model: 'mock',
      generate: async (r: LlmGenerateRequest) => {
        seen.push(r.messages.map((m) => m.text).join('\n'));
        return mockLlm([goodResponse()]).generate(r);
      },
    };
    const s = setup({ llm });
    const token = await startChat(s);
    const send = (values: Record<string, string>) =>
      s.req('POST', `/api/conversations/${token}/form`, { form: 'contact_update', values }, chatHeaders);

    expect((await send({ address: 'Tokyo' })).status).toBe(400); // payment details missing
    expect((await send({ payment_method: 'paypal', payment_number: '1', address: 'x' })).status).toBe(400); // not a choice
    expect((await send({ payment_method: 'smartpit', payment_number: '12345', name: 'N/A' })).status).toBe(400); // nothing to change

    const res = await send({ payment_method: 'smartpit', payment_number: '12345', address: 'Tokyo 1-2-3 Shinjuku', name: 'N/A' });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { needs_contact: boolean; status: string };
    expect(body).toMatchObject({ status: 'escalated', needs_contact: false });

    const msg = s.db.tables.messages.find((m) => m.form);
    expect(msg).toMatchObject({
      sender: 'customer',
      form: { id: 'contact_update', values: { payment_method: 'smartpit', payment_number: '12345', address: 'Tokyo 1-2-3 Shinjuku' } },
    });
    expect(msg!.body).toContain('Registered address: Tokyo 1-2-3 Shinjuku');
    expect(s.db.tables.conversations[0]!.status).toBe('escalated');
    const slack = s.slack.calls.join('\n');
    expect(slack).toContain('Form sent: Personal information update');
    expect(slack).not.toContain('Shinjuku');
    expect(slack).not.toContain('12345');

    // The next AI turn sees only a placeholder.
    await s.req('POST', `/api/conversations/${token}/messages`, { body: 'Thanks. One more question' }, chatHeaders);
    expect(seen.at(-1)).toContain('sent the "Personal information update" form');
    expect(seen.at(-1)).not.toContain('Shinjuku');
  });

  it('order check asks for a contact when none is on file; unknown forms are refused', async () => {
    const s = setup();
    const token = await startChat(s);
    const res = await s.req(
      'POST',
      `/api/conversations/${token}/form`,
      { form: 'order_lookup', values: { registered_name: 'Juan', plan: 'Plan A' } },
      chatHeaders,
    );
    expect(((await res.json()) as { needs_contact: boolean }).needs_contact).toBe(true);
    const bad = await s.req('POST', `/api/conversations/${token}/form`, { form: 'nope', values: {} }, chatHeaders);
    expect(bad.status).toBe(400);
  });

  it('2026-12-10 new order: needs a contact; its email becomes the reply contact; staff summary uses labels', async () => {
    const s = setup();
    const token = await startChat(s);
    const send = (values: Record<string, string>) =>
      s.req('POST', `/api/conversations/${token}/form`, { form: 'new_order', values }, chatHeaders);
    expect((await send({ name: 'Juan' })).status).toBe(400);
    const res = await send({ name: 'Juan', email: 'juan@example.com', preferred: 'email' });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { needs_contact: boolean }).needs_contact).toBe(false);
    expect(s.db.tables.conversations[0]).toMatchObject({ contact_email: 'juan@example.com', customer_name: 'Juan', status: 'escalated' });
    const msg = s.db.tables.messages.find((m) => m.form);
    expect(msg!.body).toContain('Preferred contact method: Email');
    expect(s.slack.calls.join('\n')).not.toContain('juan@example.com');
  });
});
