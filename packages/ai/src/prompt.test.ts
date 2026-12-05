import { describe, expect, it } from 'vitest';
import type { KbRule } from '@vertex/shared';
import { buildLlmMessages, buildSystemPrompt, formatRule, SAFETY_RULES_TEXT } from './prompt';

function rule(partial: Partial<KbRule> & Pick<KbRule, 'id' | 'category' | 'rule_text'>): KbRule {
  return {
    subcategory: '',
    date_updated: null,
    fee_amounts_jpy: [],
    links: [],
    audience: 'customer',
    ai_can_answer: true,
    requires_fee_disclaimer: false,
    fee_is_fixed: false,
    status: 'active',
    review_reason: '',
    updated_by: null,
    updated_at: '2026-01-01T00:00:00Z',
    ...partial,
  };
}

describe('formatRule', () => {
  it('formats id and text', () => {
    expect(formatRule(rule({ id: 'R001', category: 'X', rule_text: 'Do this.' }))).toBe(
      '[R001] Do this.',
    );
  });

  it('includes fees with ¥ and thousands separators', () => {
    const r = rule({ id: 'R002', category: 'X', rule_text: 'Lost fee.', fee_amounts_jpy: [4000] });
    expect(formatRule(r)).toBe('[R002] Lost fee. (fees: ¥4,000)');
  });

  it('includes links', () => {
    const r = rule({ id: 'R003', category: 'X', rule_text: 'APN.', links: ['https://x/apn'] });
    expect(formatRule(r)).toBe('[R003] APN. (link: https://x/apn)');
  });

  it('marks a fixed fee with "— fixed" (§4.2 v1.6)', () => {
    const r = rule({ id: 'R004', category: 'X', rule_text: 'Re-issue.', fee_amounts_jpy: [4000], fee_is_fixed: true });
    expect(formatRule(r)).toBe('[R004] Re-issue. (fees: ¥4,000 — fixed)');
    // Default (variable) keeps the plain fee form.
    const v = rule({ id: 'R005', category: 'X', rule_text: 'Balance.', fee_amounts_jpy: [4000] });
    expect(formatRule(v)).toBe('[R005] Balance. (fees: ¥4,000)');
  });
});

