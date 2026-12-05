import type { AiMeta, KbRule } from '@vertex/shared';
import type { AiCallPurpose, LlmClient } from './llm';
import {
  buildLlmMessages,
  buildSystemPrompt,
  type HistoryMessage,
  type PromptBehaviour,
} from './prompt';
import { parseAiResponse, type AiResponse } from './parse';
import { fallbackEscalationMessage } from './locales';

export interface RunAiReplyInput {
  /** Scoped rules from fetchScopedRules (already active + customer only). */
  rules: KbRule[];
  /** Conversation history, chronological, capped to the last 20 by the caller (§4.1). */
  history: HistoryMessage[];
  /** Conversation language, used for the fallback message if parsing fails. */
  language: string;
  /** Customer-selected topic label, injected into the prompt for context (★v1.6). */
  topic?: string | null;
  /** Menu topics the model may label the latest question with (★v1.8). */
  topics?: { id: string; label: string }[];
  /** An earlier question in the conversation is with staff (★v1.8). */
  pendingCase?: boolean;
  /** CS-written guidance ②/③ (★v1.8 Phase 2); omitted → built-in default. */
  behaviour?: PromptBehaviour;
  /** ★2026-12-01: whole-manual keyword matches from other topics (primary call). */
  extraRules?: KbRule[];
  /** ★2026-12-01: customer forms the model may ask the chat to show. */
  forms?: { id: string; when: string }[];
  llm: LlmClient;
  /** Optional abort signal forwarded to the LLM (timeout enforcement, §6.3). */
  signal?: AbortSignal;
  /** Usage-log tag (default 'reply'); a format retry of reply/fallback is logged as *_retry. */
  purpose?: AiCallPurpose;
}

export interface AiReplyResult {
  answer: string;
  detected_language: string;
  /** Persisted to messages.ai_meta by the API (§4.3). */
  aiMeta: AiMeta;
  /** True when the pipeline fell back to escalation after unparseable output. */
  fellBack: boolean;
  /** ★v1.8: English retrieval keywords from the model (empty on fallback). */
  searchKeywords: string[];
}

const MAX_ATTEMPTS = 2; // initial try + one retry (§4.2)

function purposeOf(purpose: AiCallPurpose = 'reply', attempt: number): AiCallPurpose {
  if (attempt === 0) return purpose;
  return purpose === 'reply' ? 'reply_retry' : purpose === 'fallback' ? 'fallback_retry' : purpose;
}

/**
 * Run the AI reply pipeline (§4.1–4.3): build prompt from scoped rules and
 * PII-masked history, call the LLM, parse JSON. On parse failure retry once,
 * then fall back to an escalation response. LLM transport errors (429,
 * timeout) propagate so the caller can record why (★v1.8).
 */
export async function runAiReply(input: RunAiReplyInput): Promise<AiReplyResult> {
  const system = buildSystemPrompt(input.rules, {
    topic: input.topic,
    topics: input.topics,
    pendingCase: input.pendingCase,
    behaviour: input.behaviour,
    extraRules: input.extraRules,
    forms: input.forms,
    language: input.language,
  });
  const messages = buildLlmMessages(input.history);

  let parsed: AiResponse | null = null;
  for (let attempt = 0; attempt < MAX_ATTEMPTS && parsed === null; attempt++) {
    const raw = await input.llm.generate({
      system,
      messages,
      signal: input.signal,
      purpose: purposeOf(input.purpose, attempt),
    });
    parsed = parseAiResponse(raw);
  }

  if (parsed === null) {
    return {
      answer: fallbackEscalationMessage(input.language),
      detected_language: input.language,
      aiMeta: {
        action: 'escalate',
        escalate: true,
        reason: 'other',
        rule_ids: [],
        follow_up: null,
        model: input.llm.model,
      },
      fellBack: true,
      searchKeywords: [],
    };
  }

  return {
    answer: parsed.answer,
    detected_language: parsed.detected_language,
    aiMeta: {
      action: parsed.action,
      escalate: parsed.action === 'escalate',
      reason: parsed.reason,
      rule_ids: parsed.rule_ids,
      follow_up: parsed.follow_up,
      model: input.llm.model,
      topic: parsed.topic,
      // Only a form that was offered, and only on a plain answer.
      form:
        parsed.action === 'answer' && parsed.form && input.forms?.some((f) => f.id === parsed!.form)
          ? parsed.form
          : null,
    },
    fellBack: false,
    searchKeywords: parsed.search_keywords,
  };
}
