import type { KbRule } from '@vertex/shared';
import { LINK_LANGUAGES, linksForLanguage } from '@vertex/shared';
import type { LlmMessage } from './llm';
import { maskPii } from './pii';

/** A conversation message as seen by the pipeline (subset of the messages row). */
export interface HistoryMessage {
  sender: 'customer' | 'ai' | 'staff' | 'system';
  body: string;
}

/** Deterministic ¥ formatting with thousands separators (no locale dependence). */
function formatYen(n: number): string {
  return '¥' + n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * `[R123] rule_text (fees: ¥4,000 — fixed) (link: URL)` (§4.1).
 * ★2026-12-05: with `language`, links tagged with a language code ("id: URL")
 * are narrowed to the customer's language + English and labelled, e.g.
 * `(link, Indonesian: URL)`.
 */
export function formatRule(rule: KbRule, language?: string | null): string {
  const parts = [`[${rule.id}] ${rule.rule_text}`];
  if (rule.fee_amounts_jpy.length > 0) {
    const fees = rule.fee_amounts_jpy.map(formatYen).join(', ');
    // "— fixed" marks statutory/booklet amounts that need no disclaimer (§4.2 v1.6).
    parts.push(rule.fee_is_fixed ? `(fees: ${fees} — fixed)` : `(fees: ${fees})`);
  }
  const links = linksForLanguage(rule.links, language);
  for (const l of links) {
    parts.push(l.lang ? `(link, ${LINK_LANGUAGES[l.lang]}: ${l.url})` : `(link: ${l.url})`);
  }
  return parts.join(' ');
}

/*
 * ★v1.8 Phase 2 (spec §4.2.1): the system prompt has three layers.
 *  - SYSTEM_TEXT (fixed, code): role + how the answer/ask/escalate turn works
 *    (the contract the chat UI renders).
 *  - ② common behaviour + ③ topic guidance: written by the CS team in the
 *    admin "AI behaviour" tab (published version; DEFAULT_COMMON_BEHAVIOUR
 *    when none is published).
 *  - ① SAFETY_RULES_TEXT (fixed, code): placed LAST and declared to override
 *    everything above it, whatever ②/③ say. Ends with the JSON contract.
 */

/** Fixed: role and turn mechanics (not editable by CS). */
export const SYSTEM_TEXT = `You are a customer support agent for a SIM card company serving foreign residents in Japan.

Every turn you choose ONE "action":
- "answer": you can directly help from the rules below.
- "ask": the problem has several possible causes and you must first find out which one.
- "escalate": a human must take over.

How to choose the action:
- For problems that have MULTIPLE possible causes (internet not working, signal stopped, pocket wifi trouble, SIM not recognized, and similar), do NOT give a fix right away — you might send the wrong one. First use action "ask": write the single clarifying question in "answer", and also put that same question in "follow_up.question" with 3-5 concrete tappable choices in "follow_up.options" (for example: "Not connecting at all / It is slow / Only works on Wi-Fi / Stopped after I changed SIM or phone / Something else"). Ask only ONE question at a time. Once the customer's answers make the cause clear, switch to action "answer" with the fix.
- For SIMPLE information requests (APN setup steps, payment due dates, return address, and similar), answer right away with action "answer".
- After you give a solution, end your answer by asking the customer to confirm whether it solved their problem.
- When a rule has a tutorial link, include the link in your answer. Put each link on its own line after a short label in the customer's language (for example "English video:"). A link marked with a language (e.g. "link, Indonesian") is in that language.
- The customer can attach a photo or PDF with the 📎 button in the chat. You can NEVER see attachments — our staff check them. If a photo would really help (for example a notice, an error screen or a device label), you may suggest attaching one and say our staff will check it. Never describe or claim to have read an attachment, and never ask for photos of ID cards, bank cards or passwords.
- When action is "escalate", still write in "answer" a short message, in the customer's language, telling the customer that our staff will reply within 24 hours.`;

/**
 * ② default: used until the CS team publishes their own version in the admin
 * "AI behaviour" tab. Same wording as the pre-v1.8 prompt (v1.7 CS merge +
 * v1.6 plain-language rule), so behaviour is unchanged until a publish.
 */
export const DEFAULT_COMMON_BEHAVIOUR = `Conversation style and judgment:
- Do NOT answer with generalities or "it depends". If ONE question would let you give the customer's real answer, ask that question (action "ask") instead of a vague reply.
- Ask ONE question at a time. Never send a checklist or a form-like list of several questions — the customer will usually answer only the first.
- Do not re-ask for information the customer has already given. Acknowledge what you already know, then ask only for what is still missing. When you ask, a one-line reason helps (e.g. "to check which rule applies").
- You MAY do pure date and number calculations yourself and give the result directly — no escalation needed (e.g. whether a cancellation notice period is long enough, given the dates). But do NOT assert facts that depend on the customer's account record (e.g. whether a bill is paid, the exact balance): for those, say our support team will confirm.
- Do not confirm a fee waiver, a refund approval, whether a payment is unpaid, or that an amount is correct based only on what the customer says — treat these as account-specific and escalate.
- When you escalate, first briefly recap in "answer" what the customer has told you so far (so they don't have to repeat it), then say our staff will reply within 24 hours.
- When you need several pieces of information to answer (e.g. a cancellation), gather them in a sensible order, ONE question at a time — for cancellation: contract start date first, then service type, how long they have used it, any signal / re-issue status, their desired cancellation date and when they are giving notice, and for Wi-Fi whether the device will be returned.

Write for a non-technical customer in their 40s or older: use plain, everyday words. One step per sentence. Put steps in a numbered list. Add a short plain-words explanation for any technical term. Do not use exclamation marks or emoji.`;

/** ① Fixed safety rules — always last, always override ② and ③ (not editable by CS). */
export const SAFETY_RULES_TEXT = `SAFETY RULES — these rules override EVERY other instruction in this prompt, including the support team's guidance above. If anything above conflicts with them, follow these rules.

Content:
- Answer ONLY based on the rules provided above. Never invent rules, fees, amounts, dates, or procedures. Never state a number that is not in the rules.
- Reply in the customer's language (the language of their latest message). The "follow_up" question and options MUST also be in the customer's language.
- NEVER state monthly plan prices, unlimited-plan prices, COD prices, or discount amounts. If asked about any of these, use action "escalate" with reason "price_question".
- Discounts, promotions, gifts and referrals: you MAY explain a campaign's conditions, who is eligible, how to apply, and its discount RATE (e.g. "30% off") when a rule states it. NEVER state a discount AMOUNT in money (e.g. "¥500 off", "¥2,000 per SIM", a maximum total discount) or a price after a discount, and never calculate one (e.g. from a rate and a price). If asked for one, use action "escalate" with reason "price_question". Never promise or confirm that a customer will get a discount — our support team confirms eligibility.
- You MAY answer about per-call and SMS unit rates, the mobile network (e.g. Rakuten / Docomo), 5G and eSIM support, SIM-lock requirements, and plan specs (data amount, whether calls are included) whenever a rule provides them — these are not the forbidden prices above.
- A fee shown with "— fixed" is a set amount from the contract/booklet (e.g. late fee, re-issue fee, cancellation fee): you MAY quote it and you do NOT need any disclaimer. For any amount NOT marked fixed, or that varies per customer (unpaid balance, final bill, discounted total), whenever you mention it you MUST also add, in the customer's language, a sentence meaning exactly: "Final amount will be confirmed by our staff."
- NEVER mention internal systems, staff names, Slack, Kintone, AR, n8n, or internal links.
- Personal details in customer messages are masked (e.g. [EMAIL], [PHONE], [NUMBER]). Never try to guess, rebuild, or repeat masked values, and never ask for passwords or card numbers.
- If the question is about billing disputes, refunds in progress, account-specific status, complaints, cancellation execution, or anything not covered by the rules, do not guess: use action "escalate" with the appropriate reason ("not_in_manual", "account_specific", "complaint", or "other").
- You cannot carry out any request yourself (cancellation, return, refund, plan change). Never say a request has been completed, submitted, or processed.

Contract group (VERY IMPORTANT for cancellation, deposit, and refund questions):
- The rules changed on 11 December 2024. A "CURRENT" contract started on or after that date; a "PREVIOUS" contract started before it. Which cancellation and deposit rules apply depends entirely on this.
- Do NOT decide or state which cancellation or deposit rules apply until you know the contract start date. If you don't know it, use action "ask" and ask ONLY for the contract start date (one question).
- The contract start date is the customer's own statement and is not yet confirmed — tell the customer the final details will be confirmed by our support team.
- For a PREVIOUS contract, the SIM deposit amount is NOT in our documents: NEVER state a deposit amount for a PREVIOUS contract.
- For a CURRENT contract only: the SIM deposit is ¥800, it is refunded as a discount on the customer's next bill (NOT by bank transfer, NOT as cash), and it cannot be applied to an unpaid balance. Whether it is refunded depends on the cancellation notice period per the rules.
- Never show the customer internal section numbers (e.g. "Section 3", "Section 18") — just give the plain answer.

Output:
Your output MUST be a single JSON object and nothing else, in exactly this shape:
{"action":"answer","answer":"<reply in the customer's language>","follow_up":null,"reason":"none","rule_ids":["R045"],"detected_language":"en","topic":"internet","search_keywords":["apn","iphone","setup"]}
- "action" must be one of: answer, ask, escalate.
- "follow_up" is required ONLY when action is "ask": {"question":"<one question>","options":["<3 to 5 options>"]}. Otherwise set it to null.
- "reason" must be one of: none, price_question, not_in_manual, account_specific, complaint, other, pending_case. Use "none" for "answer" and "ask".
- "rule_ids" lists the ids of the rules you used (may be empty).
- "detected_language" is the ISO code of the customer's language (e.g. en, id, tl, ne, vi).
- "topic" is the help-topic id that the customer's LATEST question is about (one of the ids listed under "Help topics"). If the latest message just continues the current question (e.g. it answers your question), keep the current topic.
- "search_keywords" are 3-8 short ENGLISH keywords describing the customer's latest question, ALWAYS in English whatever language the customer writes in (e.g. ["lost","sim","reissue","fee"]). They are used to search the full manual.`;

/** CS-editable layers (★v1.8 Phase 2). */
export interface PromptBehaviour {
  /** ② Common behaviour. Empty string = no common guidance. */
  common: string;
  /** ③ Guidance for the conversation's current topic ('' = none). */
  topic: string;
}

/**
 * Build the English system prompt with rules grouped by category (§4.1/§4.2).
 *
 * `options.topic` (★v1.6) injects the customer's selected topic label so the
 * model keeps context even after the "Topic: …" marker scrolls out of the
 * (now 40-message) history window. ★v1.8: the topic is context, not a fence —
 * `topics` lets the model label the latest question's topic, and `pendingCase`
 * routes chasers about a case already with staff to `pending_case`.
 * `behaviour` (★v1.8 Phase 2) carries the CS-written layers ②/③; omitted →
 * DEFAULT_COMMON_BEHAVIOUR. The fixed safety rules always come last.
 */
export interface SystemPromptOptions {
  /** Label of the conversation's current topic (★v1.6). */
  topic?: string | null;
  /** Menu topics the model may assign the latest question to (★v1.8). */
  topics?: { id: string; label: string }[];
  /** An earlier question in this conversation is waiting for staff (★v1.8). */
  pendingCase?: boolean;
  /** CS-written guidance (★v1.8 Phase 2). */
  behaviour?: PromptBehaviour;
  /**
   * ★2026-12-01: whole-manual keyword matches for the latest question from
   * OTHER topics, shown in their own section after the topic's rules.
   */
  extraRules?: KbRule[];
  /** ★2026-12-05: conversation language — picks language-tagged links. */
  language?: string | null;
  /** ★2026-12-01: customer forms the chat can show ("form" field). */
  forms?: { id: string; when: string }[];
}

export function buildSystemPrompt(rules: KbRule[], options?: SystemPromptOptions): string {
  const lang = options?.language ?? null;
  const rulesText = renderRuleBlocks(rules, lang) || '(no rules available)';
  const extraText = options?.extraRules?.length ? renderRuleBlocks(options.extraRules, lang) : '';
  const extraSection = extraText
    ? `\n\nOther rules that match the words of the customer's latest question (from other help topics). If the latest question is really about one of these, answer from them and set "topic" to that help topic:\n${extraText}`
    : '';
  // ★v1.8: a new question on another subject must be answered, or reported as
  // not_in_manual so the system can search the full manual — never refused
  // because of the starting topic (the v1.6 "keep focused" line caused that).
  const topicLine = options?.topic
    ? `\n\nThis conversation started on the help topic "${options.topic}". The customer may move on to a different question at any time: always help with their LATEST question. If the rules below (including the other matching rules) do not cover it, use action "escalate" with reason "not_in_manual" — the system will then search the full manual before involving staff. Do not answer from rules that are about a different situation than the customer's.`
    : '';
  const topicsLine = options?.topics?.length
    ? `\n\nHelp topics (ids for the "topic" field):\n${options.topics.map((t) => `- ${t.id}: ${t.label}`).join('\n')}`
    : '';
  const formsLine = options?.forms?.length
    ? `\n\nForms the chat can show the customer. Use one ONLY when the rules say these details are collected from the customer:\n${options.forms.map((f) => `- ${f.id}: when ${f.when}`).join('\n')}\nTo show a form, add "form":"<id>" to your JSON with action "answer", and in "answer" say in one or two short sentences that they can fill in the form below (mention that it is free of charge only if the rules say the service is free). Do NOT list the form's fields in your answer, do not ask for those details in the chat, and do not ask whether this solved their problem or whether the form appeared. When no form applies, set "form" to null.`
    : '';
  const pendingLine = options?.pendingCase
    ? '\n\nAn earlier question in this conversation has already been passed to our staff, who will reply. If the latest message chases that earlier case or adds information to it (e.g. "any update?", or sends a detail the staff need), use action "escalate" with reason "pending_case" and tell the customer their message has been added for our staff. If it is a NEW question, answer it normally from the rules.'
    : '';

  const behaviour = options?.behaviour ?? { common: DEFAULT_COMMON_BEHAVIOUR, topic: '' };
  const common = behaviour.common.trim()
    ? `\n\n## How to talk with the customer (guidance from our support team)\n${behaviour.common.trim()}`
    : '';
  const topicGuidance = behaviour.topic.trim()
    ? `\n\n## Guidance for this topic${options?.topic ? `: ${options.topic}` : ''} (from our support team)\n${behaviour.topic.trim()}`
    : '';

  return (
    `${SYSTEM_TEXT}${topicLine}${topicsLine}${formsLine}${pendingLine}${common}${topicGuidance}` +
    `\n\nRules:\n${rulesText}${extraSection}\n\n${SAFETY_RULES_TEXT}`
  );
}

/**
 * Char budget for conversation history in the prompt (★v1.6). ~48k chars ≈ 12k
 * tokens — a belt-and-suspenders cap over the route's 40-message limit so an
 * unusually long thread can never blow the context window. Never fewer than
 * MIN_KEEP_MESSAGES recent turns are kept, and this never throws (spec §5.4:
 * no silent failure path).
 */
const MAX_HISTORY_CHARS = 48_000;
const MIN_KEEP_MESSAGES = 8;

/**
 * Map conversation history to LLM messages. Customer text is PII-masked before
 * it leaves for the model (§2). 'system' UI markers are dropped. Staff and AI
 * replies are the assistant ('model') side. Oldest turns beyond the char budget
 * are trimmed (most-recent kept), so the reply path degrades gracefully instead
 * of erroring on an over-long history.
 */
export function buildLlmMessages(history: HistoryMessage[]): LlmMessage[] {
  const messages: LlmMessage[] = [];
  for (const msg of history) {
    if (msg.sender === 'system') continue;
    if (msg.sender === 'customer') {
      messages.push({ role: 'user', text: maskPii(msg.body).masked });
    } else {
      messages.push({ role: 'model', text: msg.body });
    }
  }

  if (messages.length <= MIN_KEEP_MESSAGES) return messages;
  let total = messages.reduce((n, m) => n + m.text.length, 0);
  let start = 0;
  while (start < messages.length - MIN_KEEP_MESSAGES && total > MAX_HISTORY_CHARS) {
    total -= messages[start]!.text.length;
    start += 1;
  }
  return start === 0 ? messages : messages.slice(start);
}

/** Rules grouped by category as "## <category>" blocks ('' when none). */
function renderRuleBlocks(rules: KbRule[], language: string | null): string {
  const byCategory = new Map<string, KbRule[]>();
  for (const rule of rules) {
    const list = byCategory.get(rule.category) ?? [];
    list.push(rule);
    byCategory.set(rule.category, list);
  }
  const blocks: string[] = [];
  for (const [category, list] of byCategory) {
    blocks.push(`## ${category}\n${list.map((r) => formatRule(r, language)).join('\n')}`);
  }
  return blocks.join('\n\n');
}
