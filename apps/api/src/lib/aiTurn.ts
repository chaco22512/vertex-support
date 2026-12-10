import {
  buildRetrievalQuery,
  busyEscalationMessage,
  maskPii,
  extraMatches,
  fallbackEscalationMessage,
  fetchScopedRules,
  GeminiError,
  rankRules,
  resolveIdPrefixes,
  resolveKbCategories,
  resolveTopicLabel,
  runAiReply,
  type AiReplyResult,
  type HistoryMessage,
} from '@vertex/ai';
import type { AiDiag, AiErrorKind, Conversation, FallbackResult, KbRule } from '@vertex/shared';
import { CUSTOMER_FORMS } from '@vertex/shared';

/** ★2026-12-01 ③: forms the model may ask the chat to show. */
const PROMPT_FORMS = CUSTOMER_FORMS.map((f) => ({ id: f.id, when: f.when }));
import type { Deps } from '../types';
import { assignableTopics, loadMenu, topicLabelIn } from './menu';
import { behaviourFor, loadPublishedBehaviour, type BehaviourContent } from './aiBehaviour';

/**
 * Server-side budget for a whole AI turn (spec v1.8 §4.1.1). The chat client
 * gives up at 15s (§6.3, acceptance criterion 10), so the server must finish —
 * including the DB writes after this returns — well inside that.
 */
export const AI_BUDGET_MS = 13_500;
/** The scoped (first) LLM call is cut off here; measured 2–5.3s (§13). */
export const PRIMARY_TIMEOUT_MS = 8_000;
/** The retrieval fallback only starts if at most this much time has elapsed. */
export const FALLBACK_START_LIMIT_MS = 7_500;
/**
 * ★2026-12-01: how long the first call waits for the whole-manual fetch so it
 * can add the best matches from other topics. Slower → the call goes without them.
 */
export const EXTRA_FETCH_WAIT_MS = 1_500;

/** ★2026-12-01 options for the admin "Try it" sandbox (same pipeline as customers). */
export interface AiTurnOptions {
  /** Use this text instead of the published AI behaviour (the editor's draft). */
  behaviour?: BehaviourContent;
  /** Log every model call with this purpose (e.g. 'try_it'), not as customer replies. */
  purpose?: 'try_it';
}
/** @deprecated v1.8 — kept for callers that still reference the old name. */
export const AI_TIMEOUT_MS = AI_BUDGET_MS;

export interface AiTurnResult extends AiReplyResult {
  /** New topic_category when the latest question moved to another topic (★v1.8). */
  topicSwitch: string | null;
  /** English label of the new topic, for the staff-visible "Topic:" marker. */
  topicSwitchLabel: string | null;
  /** ★2026-12-01: what happened in this turn (also kept in ai_meta.diag on escalations). */
  diag: AiDiag;
}

/** Map an LLM failure to the kind recorded in ai_meta.diag (★v1.8, never silent). */
function errorKind(err: unknown, signal: AbortSignal): AiErrorKind {
  if (err instanceof GeminiError && err.status === 429)
    return err.isDailyLimit ? 'daily_limit' : 'rate_limited';
  if (signal.aborted) return 'timeout';
  return 'llm_error';
}

/** An AbortSignal that fires after `ms` (never negative). Call clear() when done. */
function deadline(ms: number): { signal: AbortSignal; clear: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(0, ms));
  return { signal: controller.signal, clear: () => clearTimeout(timer) };
}

/**
 * Fallback-escalation reply used when no model output is usable. `busy` =
 * the AI itself failed (limit / timeout / error): a natural "we're busy, a
 * staff member will help" message instead (★2026-11-07); never silent.
 */
function cannedEscalation(deps: Deps, conversation: Conversation, busy = false): AiReplyResult {
  return {
    answer: (busy ? busyEscalationMessage : fallbackEscalationMessage)(conversation.language),
    detected_language: conversation.language,
    aiMeta: {
      action: 'escalate',
      escalate: true,
      reason: 'other',
      rule_ids: [],
      follow_up: null,
      model: deps.llm.model,
    },
    fellBack: true,
    searchKeywords: [],
  };
}

/**
 * Produce the AI reply for a turn (spec v1.8 §4.1.1):
 * 1. Scoped attempt — rules of conversation.topic_category, ≤ PRIMARY_TIMEOUT_MS.
 * 2. If it reports not_in_manual, retry ONCE with the top-K keyword matches
 *    from the whole manual (fetched in parallel with step 1) before escalating.
 * 3. Record why in ai_meta.diag whenever the turn escalates or the fallback ran
 *    — including 429 / timeout / no candidates. Never throws: every failure
 *    degrades to an escalation the caller can persist.
 * Also reports a topic switch when the model labels the latest question with a
 * different menu topic, so the caller can re-scope the conversation.
 */
