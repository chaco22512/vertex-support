import type { EscalationReason, IntakeInfo } from '@vertex/shared';
import type { Deps } from '../types';
import { buildEscalationMessage, buildFollowUpMessage } from './slackMessage';
import { buildStaffReplyEmail } from './emailTemplates';

/** Whole hours until an ISO deadline, as a Slack label like "24h" (min "0h"). */
function hoursLabel(iso: string): string {
  const ms = new Date(iso).getTime() - Date.now();
  return `${Math.max(0, Math.round(ms / 3_600_000))}h`;
}

export interface EscalationNotice {
  conversationId: string;
  reason: EscalationReason;
  replyDueAt: string;
  language: string;
  channel: string;
  sourceTag: string;
  /** Slack member id of the assignee, or null when unassigned. */
  assigneeSlackId: string | null;
  /** Pre-escalation intake details, if any (§6.2, v1.6). */
  intake?: IntakeInfo;
  /** ★v1.8: follow-up in an open case — quote this (latest) question instead of the first. */
  followUpQuestion?: string;
  /** ★2026-12-01: quote this instead of the first customer message (e.g. a form notice). */
  questionText?: string;
}

/** Slack notification on escalation (§8). Never throws (sendSlack swallows). */
export async function notifyEscalation(deps: Deps, notice: EscalationNotice): Promise<void> {
  const { data } = await deps.db
    .from('messages')
    .select('sender,body,form')
    .eq('conversation_id', notice.conversationId)
    .eq('sender', 'customer')
    .order('id', { ascending: true })
    .limit(5);
  // ★2026-12-01 ③: a form's personal details are never quoted in Slack.
  const first = ((data ?? []) as { body: string; form?: unknown }[]).find((m) => !m.form)?.body ?? '';
  const question = notice.followUpQuestion ?? notice.questionText ?? first;

  const build = notice.followUpQuestion !== undefined ? buildFollowUpMessage : buildEscalationMessage;
  const text = build(
    {
      channel: notice.channel,
      sourceTag: notice.sourceTag,
      language: notice.language,
      question,
      reason: notice.reason,
      assigneeSlackId: notice.assigneeSlackId,
      conversationId: notice.conversationId,
      adminUrl: deps.adminOrigin,
      intake: notice.intake,
    },
    hoursLabel(notice.replyDueAt),
  );
  await deps.sendSlack(text);
}

export interface StaffReplyNotice {
  conversationId: string;
  contactEmail: string;
  language: string;
  sessionToken: string;
}

/** Customer email on staff reply (§8). Never throws (sendEmail swallows). */
export async function notifyStaffReply(deps: Deps, notice: StaffReplyNotice): Promise<void> {
  const chatUrl = `${deps.chatOrigin.replace(/\/$/, '')}/?t=${notice.sessionToken}`;
  const logoUrl = `${deps.adminOrigin.replace(/\/$/, '')}/logo-horizontal.webp`;
  const { subject, html } = buildStaffReplyEmail(notice.language, { chatUrl, logoUrl });
  await deps.sendEmail({ to: notice.contactEmail, subject, html });
}
