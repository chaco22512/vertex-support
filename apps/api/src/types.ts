import type { SupabaseClient } from '@supabase/supabase-js';
import type { LlmClient } from '@vertex/ai';
import type { Conversation, Env, Role } from '@vertex/shared';
import type { EmailMessage } from './lib/email';

/** Worker bindings: the parseEnv secrets/vars plus the KV rate-limit store. */
export interface ApiBindings extends Env {
  RATE_LIMIT: KVNamespace;
  /** ★v1.8: Gemini requests allowed per (Pacific) day; "0" = no cap (billing on). Default 20. */
  GEMINI_DAILY_LIMIT?: string;
  /** ★2026-11-07: Gemini requests allowed per minute; "0" = no cap. Default 5 (free tier). */
  GEMINI_RPM_LIMIT?: string;
  /** ★2026-12-01: model id (default gemini-3.8-flash). */
  GEMINI_MODEL?: string;
  /** ★2026-12-01: Gemini 3 thinking level, e.g. "low" (default). */
  GEMINI_THINKING_LEVEL?: string;
}

/** Authenticated staff context resolved from a Supabase Auth JWT (§7). */
export interface StaffAuth {
  userId: string;
  role: Role;
  isActive: boolean;
  name: string;
  /** ★2026-12-01: admin pages a staff member may open (admins: all). */
  pages?: string[];
}

/** Per-request dependencies, injectable for testing. */
export interface Deps {
  db: SupabaseClient;
  llm: LlmClient;
  kv: KVNamespace;
  adminOrigin: string;
  chatOrigin: string;
  /** Validate a Supabase Auth JWT and resolve the staff row, or null. */
  verifyStaff: (token: string) => Promise<StaffAuth | null>;
  /** Post mrkdwn text to Slack (§8). No-op if unconfigured; never throws. */
  sendSlack: (text: string) => Promise<void>;
  /** Send a customer email via Resend (§8). No-op if unconfigured; never throws. */
  sendEmail: (msg: EmailMessage) => Promise<void>;
  /** Resolved Resend "from" (§7.6). A non-resend.dev value = a verified branded sender. */
  emailFrom: string;
  /** ★v1.8: daily Gemini request cap for the usage display (0 = none). Default 20. */
  aiDailyLimit?: number;
  /** ★2026-11-07: per-minute Gemini request cap for the usage display (0 = none). Default 5. */
  aiRpmLimit?: number;
}

export interface Variables {
  deps: Deps;
  conversation: Conversation;
  staff: StaffAuth;
}

export type AppEnv = { Bindings: ApiBindings; Variables: Variables };
