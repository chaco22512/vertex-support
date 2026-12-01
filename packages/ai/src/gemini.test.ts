import { afterEach, describe, expect, it, vi } from 'vitest';
import { GeminiClient, GeminiError } from './gemini';

/** No real network: fetch is stubbed. */
function stubFetch(status: number, body: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })),
  );
}

afterEach(() => vi.unstubAllGlobals());

const req = { system: 's', messages: [{ role: 'user' as const, text: 'secret customer text' }] };

describe('GeminiClient errors (v1.8 usage tracking)', () => {
  it('keeps only the quota id of a 429 and flags the daily cap', async () => {
    stubFetch(429, {
      error: {
        message: 'quota exceeded for secret customer text',
        details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }],
      },
    });
    const err = await new GeminiClient({ apiKey: 'k' }).generate(req).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(GeminiError);
    const g = err as GeminiError;
    expect(g.quotaId).toBe('GenerateRequestsPerDayPerProjectPerModel-FreeTier');
    expect(g.isDailyLimit).toBe(true);
    expect(g.message).not.toContain('secret');
  });

  it('a per-minute 429 is not the daily cap', async () => {
    stubFetch(429, { error: { details: [{ violations: [{ quotaId: 'GenerateRequestsPerMinutePerProjectPerModel' }] }] } });
    const g = (await new GeminiClient({ apiKey: 'k' }).generate(req).catch((e: unknown) => e)) as GeminiError;
    expect(g.isDailyLimit).toBe(false);
  });

  it('other errors carry no quota id', async () => {
    stubFetch(500, { error: { message: 'x' } });
    const g = (await new GeminiClient({ apiKey: 'k' }).generate(req).catch((e: unknown) => e)) as GeminiError;
    expect(g.status).toBe(500);
    expect(g.quotaId).toBeNull();
  });
});

describe('GeminiClient model + thinking (2026-12-01)', () => {
  function capture() {
    const calls: { url: string; body: { generationConfig: { thinkingConfig?: unknown } } }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        calls.push({ url, body: JSON.parse(String(init.body)) });
        return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{}' }] } }] }), { status: 200 });
      }),
    );
    return calls;
  }

  it('defaults to gemini-3.8-flash with thinking "low"', async () => {
    const calls = capture();
    await new GeminiClient({ apiKey: 'k' }).generate(req);
    expect(calls[0]!.url).toContain('/models/gemini-3.8-flash:generateContent');
    expect(calls[0]!.body.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'low' });
  });

  it('never sends thinkingConfig to a 2.x model; empty level = the model default', async () => {
    const calls = capture();
    await new GeminiClient({ apiKey: 'k', model: 'gemini-2.5-flash' }).generate(req);
    await new GeminiClient({ apiKey: 'k', model: 'gemini-3.8-flash', thinkingLevel: '' }).generate(req);
    expect(calls[0]!.url).toContain('gemini-2.5-flash');
    expect(calls[0]!.body.generationConfig.thinkingConfig).toBeUndefined();
    expect(calls[1]!.body.generationConfig.thinkingConfig).toBeUndefined();
  });

  it('an empty model var falls back to the default', () => {
    expect(new GeminiClient({ apiKey: 'k', model: '' }).model).toBe('gemini-3.8-flash');
  });
});
