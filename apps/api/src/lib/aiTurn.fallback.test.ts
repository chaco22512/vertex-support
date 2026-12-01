import { afterEach, describe, expect, it, vi } from 'vitest';
import { GeminiError, type LlmClient, type LlmGenerateRequest } from '@vertex/ai';
import type { AiMeta, Conversation } from '@vertex/shared';
import { FakeSupabase } from '../testing/fakeSupabase';
import { fakeSendEmail, fakeSendSlack, fakeVerifyStaff, goodResponse } from '../testing/mocks';
import type { Deps } from '../types';
import { FALLBACK_START_LIMIT_MS, generateAiReply } from './aiTurn';

/** Spec v1.8 §4.1.1 — topic switch + retrieval fallback before not_in_manual. */

function conversation(overrides: Partial<Conversation> = {}): Conversation {
  return {
    id: 'c1',
    channel: 'webchat',
    session_token: 'tok',
    language: 'en',
    status: 'ai_handling',
    source_tag: '',
    topic_category: 'cancel',
    contact_email: '',
    contact_whatsapp: '',
    intake_info: {},
    assigned_staff: null,
    escalated_at: null,
    reply_due_at: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function seed(): FakeSupabase {
  const db = new FakeSupabase();
  const base = { fee_amounts_jpy: [], links: [], audience: 'customer', ai_can_answer: true, status: 'active' };
  db.tables.kb_rules.push(
    { ...base, id: 'C001', category: 'CS AI DOC: AI_Cancellation', rule_text: 'Cancellation needs one month notice.' },
    { ...base, id: 'R657', category: 'APN SETTINGS', rule_text: 'How to set the APN on an iPhone: open Settings.' },
    { ...base, id: 'R508', category: 'LOST ITEM RULES', rule_text: 'Lost SIM card re-issue fee is 4000 yen.' },
  );
  return db;
}

/** Records every request; replies from the queue (an Error entry is thrown). */
function recordingLlm(queue: (string | Error)[]): LlmClient & { calls: LlmGenerateRequest[] } {
  const calls: LlmGenerateRequest[] = [];
  let i = 0;
  return {
    model: 'mock-model',
    calls,
    generate: async (req) => {
      calls.push(req);
      const r = queue[Math.min(i++, queue.length - 1)]!;
      if (r instanceof Error) throw r;
      return r;
    },
  };
}

function deps(llm: LlmClient, db = seed()): Deps {
  return {
    db: db.asClient(),
    llm,
    kv: {} as KVNamespace,
    adminOrigin: '',
    chatOrigin: '',
    verifyStaff: fakeVerifyStaff(),
    sendSlack: fakeSendSlack(),
    sendEmail: fakeSendEmail(),
    emailFrom: 'test@resend.dev',
  };
}

const notInManual = (extra: Record<string, unknown> = {}) =>
  goodResponse({ action: 'escalate', answer: 'Staff will reply.', reason: 'not_in_manual', rule_ids: [], ...extra });
const apnQ = [{ sender: 'customer' as const, body: 'How do I set up the APN on my iPhone?' }];
const diagOf = (meta: AiMeta) => meta.diag!;

afterEach(() => vi.useRealTimers());

describe('generateAiReply — v1.8 fallback', () => {
  it('cancel → APN: retries with the top-K manual matches and answers instead of escalating', async () => {
    const llm = recordingLlm([
      notInManual({ topic: 'internet', search_keywords: ['apn', 'iphone', 'setup'] }),
      goodResponse({ answer: 'Open Settings.', rule_ids: ['R657'], topic: 'internet' }),
    ]);
    const res = await generateAiReply(deps(llm), conversation(), apnQ);

    expect(res.aiMeta.action).toBe('answer');
    expect(res.topicSwitch).toBe('internet');
    expect(llm.calls).toHaveLength(2);
    // ★2026-12-01: the scoped prompt now shows the APN rule only among the
    // "other matching rules"; when the model still says not_in_manual the
    // fallback runs as before and carries it in the main rules.
    const [scopedPart, extraPart] = llm.calls[0]!.system.split('Other rules that match');
    expect(scopedPart).not.toContain('[R657]');
    expect(extraPart).toContain('[R657]');
    expect(llm.calls[1]!.system).toContain('[R657]');
    const d = diagOf(res.aiMeta);
    expect(d).toMatchObject({ fallback_tried: true, fallback_result: 'answered', primary_reason: 'not_in_manual' });
    expect(d.candidate_ids[0]).toBe('R657');
    expect(d.keywords).toEqual(expect.arrayContaining(['apn', 'iphone']));
  });

  it('escalates as not_found only after the fallback also finds nothing', async () => {
    const llm = recordingLlm([notInManual({ search_keywords: ['apn'] }), notInManual()]);
    const res = await generateAiReply(deps(llm), conversation(), apnQ);
    expect(res.aiMeta.action).toBe('escalate');
    expect(diagOf(res.aiMeta)).toMatchObject({ fallback_tried: true, fallback_result: 'not_found' });
  });

  it('records no_candidates (no second LLM call) when nothing in the manual matches', async () => {
    const llm = recordingLlm([notInManual({ search_keywords: ['zzzz'] })]);
    const res = await generateAiReply(deps(llm), conversation(), [{ sender: 'customer', body: 'qqqq xxxx' }]);
    expect(llm.calls).toHaveLength(1);
    expect(res.aiMeta.action).toBe('escalate');
    expect(diagOf(res.aiMeta)).toMatchObject({ fallback_result: 'no_candidates', candidate_count: 0 });
  });

  it('records rate_limited when the primary call gets a 429 (never a silent escalation)', async () => {
    const llm = recordingLlm([new GeminiError(429, 'mock-model')]);
    const res = await generateAiReply(deps(llm), conversation(), apnQ);
    expect(res.aiMeta.action).toBe('escalate');
    expect(diagOf(res.aiMeta)).toMatchObject({ error: 'rate_limited', fallback_tried: false });
  });

  it('records rate_limited as the fallback result when the retry gets a 429', async () => {
    const llm = recordingLlm([notInManual({ search_keywords: ['apn'] }), new GeminiError(429, 'mock-model')]);
    const res = await generateAiReply(deps(llm), conversation(), apnQ);
    expect(res.aiMeta.action).toBe('escalate');
    expect(diagOf(res.aiMeta)).toMatchObject({ fallback_tried: true, fallback_result: 'rate_limited', error: null });
  });

  it('does not retry an Others conversation (already the whole manual)', async () => {
    const llm = recordingLlm([notInManual()]);
    const res = await generateAiReply(deps(llm), conversation({ topic_category: 'others' }), apnQ);
    expect(llm.calls).toHaveLength(1);
    expect(diagOf(res.aiMeta)).toMatchObject({ fallback_tried: true, fallback_result: 'scope_was_all' });
  });

  it('skips the fallback when the primary call used up the time budget', async () => {
    vi.useFakeTimers();
    const slow: LlmClient = {
      model: 'mock-model',
      generate: () =>
        new Promise((resolve) => setTimeout(() => resolve(notInManual()), FALLBACK_START_LIMIT_MS + 100)),
    };
    const p = generateAiReply(deps(slow), conversation(), apnQ);
    await vi.advanceTimersByTimeAsync(FALLBACK_START_LIMIT_MS + 200);
    const res = await p;
    expect(diagOf(res.aiMeta)).toMatchObject({ fallback_tried: true, fallback_result: 'skipped_no_time' });
  });

  it('does not retry policy escalations (price_question)', async () => {
    const llm = recordingLlm([goodResponse({ action: 'escalate', reason: 'price_question', answer: 'x' })]);
    const res = await generateAiReply(deps(llm), conversation(), apnQ);
    expect(llm.calls).toHaveLength(1);
    expect(diagOf(res.aiMeta)).toMatchObject({ fallback_tried: false, primary_reason: 'price_question' });
  });

  it('switches topic on a normal answer to a new subject, without diagnostics', async () => {
    const llm = recordingLlm([goodResponse({ topic: 'lost' })]);
    const res = await generateAiReply(deps(llm), conversation(), apnQ);
    expect(res.topicSwitch).toBe('lost');
    expect(res.aiMeta.diag).toBeUndefined();
  });

  it('ignores unknown / same / others topic guesses', async () => {
    for (const topic of ['bogus', 'cancel', 'others']) {
      const res = await generateAiReply(deps(recordingLlm([goodResponse({ topic })])), conversation(), apnQ);
      expect(res.topicSwitch).toBeNull();
    }
  });

  it('with no active rules at all, escalates WITHOUT calling the model (v1.8 §4.1.0)', async () => {
    const llm = recordingLlm([goodResponse()]);
    const res = await generateAiReply(deps(llm, new FakeSupabase()), conversation(), apnQ);
    expect(llm.calls).toHaveLength(0);
    expect(res.aiMeta.action).toBe('escalate');
    expect(diagOf(res.aiMeta)).toMatchObject({ error: 'no_active_rules' });
  });

  it('an empty topic scope goes straight to the whole-manual search (one model call)', async () => {
    const db = seed();
    for (const r of db.tables.kb_rules) if (r.category === 'CS AI DOC: AI_Cancellation') r.status = 'archived';
    const llm = recordingLlm([goodResponse({ answer: 'Open Settings.', rule_ids: ['R657'] })]);
    const res = await generateAiReply(deps(llm, db), conversation(), apnQ);
    expect(llm.calls).toHaveLength(1);
    expect(llm.calls[0]!.system).toContain('[R657]');
    expect(res.aiMeta.action).toBe('answer');
    expect(diagOf(res.aiMeta)).toMatchObject({ scoped_rule_count: 0, fallback_result: 'answered' });
  });

  it('uses the published AI behaviour (② + the topic ③), not drafts (v1.8 Phase 2)', async () => {
    const db = seed();
    db.tables.ai_prompt_versions = [
      { id: 1, state: 'superseded', common_behaviour: 'OLD-COMMON', topic_instructions: {} },
      { id: 2, state: 'published', common_behaviour: 'LIVE-COMMON', topic_instructions: { cancel: 'LIVE-CANCEL' } },
      { id: 3, state: 'draft', common_behaviour: 'DRAFT-COMMON', topic_instructions: {} },
    ];
    const llm = recordingLlm([goodResponse()]);
    await generateAiReply(deps(llm, db), conversation(), apnQ);
    const sys = llm.calls[0]!.system;
    expect(sys).toContain('LIVE-COMMON');
    expect(sys).toContain('LIVE-CANCEL');
    expect(sys).not.toContain('DRAFT-COMMON');
    expect(sys).not.toContain('OLD-COMMON');
  });

  it('tells the model about the open staff case when the conversation is escalated', async () => {
    const llm = recordingLlm([goodResponse()]);
    await generateAiReply(deps(llm), conversation({ status: 'escalated' }), apnQ);
    expect(llm.calls[0]!.system).toContain('pending_case');
    const fresh = recordingLlm([goodResponse()]);
    await generateAiReply(deps(fresh), conversation(), apnQ);
    expect(fresh.calls[0]!.system).not.toContain('already been passed to our staff');
  });
});

describe('generateAiReply — whole-manual matches on the first call (2026-12-01)', () => {
  it('a question under the wrong tile is answered in ONE call from the matching rule of another topic', async () => {
    const llm = recordingLlm([goodResponse({ answer: 'Open Settings.', rule_ids: ['R657'], topic: 'internet' })]);
    const res = await generateAiReply(deps(llm), conversation({ topic_category: 'cancel' }), apnQ);
    expect(llm.calls).toHaveLength(1);
    expect(res.aiMeta.action).toBe('answer');
    expect(res.topicSwitch).toBe('internet');
    expect(res.diag.extra_ids).toContain('R657');
    // Rules already in the tile's own range are not repeated as extras.
    expect(res.diag.extra_ids).not.toContain('C001');
    expect(llm.calls[0]!.system).toContain('Other rules that match the words of the customer');
  });

  it('a short reply is searched together with the question before it', async () => {
    const llm = recordingLlm([goodResponse()]);
    const res = await generateAiReply(deps(llm), conversation({ topic_category: 'cancel' }), [
      { sender: 'customer', body: 'How do I set up the APN on my iPhone?' },
      { sender: 'ai', body: 'Is it an iPhone or Android?' },
      { sender: 'customer', body: 'yes' },
    ]);
    expect(res.diag.extra_ids).toContain('R657');
  });

  it('"Something else" (whole manual already) adds no extra section', async () => {
    const llm = recordingLlm([goodResponse()]);
    const res = await generateAiReply(deps(llm), conversation({ topic_category: 'others' }), apnQ);
    expect(llm.calls[0]!.system).not.toContain('Other rules that match');
    expect(res.diag.extra_ids).toBeUndefined();
  });

  it('Try it options: the draft behaviour is used and every call is logged as try_it', async () => {
    const llm = recordingLlm([
      notInManual({ search_keywords: ['apn'] }),
      goodResponse({ answer: 'Open Settings.', rule_ids: ['R657'], topic: 'internet' }),
    ]);
    const res = await generateAiReply(deps(llm), conversation(), apnQ, {
      behaviour: { common_behaviour: 'DRAFT-COMMON', topic_instructions: { cancel: 'DRAFT-CANCEL' } },
      purpose: 'try_it',
    });
    expect(res.aiMeta.action).toBe('answer');
    expect(llm.calls.map((c) => c.purpose)).toEqual(['try_it', 'try_it']);
    expect(llm.calls[0]!.system).toContain('DRAFT-COMMON');
    expect(llm.calls[0]!.system).toContain('DRAFT-CANCEL');
  });
});
