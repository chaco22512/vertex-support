import { z } from 'zod';
import { ESCALATION_REASONS } from '@vertex/ai';
import { STAFF_PAGES, isStaffPageKey, isValidRuleLink } from '@vertex/shared';

/** A rule link: a URL, optionally "xx: URL" for one chat language (★2026-12-05). */
const ruleLink = z.string().max(2000).refine(isValidRuleLink, 'Use a link, or a language code and a link, e.g. id: https://…');

export const createConversationSchema = z.object({
  language: z.string().min(2).max(8).optional(),
  source_tag: z.string().max(64).optional(),
  topic_category: z.string().max(64).optional(),
});

/** POST /api/conversations/:token/topic (★v1.8 "Ask another question"). */
export const changeTopicSchema = z.object({
  topic_category: z.string().min(1).max(64),
});

export const postMessageSchema = z.object({
  body: z.string().trim().min(1).max(4000),
});

const reasonSchema = z.enum(ESCALATION_REASONS);

/** Pre-escalation intake (§6.2, v1.6). All optional; unknown keys are stripped. */
export const intakeSchema = z.object({
  customer_number: z.string().trim().max(64).optional(),
  smartpit: z.string().trim().max(64).optional(),
  registered_phone: z.string().trim().max(32).optional(),
  sim_iccid: z.string().trim().max(40).optional(),
  device_model: z.string().trim().max(120).optional(),
  tried_already: z.string().trim().max(1000).optional(),
  gmo: z.string().trim().max(64).optional(),
  payment_method: z.enum(['smartpit', 'gmo', 'stripe', 'unknown']).optional(),
  payment_number: z.string().trim().max(120).optional(),
});

export const contactSchema = z
  .object({
    name: z.string().trim().max(120).optional(),
    email: z.string().email().max(320).optional(),
    whatsapp: z.string().min(3).max(32).optional(),
    reason: reasonSchema.optional(),
    intake: intakeSchema.optional(),
  })
  .refine((v) => Boolean(v.email) || Boolean(v.whatsapp), {
    message: 'email or whatsapp is required',
  });

export const feedbackSchema = z.object({
  type: z.enum(['solved', 'still_need_help']),
  reason: reasonSchema.optional(),
});

// --- admin (§7) ---
export const patchConversationSchema = z
  .object({
    status: z.enum(['ai_handling', 'escalated', 'staff_replied', 'resolved', 'closed']).optional(),
    assigned_staff: z.string().uuid().nullable().optional(),
  })
  .refine((v) => v.status !== undefined || v.assigned_staff !== undefined, {
    message: 'nothing to update',
  });

export const replySchema = z.object({ body: z.string().trim().min(1).max(4000) });
export const translateSchema = z.object({ text: z.string().trim().min(1).max(4000) });
export const draftBodySchema = z.object({ body: z.string().max(4000) });

const feeArray = z.array(z.number().int().nonnegative()).max(20);
export const createRuleSchema = z.object({
  category: z.string().min(1).max(120),
  subcategory: z.string().max(120).optional(),
  rule_text: z.string().min(1).max(4000),
  fee_amounts_jpy: feeArray.optional(),
  links: z.array(ruleLink).max(20).optional(),
  audience: z.enum(['customer', 'internal']),
  ai_can_answer: z.boolean(),
  requires_fee_disclaimer: z.boolean().optional(),
  fee_is_fixed: z.boolean().optional(),
  status: z.enum(['active', 'pending_review', 'disabled', 'archived']).optional(),
});
export const updateRuleSchema = z.object({
  category: z.string().min(1).max(120).optional(),
  subcategory: z.string().max(120).optional(),
  rule_text: z.string().min(1).max(4000).optional(),
  fee_amounts_jpy: feeArray.optional(),
  links: z.array(ruleLink).max(20).optional(),
  audience: z.enum(['customer', 'internal']).optional(),
  ai_can_answer: z.boolean().optional(),
  requires_fee_disclaimer: z.boolean().optional(),
  fee_is_fixed: z.boolean().optional(),
  status: z.enum(['active', 'pending_review', 'disabled', 'archived']).optional(),
  review_reason: z.string().max(400).optional(),
});
export const approveRulesSchema = z.object({ ids: z.array(z.string()).min(1).max(100) });

// --- CSV import (§7.4 v1.7) ---
export const importCsvSchema = z.object({
  csv: z.string().min(1).max(8_000_000),
  /** ★v1.8: "replace" = Replace all (rules missing from the sheet are archived). */
  mode: z.enum(['update', 'replace']).default('update'),
  /** ★v1.8: Replace all must be confirmed by typing REPLACE. */
  confirm: z.string().optional(),
});