export async function generateAiReply(
  deps: Deps,
  conversation: Conversation,
  history: HistoryMessage[],
  options: AiTurnOptions = {},
): Promise<AiTurnResult> {
  const t0 = Date.now();
  const elapsed = () => Date.now() - t0;
  const currentTopic = conversation.topic_category ?? '';
  // ★2026-11-14: the CS-managed tiles (admin "Topics") decide each topic's
  // range, label and the topics the model may assign. Never fails (bundled
  // menu as fallback).
  const menu = await loadMenu(deps.db);
  /** Topics the model may assign a question to (★v1.8; enabled tiles except Something else). */
  const TOPICS = assignableTopics(menu);
  const TOPIC_IDS = new Set(TOPICS.map((t) => t.id));
  /** A model-supplied topic id, kept only if it is a real menu topic. */
  const validTopic = (id: string | null | undefined): string | null =>
    id && TOPIC_IDS.has(id) ? id : null;
  const categories = resolveKbCategories(currentTopic, menu);
  const topic = resolveTopicLabel(currentTopic, menu);
  const pendingCase =
    conversation.status === 'escalated' || conversation.status === 'staff_replied';
  const customerTurns = history.filter((m) => m.sender === 'customer');
  const lastCustomer = customerTurns.at(-1)?.body ?? '';
  // ★2026-12-01: a short reply ("Physical SIM card") is searched together with
  // the question before it, so the extra matches stay on the subject.
  const recentCustomerText = customerTurns
    .slice(-2)
    .map((m) => m.body)
    .join(' ');

  const diag: AiDiag = {
    topic: currentTopic,
    topic_guess: null,
    scoped_rule_count: 0,
    primary_reason: null,
    fallback_tried: false,
    fallback_result: null,
    candidate_count: 0,
    candidate_ids: [],
    top_scores: [],
    keywords: [],
    error: null,
    timings: { primary_ms: null, retrieve_ms: null, fallback_ms: null, total_ms: 0 },
  };

  // Whole-manual fetch for the fallback starts now, overlapping the primary
  // LLM call, so a fallback does not pay the ~0.5–2s fetch on the critical path.
  const allRulesPromise: Promise<KbRule[] | null> | null =
    categories === null ? null : fetchScopedRules(deps.db, null).catch(() => null);
  // ★v1.8 Phase 2: the CS-published behaviour (②/③), read alongside the rules.
  // ★2026-12-01: Try it passes the editor's draft instead.
  const behaviourPromise = options.behaviour
    ? Promise.resolve(options.behaviour)
    : loadPublishedBehaviour(deps.db);
  let published: BehaviourContent | null = null;

  const run = (
    rules: KbRule[],
    label: string | null,
    topicId: string | null,
    signal: AbortSignal,
    purpose: 'reply' | 'fallback',
    extraRules: KbRule[] = [],
  ) =>
    runAiReply({
      rules,
      history,
      language: conversation.language,
      topic: label,
      topics: TOPICS,
      pendingCase,
      behaviour: behaviourFor(published, topicId, menu),
      forms: PROMPT_FORMS,
      extraRules,
      llm: deps.llm,
      signal,
      purpose: options.purpose ?? purpose,
    });

  // --- 1. scoped attempt ---------------------------------------------------
  let result: AiReplyResult;
  let scopedRules: KbRule[];
  try {
    [scopedRules, published] = await Promise.all([
      fetchScopedRules(deps.db, categories, resolveIdPrefixes(currentTopic, menu)),
      behaviourPromise,
    ]);
  } catch {
    diag.error = 'rule_fetch_failed';
    return finish(cannedEscalation(deps, conversation));
  }
  diag.scoped_rule_count = scopedRules.length;
  // v1.8 §4.1.0: per-topic count of rules actually handed to the AI (no PII).
  console.info(
    `[ai] rules conversation=${conversation.id} topic=${currentTopic || 'none'} ` +
      `scope=${categories === null ? 'all' : `${categories.length} categories`} count=${scopedRules.length}`,
  );

  if (scopedRules.length === 0) {
    // ★v1.8 §4.1.0: with no usable knowledge at all, never let the model guess —
    // escalate without calling it. If only this topic is empty, skip straight
    // to the whole-manual search below.
    const all = allRulesPromise ? await allRulesPromise : [];
    if (!all || all.length === 0) {
      diag.error = 'no_active_rules';
      return finish(cannedEscalation(deps, conversation));
    }
    const canned = cannedEscalation(deps, conversation);
    result = { ...canned, fellBack: false, aiMeta: { ...canned.aiMeta, reason: 'not_in_manual' } };
    diag.timings.primary_ms = 0;
  } else {
    // ★2026-12-01: add the best whole-manual matches from OTHER topics, so a
    // question asked under the wrong tile still has its rules. Never waits
    // long for them: a slow or failed fetch just means no extras.
    let extras: KbRule[] = [];
    if (allRulesPromise) {
      const all = await Promise.race([
        allRulesPromise,
        new Promise<null>((r) => setTimeout(() => r(null), EXTRA_FETCH_WAIT_MS)),
      ]);
      if (all) extras = extraMatches(all, scopedRules, buildRetrievalQuery(recentCustomerText, []));
      diag.extra_ids = extras.map((r) => r.id);
    }
    const primary = deadline(Math.min(PRIMARY_TIMEOUT_MS, AI_BUDGET_MS - elapsed()));
    const tPrimary = Date.now();
    try {
      result = await run(scopedRules, topic, currentTopic || null, primary.signal, 'reply', extras);
      if (result.fellBack) {
        diag.error = 'parse_failed';
        result = cannedEscalation(deps, conversation, true);
      }
    } catch (err) {
      diag.error = errorKind(err, primary.signal);
      return finish(cannedEscalation(deps, conversation, true));
    } finally {
      primary.clear();
      diag.timings.primary_ms = Date.now() - tPrimary;
    }
  }
  diag.primary_reason = result.aiMeta.reason;
  diag.topic_guess = validTopic(result.aiMeta.topic);

  const needsFallback =
    !result.fellBack &&
    result.aiMeta.action === 'escalate' &&
    result.aiMeta.reason === 'not_in_manual';
  if (!needsFallback) return finish(result);

  // --- 2. retrieval fallback before a not_in_manual escalation -------------
  diag.fallback_tried = true;
  if (allRulesPromise === null) return finish(result, 'scope_was_all');
  if (elapsed() > FALLBACK_START_LIMIT_MS) return finish(result, 'skipped_no_time');

  const tRetrieve = Date.now();
  const allRules = await allRulesPromise;
  if (allRules === null) {
    diag.timings.retrieve_ms = Date.now() - tRetrieve;
    return finish(result, 'error');
  }
  // ★2026-12-10 (leak review): diagnostics keep keywords from MASKED text.
  diag.keywords = buildRetrievalQuery(maskPii(lastCustomer).masked, result.searchKeywords);
  const guessScope = diag.topic_guess ? resolveKbCategories(diag.topic_guess, menu) : null;
  const ranked = rankRules(allRules, diag.keywords, {
    boostCategories: guessScope,
    boostIdPrefixes: diag.topic_guess ? resolveIdPrefixes(diag.topic_guess, menu) : [],
  });
  diag.timings.retrieve_ms = Date.now() - tRetrieve;
  diag.candidate_count = ranked.length;
  diag.candidate_ids = ranked.map((r) => r.rule.id);
  diag.top_scores = ranked.slice(0, 10).map((r) => r.score);
  if (ranked.length === 0) return finish(result, 'no_candidates');

  const fallback = deadline(AI_BUDGET_MS - elapsed());
  const tFallback = Date.now();
  let retry: AiReplyResult;
  try {
    const guessLabel = diag.topic_guess ? resolveTopicLabel(diag.topic_guess, menu) : topic;
    retry = await run(
      ranked.map((r) => r.rule),
      guessLabel,
      diag.topic_guess ?? (currentTopic || null),
      fallback.signal,
      'fallback',
    );
  } catch (err) {
    const kind = errorKind(err, fallback.signal);
    return finish(
      result,
      kind === 'rate_limited' || kind === 'daily_limit' || kind === 'timeout' ? kind : 'error',
    );
  } finally {
    fallback.clear();
    diag.timings.fallback_ms = Date.now() - tFallback;
  }
  if (retry.fellBack) return finish(result, 'error');

  diag.topic_guess = validTopic(retry.aiMeta.topic) ?? diag.topic_guess;
  if (retry.aiMeta.action !== 'escalate') return finish(retry, 'answered');
  return finish(retry, retry.aiMeta.reason === 'not_in_manual' ? 'not_found' : 'policy_escalation');

  /** Attach diagnostics (escalations + fallback turns) and the topic switch. */
  function finish(r: AiReplyResult, fallbackResult?: FallbackResult): AiTurnResult {
    if (fallbackResult) diag.fallback_result = fallbackResult;
    diag.timings.total_ms = elapsed();
    const escalated = r.aiMeta.action === 'escalate';
    const aiMeta =
      escalated || diag.fallback_tried || diag.error ? { ...r.aiMeta, diag } : r.aiMeta;
    if (escalated || diag.fallback_tried) {
      console.info(
        `[ai] diag conversation=${conversation.id} action=${r.aiMeta.action} reason=${r.aiMeta.reason} ` +
          `topic=${diag.topic || 'none'} guess=${diag.topic_guess ?? '-'} scoped=${diag.scoped_rule_count} ` +
          `fallback=${diag.fallback_result ?? '-'} candidates=${diag.candidate_count} error=${diag.error ?? '-'} ` +
          `ms=${diag.timings.total_ms}`,
      );
    }
    const guess = diag.topic_guess;
    const topicSwitch = guess && guess !== currentTopic && guess !== 'others' ? guess : null;
    const topicSwitchLabel = topicSwitch ? topicLabelIn(menu, topicSwitch) : null;
    return { ...r, aiMeta, topicSwitch, topicSwitchLabel, diag };
  }
}