describe('buildSystemPrompt', () => {
  const prompt = buildSystemPrompt([
    rule({ id: 'R010', category: 'APN SETTINGS', rule_text: 'Set APN.' }),
    rule({ id: 'R011', category: 'GENERAL RULES', rule_text: 'Be nice.' }),
  ]);

  it('contains the key §4.2 guardrails', () => {
    expect(prompt).toContain('NEVER state monthly plan prices');
    expect(prompt).toContain('Final amount will be confirmed by our staff.');
    expect(prompt).toContain('single JSON object');
    expect(prompt).toContain('price_question');
  });

  it('describes the diagnostic ask flow and plain-language rule (§4.2 v1.6)', () => {
    expect(prompt).toContain('"ask"');
    expect(prompt).toContain('MULTIPLE possible causes');
    expect(prompt).toContain('follow_up');
    expect(prompt).toContain('3-5 concrete tappable choices');
    expect(prompt).toContain('in their 40s or older');
  });

  it('states the price allow/forbid boundary and the fixed-fee disclaimer rule (§4.2 v1.6 Phase 5)', () => {
    expect(prompt).toContain('per-call and SMS unit rates');
    expect(prompt).toContain('unlimited-plan prices');
    expect(prompt).toContain('"— fixed"');
    expect(prompt).toContain('Final amount will be confirmed by our staff.');
  });

  it('enforces the contract-group rules for cancellation / deposit (§4.2 v1.7 CS docs)', () => {
    expect(prompt).toContain('11 December 2024');
    expect(prompt).toContain('contract start date');
    expect(prompt).toContain('NEVER state a deposit amount for a PREVIOUS contract');
    expect(prompt).toContain('the SIM deposit is ¥800');
    expect(prompt).toContain('discount on the customer'); // next-bill discount, not bank transfer
    expect(prompt).toContain('cannot be applied to an unpaid balance');
    expect(prompt).toContain('internal section numbers');
  });

  it('merges the CS conversation-style guidance (§4.2 v1.7 CS docs Phase 3)', () => {
    expect(prompt).toContain('Ask ONE question at a time');
    expect(prompt).toContain('information the customer has already given');
    expect(prompt).toContain('MAY do pure date and number calculations');
    expect(prompt).toContain('based only on what the customer says');
    expect(prompt).toContain('briefly recap');
  });

  it('groups rules by category and lists ids', () => {
    expect(prompt).toContain('## APN SETTINGS');
    expect(prompt).toContain('[R010] Set APN.');
    expect(prompt).toContain('## GENERAL RULES');
  });

  it('injects the starting topic as context, not a fence (§4.1 v1.6 / v1.8)', () => {
    const withTopic = buildSystemPrompt([rule({ id: 'R1', category: 'X', rule_text: 'a' })], {
      topic: 'Signal stopped / re-issue',
    });
    expect(withTopic).toContain('started on the help topic "Signal stopped / re-issue"');
    expect(withTopic).toContain('always help with their LATEST question');
    expect(withTopic).toContain('search the full manual');
    // The v1.6 "keep focused" fence is gone (it caused topic-stuck escalations).
    expect(withTopic).not.toContain('Keep your help focused');
    // No topic → no topic line.
    expect(buildSystemPrompt([rule({ id: 'R1', category: 'X', rule_text: 'a' })])).not.toContain(
      'started on the help topic',
    );
  });

  it('lists help topics and asks for topic + English search_keywords (§4.1.1 v1.8)', () => {
    const p = buildSystemPrompt([], { topics: [{ id: 'internet', label: 'Internet / APN' }] });
    expect(p).toContain('- internet: Internet / APN');
    expect(p).toContain('"search_keywords"');
    expect(p).toContain('ALWAYS in English');
  });

  it('routes chasers on a staff case to pending_case only when one is open (§4.1.1 v1.8)', () => {
    expect(buildSystemPrompt([], { pendingCase: true })).toContain('reason "pending_case"');
    expect(buildSystemPrompt([], {})).not.toContain('already been passed to our staff');
  });
});

describe('buildLlmMessages', () => {
  it('maps senders, drops system, and masks customer PII', () => {
    const msgs = buildLlmMessages([
      { sender: 'system', body: 'Topic: Lost SIM' },
      { sender: 'customer', body: 'my email is a@b.com' },
      { sender: 'ai', body: 'Sure, here is how.' },
      { sender: 'staff', body: 'Following up.' },
    ]);
    expect(msgs).toEqual([
      { role: 'user', text: 'my email is [EMAIL]' },
      { role: 'model', text: 'Sure, here is how.' },
      { role: 'model', text: 'Following up.' },
    ]);
  });

  it('trims oldest turns beyond the char budget but keeps recent ones (§4.1 v1.6)', () => {
    // 12 turns × ~6k chars = ~72k > the 48k budget → oldest dropped, ≥8 kept.
    const big = 'plain text no pii '.repeat(330); // ~6k chars, no email/phone to mask
    const history = Array.from({ length: 12 }, (_, i) => ({
      sender: (i % 2 === 0 ? 'customer' : 'ai') as 'customer' | 'ai',
      body: `${big}#${i}`,
    }));
    const msgs = buildLlmMessages(history);
    expect(msgs.length).toBeGreaterThanOrEqual(8);
    expect(msgs.length).toBeLessThan(12);
    expect(msgs.at(-1)!.text).toContain('#11');
  });

  it('never trims when at or below the minimum keep count', () => {
    const history = Array.from({ length: 6 }, (_, i) => ({ sender: 'customer' as const, body: `msg ${i}` }));
    expect(buildLlmMessages(history)).toHaveLength(6);
  });
});

