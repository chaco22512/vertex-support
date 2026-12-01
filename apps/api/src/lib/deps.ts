import { GeminiClient } from '@vertex/ai';
import { createAnonClient, createServiceClient, parseEnv, type Role } from '@vertex/shared';
import type { ApiBindings, Deps, StaffAuth } from '../types';
import { postSlack } from './slack';
import { DEFAULT_EMAIL_FROM, sendResend } from './email';
import { countingLlm } from './countingLlm';

/** Build the real per-request dependencies from Worker bindings. */
export function defaultDeps(env: ApiBindings): Deps {
  const parsed = parseEnv(env as unknown as Record<string, unknown>);
  const db = createServiceClient(parsed);

  return {
    db,
    // ★v1.8: every model call is logged for the "AI requests today" display.
    llm: countingLlm(
      new GeminiClient({
        apiKey: parsed.GEMINI_API_KEY,
        model: env.GEMINI_MODEL,
        thinkingLevel: env.GEMINI_THINKING_LEVEL,
      }),
      db,
    ),
    kv: env.RATE_LIMIT,
    adminOrigin: env.ADMIN_BASE_URL,
    chatOrigin: env.CHAT_BASE_URL ?? 'http://localhost:5173',
    verifyStaff: async (token: string): Promise<StaffAuth | null> => {
      const { data, error } = await createAnonClient(parsed).auth.getUser(token);
      if (error || !data.user) return null;
      const { data: row } = await db
        .from('staff')
        .select('id,role,is_active,name,pages')
        .eq('id', data.user.id)
        .maybeSingle();
      if (!row) return null;
      const s = row as { id: string; role: Role; is_active: boolean; name: string; pages?: string[] | null };
      return { userId: s.id, role: s.role, isActive: s.is_active, name: s.name, pages: s.pages ?? undefined };
    },
    sendSlack: (text: string) => postSlack(env.SLACK_WEBHOOK_URL, text),
    sendEmail: (msg) => sendResend(env.RESEND_API_KEY, env.EMAIL_FROM || DEFAULT_EMAIL_FROM, msg),
    emailFrom: env.EMAIL_FROM || DEFAULT_EMAIL_FROM,
    aiDailyLimit: limitVar(env.GEMINI_DAILY_LIMIT, 20),
    aiRpmLimit: limitVar(env.GEMINI_RPM_LIMIT, 5),
  };
}

/**
 * GEMINI_DAILY_LIMIT / GEMINI_RPM_LIMIT → a non-negative integer, else the
 * fallback (the current free-tier caps: 20 per day, 5 per minute). 0 = no cap.
 */
function limitVar(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return raw !== undefined && raw !== '' && Number.isInteger(n) && n >= 0 ? n : fallback;
}
