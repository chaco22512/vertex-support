import type { LlmClient, LlmGenerateRequest } from './llm';

/**
 * Default model. ★2026-12-01: gemini-2.5-flash is "no longer available to new
 * users" (404 on the new paid account) — Google points to gemini-3.8-flash.
 * Override per deployment with the GEMINI_MODEL var.
 */
export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';

/**
 * ★2026-12-01: Gemini 3 models think before answering; at the default level a
 * reply took ~8s (the primary call is cut at 8s, §4.1.1). "low" measured ~3s with
 * the same answer. "minimal" is rejected by gemini-3.8-flash. Not sent to 2.x models.
 */
export const DEFAULT_THINKING_LEVEL = 'low';

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta';

export interface GeminiConfig {
  apiKey: string;
  model?: string;
  /** Gemini 3+ thinking level ('low' | 'high'); '' = the model's default. */
  thinkingLevel?: string;
}

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
}

/**
 * Gemini implementation of LlmClient. Uses fetch (Workers-compatible) and JSON
 * response mode so the model returns the §4.2 JSON object directly.
 *
 * SECURITY: the API key is sent in the x-goog-api-key header (never in the URL,
 * which can be logged) and is never included in thrown error messages. Callers
 * must not log request/response bodies (they may contain customer text).
 */
export class GeminiClient implements LlmClient {
  readonly model: string;
  readonly #apiKey: string;
  readonly #thinkingLevel: string;

  constructor(config: GeminiConfig) {
    this.#apiKey = config.apiKey;
    this.model = config.model || DEFAULT_GEMINI_MODEL;
    this.#thinkingLevel = config.thinkingLevel ?? DEFAULT_THINKING_LEVEL;
  }

  async generate(req: LlmGenerateRequest): Promise<string> {
    const body = {
      systemInstruction: { parts: [{ text: req.system }] },
      contents: req.messages.map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
      generationConfig: {
        temperature: req.temperature ?? 0.2,
        ...(req.json === false ? {} : { responseMimeType: 'application/json' }),
        ...(this.#thinkingLevel && !/^gemini-[12]./.test(this.model)
          ? { thinkingConfig: { thinkingLevel: this.#thinkingLevel } }
          : {}),
      },
    };

    const resp = await fetch(`${API_BASE}/models/${this.model}:generateContent`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': this.#apiKey,
      },
      body: JSON.stringify(body),
      signal: req.signal,
    });

    if (!resp.ok) {
      // Include status only. Do not echo the response body (may contain the
      // prompt / customer text) or the API key. ★v1.8: for a 429, keep just
      // the quota id (e.g. "…PerDay…") so usage tracking can tell a daily cap
      // from a per-minute one.
      throw new GeminiError(resp.status, this.model, resp.status === 429 ? await quotaIdOf(resp) : null);
    }

    const data = (await resp.json()) as GeminiResponse;
    return data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  }
}

export class GeminiError extends Error {
  constructor(
    readonly status: number,
    readonly model: string,
    /** 429 only: which quota was hit (Google's quotaId), else null. */
    readonly quotaId: string | null = null,
  ) {
    super(`Gemini request failed (status ${status}, model ${model})`);
    this.name = 'GeminiError';
  }

  /** True when Google rejected the call because the per-day cap is used up. */
  get isDailyLimit(): boolean {
    return this.status === 429 && /PerDay/i.test(this.quotaId ?? '');
  }
}

/** The first quotaId in a 429 error body — nothing else from the body is kept. */
async function quotaIdOf(resp: Response): Promise<string | null> {
  try {
    const body = (await resp.json()) as {
      error?: { details?: { violations?: { quotaId?: unknown }[] }[] };
    };
    for (const d of body.error?.details ?? []) {
      for (const v of d.violations ?? []) {
        if (typeof v.quotaId === 'string' && /^[\w-]{1,120}$/.test(v.quotaId)) return v.quotaId;
      }
    }
  } catch {
    /* not JSON */
  }
  return null;
}