/**
 * POST /api/admin/rules/disable-view (★v1.8): the exact rule ids shown in the
 * admin's current filtered view, plus a human description of that filter for
 * the change history / Slack notice.
 */
export const disableViewSchema = z.object({
  ids: z.array(z.string().min(1).max(64)).min(1).max(10_000),
  description: z.string().max(300).default(''),
});
export const undoImportSchema = z.object({ snapshot_id: z.string().uuid().optional() });
export const splitRuleSchema = z.object({
  customer_text: z.string().min(1).max(4000),
  internal_text: z.string().min(1).max(4000),
});

/** ★2026-12-01: pages a staff member may open (known keys only, no duplicates). */
const staffPages = z
  .array(z.string().refine(isStaffPageKey, 'unknown page'))
  .max(STAFF_PAGES.length)
  .transform((v) => [...new Set(v)]);
export const createStaffSchema = z.object({
  name: z.string().min(1).max(120),
  email: z.string().email().max(320),
  role: z.enum(['admin', 'staff']).optional(),
  languages: z.array(z.string().min(2).max(8)).optional(),
  channels: z.array(z.enum(['webchat', 'whatsapp', 'line', 'messenger'])).optional(),
  slack_member_id: z.string().max(64).optional(),
  pages: staffPages.optional(),
});
export const updateStaffSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  role: z.enum(['admin', 'staff']).optional(),
  languages: z.array(z.string().min(2).max(8)).optional(),
  channels: z.array(z.enum(['webchat', 'whatsapp', 'line', 'messenger'])).optional(),
  slack_member_id: z.string().max(64).optional(),
  is_active: z.boolean().optional(),
  pages: staffPages.optional(),
});

// --- AI behaviour (★v1.8 Phase 2, §7.8) ---
const behaviourText = z.string().max(12_000);
export const saveBehaviourSchema = z.object({
  common_behaviour: behaviourText,
  topic_instructions: z.record(z.string().min(1).max(64), behaviourText),
  note: z.string().max(300).default(''),
  based_on: z.number().int().positive().optional(),
});
export const tryBehaviourSchema = z.object({
  question: z.string().min(1).max(1000),
  topic: z.string().min(1).max(64),
  common_behaviour: behaviourText,
  topic_text: behaviourText.default(''),
  /** ★2026-12-01: every topic's text in the editor (used when the bot moves to another topic). */
  topic_texts: z.record(z.string(), behaviourText).optional(),
  /** ★2026-12-01: earlier turns of this sandbox chat (tapping an option continues it). */
  history: z
    .array(z.object({ sender: z.enum(['customer', 'ai']), body: z.string().max(4000) }))
    .max(20)
    .default([]),
});

// --- Archive all / delete archived (★v1.8, owner decision 2026-10-31) ---
export const archiveAllSchema = z.object({
  confirm: z.literal('ARCHIVE'),
  /** The count the admin saw; must still match. */
  confirm_count: z.number().int().min(0),
});
/** ★2026-12-01 ③ customer form submission (fields checked against the form definition). */
export const formSubmitSchema = z.object({
  form: z.string().min(1).max(40),
  values: z.record(z.string().max(40), z.string().max(1000)),
});
/** ★2026-12-01 ② Inbox Clear out (admin). */
export const clearOutSchema = z.discriminatedUnion('scope', [
  z.object({
    scope: z.literal('selected'),
    ids: z.array(z.string().uuid()).min(1).max(500),
    confirm: z.literal('DELETE'),
    confirm_count: z.number().int().min(1),
  }),
  z.object({
    scope: z.literal('all'),
    confirm: z.literal('DELETE'),
    confirm_count: z.number().int().min(1),
  }),
]);
/** ★2026-12-01 ④ chat switches (admin). */
export const chatSettingsSchema = z.object({ reset_on_reload: z.boolean() });
export const deleteArchivedSchema = z.object({
  confirm: z.literal('DELETE'),
  confirm_count: z.number().int().min(1),
});

// --- Topic codes (★2026-11-07) / select-and-act bulk status (★2026-11-07) ---
export const topicCodeSchema = z.object({
  label: z.string().trim().max(80).default(''),
  topics: z.array(z.string().min(1).max(64)).max(20),
});
export const bulkStatusSchema = z.object({
  ids: z.array(z.string().min(1).max(64)).min(1).max(5000),
  status: z.enum(['active', 'disabled', 'archived']),
  /** What the admin selected, for the backup note / Slack (e.g. "12 selected in: Topic=Deposit"). */
  description: z.string().max(200).default(''),
});