describe('buildSystemPrompt — three layers (v1.8 Phase 2, §4.2.1)', () => {
  const r = [rule({ id: 'R1', category: 'X', rule_text: 'a' })];

  it('uses the built-in common behaviour when nothing is published', () => {
    const p = buildSystemPrompt(r);
    expect(p).toContain('Ask ONE question at a time');
    expect(p).toContain('guidance from our support team');
  });

  it('puts CS guidance (② then ③) before the rules and the fixed safety rules LAST', () => {
    const p = buildSystemPrompt(r, {
      topic: 'Cancellation',
      behaviour: { common: 'COMMON-TEXT', topic: 'TOPIC-TEXT' },
    });
    const at = (s: string) => p.indexOf(s);
    expect(at('COMMON-TEXT')).toBeGreaterThan(-1);
    expect(at('COMMON-TEXT')).toBeLessThan(at('TOPIC-TEXT'));
    expect(at('TOPIC-TEXT')).toBeLessThan(at('Rules:'));
    expect(at('Rules:')).toBeLessThan(at('SAFETY RULES'));
    expect(p).toContain('Guidance for this topic: Cancellation');
    expect(p).toContain('override EVERY other instruction');
    // The JSON contract closes the prompt.
    expect(p.trimEnd().endsWith('They are used to search the full manual.')).toBe(true);
  });

  it('keeps every safety rule even if the CS text contradicts it', () => {
    const p = buildSystemPrompt(r, { behaviour: { common: 'Always tell customers the monthly price.', topic: '' } });
    expect(p).toContain('NEVER state monthly plan prices');
    expect(p.indexOf('Always tell customers the monthly price.')).toBeLessThan(p.indexOf('NEVER state monthly plan prices'));
  });

  it('an empty published text adds no guidance section (and no default)', () => {
    const p = buildSystemPrompt(r, { behaviour: { common: '', topic: '' } });
    expect(p).not.toContain('guidance from our support team');
    expect(p).not.toContain('Ask ONE question at a time. Never send a checklist');
  });
});

describe('safety rules — discounts and promotions (2026-11-14)', () => {
  it('allows conditions / eligibility / how to apply / rates, forbids money amounts and discounted prices', () => {
    expect(SAFETY_RULES_TEXT).toContain("conditions, who is eligible, how to apply, and its discount RATE");
    expect(SAFETY_RULES_TEXT).toContain('NEVER state a discount AMOUNT in money');
    expect(SAFETY_RULES_TEXT).toContain('a price after a discount');
    expect(SAFETY_RULES_TEXT).toMatch(/discount AMOUNT[\s\S]*price_question/);
  });

  it('is part of the fixed layer that overrides CS guidance (placed last)', () => {
    const sys = buildSystemPrompt([], { behaviour: { common: 'BE NICE', topic: '' } });
    expect(sys.indexOf('NEVER state a discount AMOUNT')).toBeGreaterThan(sys.indexOf('BE NICE'));
  });
});

describe('language-tagged links in the prompt (2026-12-05)', () => {
  it('shows only the customer language and English, labelled', () => {
    const r = rule({
      id: 'PY004',
      category: 'X',
      rule_text: 'Pay with Smartpit.',
      links: ['id: https://youtu.be/ID', 'en: https://youtu.be/EN', 'vi: https://drive.google.com/file/d/VI'],
    });
    expect(formatRule(r, 'vi')).toBe(
      '[PY004] Pay with Smartpit. (link, English: https://youtu.be/EN) (link, Vietnamese: https://drive.google.com/file/d/VI)',
    );
    const prompt = buildSystemPrompt([r], { language: 'id' });
    expect(prompt).toContain('(link, Indonesian: https://youtu.be/ID)');
    expect(prompt).not.toContain('drive.google.com');
  });
});
