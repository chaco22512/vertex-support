import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { ConvStatus, IntakeInfo, KbRule, Staff } from '@vertex/shared';
import { api, type ConversationDetail, type DetailMessage } from '../lib/api';
import { languageName, topicLabel } from '../lib/categories';
import { contactLine, customerLabel } from '../lib/customer';
import { clock, dayLabel, startsNewDay } from '../lib/time';
import { templatesFor } from '../lib/templates';
import { markSeen } from '../lib/seen';
import { useAuth } from '../lib/auth';
import { useToast } from '../components/Toast';
import { StatusBadge } from '../components/StatusBadge';
import { ErrorState } from '../components/states';
import { RuleDialog } from '../components/RuleDialog';
import { AiDiagPanel } from '../components/AiDiagPanel';

type Load = 'loading' | 'ready' | 'error';

export function Conversation() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { staff } = useAuth();
  const isAdmin = staff?.role === 'admin';

  const [detail, setDetail] = useState<ConversationDetail | null>(null);
  const [load, setLoad] = useState<Load>('loading');

  const [reply, setReply] = useState('');
  const [translateOn, setTranslateOn] = useState(false);
  const [translations, setTranslations] = useState<Record<number, string>>({});
  const [drafting, setDrafting] = useState(false);
  const [sending, setSending] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [editingRule, setEditingRule] = useState<KbRule | null>(null);
  const rulesCache = useRef<Map<string, KbRule> | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const fetchDetail = useCallback(async () => {
    setLoad('loading');
    try {
      const d = await api.getConversation(id);
      setDetail(d);
      // Translations saved earlier cost nothing to show again.
      const saved = d.messages.filter((m) => m.translation_en);
      if (saved.length)
        setTranslations((prev) => ({
          ...Object.fromEntries(saved.map((m) => [m.id, m.translation_en!])),
          ...prev,
        }));
      setReply(d.draft);
      setLoad('ready');
      markSeen(id);
    } catch {
      setLoad('error');
    }
  }, [id]);

  useEffect(() => {
    void fetchDetail();
  }, [fetchDetail]);

  // Autosave the draft to reply_drafts every 3s after edits (§7.3). Skips the
  // initial hydrate so we don't immediately re-write the loaded draft.
  const lastSaved = useRef<string | null>(null);
  useEffect(() => {
    if (load !== 'ready') return;
    if (lastSaved.current === null) {
      lastSaved.current = reply;
      return;
    }
    if (reply === lastSaved.current) return;
    const t = setTimeout(() => {
      lastSaved.current = reply;
      void api.saveDraft(id, reply).catch(() => {});
    }, 3000);
    return () => clearTimeout(t);
  }, [reply, id, load]);

  const toggleTranslate = useCallback(async () => {
    const next = !translateOn;
    setTranslateOn(next);
    if (!next || !detail) return;
    const pending = detail.messages.filter(
      (m) => m.sender === 'customer' && !(m.id in translations),
    );
    if (pending.length === 0) return;
    // ★2026-11-07: one AI call for the whole conversation (saved server-side),
    // instead of one call per message — that burst used up the per-minute limit.
    try {
      const { translations: got } = await api.translateAll(id);
      const next: Record<number, string> = {};
      for (const m of pending) next[m.id] = got[m.id] ?? '(translation unavailable)';
      setTranslations((prev) => ({ ...prev, ...next }));
    } catch {
      setTranslations((prev) => ({
        ...prev,
        ...Object.fromEntries(
          pending.map((m) => [m.id, '(translation unavailable — try again in a minute)']),
        ),
      }));
    }
  }, [translateOn, detail, translations, id]);

  const openRule = useCallback(async (ruleId: string) => {
    if (!rulesCache.current) {
      const { rules } = await api.listRules();
      rulesCache.current = new Map(rules.map((r) => [r.id, r]));
    }
    const rule = rulesCache.current.get(ruleId);
    if (rule) setEditingRule(rule);
  }, []);

  function insertTemplate(text: string) {
    const el = textareaRef.current;
    const pos = el ? el.selectionStart : reply.length;
    setReply((r) => r.slice(0, pos) + text + r.slice(pos));
    setShowTemplates(false);
  }

  async function generateDraft() {
    setDrafting(true);
    try {
      const { draft } = await api.aiDraft(id);
      // Insert-only: never auto-send (Hard rule 4). Staff must edit + send.
      setReply((r) => (r.trim() ? `${r}\n\n${draft}` : draft));
    } catch {
      toast.show({ message: 'Could not generate a draft. Try again.' });
    } finally {
      setDrafting(false);
    }
  }

  async function send() {
    if (!reply.trim()) return;
    setSending(true);
    try {
      await api.reply(id, reply.trim());
      lastSaved.current = '';
      setReply('');
      await fetchDetail();
    } catch {
      toast.show({ message: 'Could not send. Please try again.' });
    } finally {
      setSending(false);
    }
  }

  const changeStatus = useCallback(
    async (status: ConvStatus) => {
      await api.patchConversation(id, { status });
      await fetchDetail();
    },
    [id, fetchDetail],
  );

  // Resolve: immediate, no confirm dialog, with a 5s Undo toast (§7.3).
  async function resolve() {
    const prev = detail?.conversation.status ?? 'escalated';
    await changeStatus('resolved');
    toast.show(
      {
        message: 'Marked resolved.',
        actionLabel: 'Undo',
        onAction: () => void changeStatus(prev),
      },
      5000,
    );
  }

  if (load === 'loading') {
    return (
      <>
        <div className="page-head">
          <h1>Conversation</h1>
        </div>
        <div className="skeleton" style={{ height: 300 }} />
      </>
    );
  }
  if (load === 'error' || !detail) {
    return <ErrorState onRetry={() => void fetchDetail()} />;
  }

  const { conversation, messages } = detail;

  return (
    <>
      <div className="page-head">
        <div className="row wrap" style={{ gap: 12 }}>
          <button className="btn btn-sm btn-ghost" onClick={() => navigate('/inbox')}>
            ← Inbox
          </button>
          <h1>{topicLabel(conversation.topic_category)}</h1>
          <StatusBadge status={conversation.status} />
          <span className="muted">
            {conversation.channel}
            {conversation.source_tag ? ` · ${conversation.source_tag}` : ''} ·{' '}
            {languageName(conversation.language)}
          </span>
        </div>
        <label className="row">
          <input type="checkbox" checked={translateOn} onChange={() => void toggleTranslate()} />
          Translate
        </label>
      </div>

      <div className="row wrap" style={{ gap: 8, marginBottom: 'var(--sp-4)' }}>
        <strong>{customerLabel(conversation)}</strong>
        {contactLine(conversation) ? (
          <span className="muted">· {contactLine(conversation)}</span>
        ) : (
          <span className="muted">· no contact left</span>
        )}
      </div>

      <IntakeSummary intake={conversation.intake_info} />

      <div className="detail-grid">
        <section className="thread" aria-label="Messages">
          {(() => {
            const now = Date.now();
            const visible = messages.filter((m) => !(m.sender === 'system' && !m.body));
            return visible.map((m, i) => {
              const prev = i > 0 ? visible[i - 1]!.created_at : null;
              const sep = startsNewDay(m.created_at, prev) ? dayLabel(m.created_at, now) : null;
              return (
                <Fragment key={m.id}>
                  {sep ? (
                    <div className="day-sep">
                      <span>{sep}</span>
                    </div>
                  ) : null}
                  <Message
                    m={m}
                    translation={translateOn ? translations[m.id] : undefined}
                    isAdmin={isAdmin}
                    onRule={openRule}
                  />
                </Fragment>
              );
            });
          })()}
        </section>

        <aside className="composer" aria-label="Reply">
          <div className="row wrap">
            <button className="btn btn-sm" onClick={() => void generateDraft()} disabled={drafting}>
              {drafting ? 'Drafting…' : 'AI draft'}
            </button>
            <div style={{ position: 'relative' }}>
              <button className="btn btn-sm" onClick={() => setShowTemplates((v) => !v)}>
                Templates
              </button>
              {showTemplates ? (
                <div
                  className="table-wrap"
                  style={{ position: 'absolute', zIndex: 10, marginTop: 4, minWidth: 180 }}
                >
                  {templatesFor(conversation.language).map((t) => (
                    <button
                      key={t.label}
                      className="btn btn-sm btn-ghost"
                      style={{ display: 'block', width: '100%', textAlign: 'left' }}
                      onClick={() => insertTemplate(t.text)}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          <textarea
            ref={textareaRef}
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            placeholder="Write a reply…"
            aria-label="Reply text"
          />
          <div className="autosave-note">Draft saves automatically every few seconds.</div>

          <div className="composer-actions">
            <button
              className="btn btn-primary"
              onClick={() => void send()}
              disabled={sending || !reply.trim()}
            >
              {sending ? 'Sending…' : 'Send'}
            </button>
          </div>

          <hr style={{ border: 'none', borderTop: '1px solid var(--line)', width: '100%' }} />
          <ReassignControl
            conversationId={id}
            currentStaffId={staff?.userId ?? null}
            assigned={conversation.assigned_staff}
            onChanged={() => void fetchDetail()}
          />
          <div className="composer-actions">
            <button className="btn btn-sm" onClick={() => void resolve()}>
              Resolve
            </button>
            <button className="btn btn-sm" onClick={() => void changeStatus('escalated')}>
              Reopen
            </button>
          </div>
        </aside>
      </div>

      {editingRule ? (
        <RuleDialog
          rule={editingRule}
          onClose={() => setEditingRule(null)}
          onSaved={(u) => {
            rulesCache.current?.set(u.id, u);
            setEditingRule(null);
            toast.show({ message: `Rule ${u.id} saved.` });
          }}
        />
      ) : null}
    </>
  );
}

/** Situation details the customer left before escalating (§6.2 v1.6). */
const INTAKE_LABELS: [keyof IntakeInfo, string][] = [
  ['customer_number', 'Customer #'],
  ['payment_method', 'Pays by'],
  ['payment_number', 'Payment #'],
  ['smartpit', 'SmartPit'],
  ['gmo', 'GMO'],
  ['registered_phone', 'Phone'],
  ['sim_iccid', 'ICCID'],
  ['device_model', 'Device'],
  ['tried_already', 'Already tried'],
];

function IntakeSummary({ intake }: { intake: IntakeInfo | undefined }) {
  const rows = INTAKE_LABELS.flatMap(([key, label]) => {
    const v = intake?.[key]?.trim();
    return v ? [[label, v] as const] : [];
  });
  if (rows.length === 0) return null;
  return (
    <div className="intake-summary" style={{ marginBottom: 'var(--sp-4)' }}>
      <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>
        Customer-provided details
      </div>
      <dl className="intake-grid">
        {rows.map(([label, value]) => (
          <div className="row" key={label} style={{ gap: 6 }}>
            <dt className="muted" style={{ minWidth: 96 }}>
              {label}
            </dt>
            <dd style={{ margin: 0 }}>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Message({
  m,
  translation,
  isAdmin,
  onRule,
}: {
  m: DetailMessage;
  translation: string | undefined;
  isAdmin: boolean;
  onRule: (ruleId: string) => void;
}) {
  const senderLabel =
    m.sender === 'ai'
      ? 'AI'
      : m.sender === 'staff'
        ? 'Staff'
        : m.sender === 'system'
          ? ''
          : 'Customer';
  const ruleIds = m.ai_meta?.rule_ids ?? [];
  return (
    <div className={`msg ${m.sender}`}>
      {m.sender !== 'system' ? (
        <div className="msg-meta">
          {m.sender === 'ai' ? <span className="ai-dot" aria-hidden="true" /> : null}
          <span>{senderLabel}</span>
          <span>·</span>
          <span>{clock(m.created_at)}</span>
        </div>
      ) : null}
      <div lang={m.sender === 'customer' ? undefined : 'en'}>{m.body}</div>
      {m.attachments?.length ? <Attachments files={m.attachments} /> : null}
      {translation !== undefined ? (
        <div className="msg-translation" lang="en">
          {translation || 'Translating…'}
        </div>
      ) : null}
      {m.sender === 'ai' && m.ai_meta?.diag ? (
        <AiDiagPanel diag={m.ai_meta.diag} reason={m.ai_meta.reason} />
      ) : null}
      {ruleIds.length ? (
        <div className="rule-chips">
          {ruleIds.map((rid) =>
            isAdmin ? (
              <button key={rid} className="chip" onClick={() => onRule(rid)} title="Edit this rule">
                {rid}
              </button>
            ) : (
              <span
                key={rid}
                className="chip"
                style={{ cursor: 'default', color: 'var(--ink-muted)' }}
              >
                {rid}
              </span>
            ),
          )}
        </div>
      ) : null}
    </div>
  );
}

function ReassignControl({
  conversationId,
  currentStaffId,
  assigned,
  onChanged,
}: {
  conversationId: string;
  currentStaffId: string | null;
  assigned: string | null;
  onChanged: () => void;
}) {
  const [staffList, setStaffList] = useState<Staff[] | null>(null);

  useEffect(() => {
    // Staff list is admin-only; degrade gracefully to "Assign to me" for staff.
    api
      .listStaff()
      .then(({ staff }) => setStaffList(staff))
      .catch(() => setStaffList([]));
  }, []);

  async function assign(value: string) {
    await api.patchConversation(conversationId, { assigned_staff: value || null });
    onChanged();
  }

  return (
    <div className="field">
      <label htmlFor="reassign">Assigned to</label>
      {staffList && staffList.length > 0 ? (
        <select id="reassign" value={assigned ?? ''} onChange={(e) => void assign(e.target.value)}>
          <option value="">Unassigned</option>
          {staffList.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      ) : (
        <div className="row">
          <button
            className="btn btn-sm"
            onClick={() => void assign(currentStaffId ?? '')}
            disabled={!currentStaffId}
          >
            Assign to me
          </button>
          {assigned ? (
            <button className="btn btn-sm btn-ghost" onClick={() => void assign('')}>
              Unassign
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}

/**
 * ★2026-12-10 a customer's photo / PDF. Links are signed and expire after about
 * 5 minutes — reload the conversation to open one later. rel=noreferrer keeps
 * the link out of other sites' logs.
 */
function Attachments({ files }: { files: NonNullable<DetailMessage['attachments']> }) {
  return (
    <div className="attachments">
      {files.map((f, i) =>
        !f.url ? (
          <div key={i} className="muted">📎 {f.name} (file not available)</div>
        ) : f.type.startsWith('image/') ? (
          <a key={i} href={f.url} target="_blank" rel="noopener noreferrer" title={f.name}>
            <img src={f.url} alt={f.name} className="attachment-thumb" referrerPolicy="no-referrer" />
          </a>
        ) : (
          <a key={i} href={f.url} target="_blank" rel="noopener noreferrer" className="btn btn-sm">
            📎 Open PDF — {f.name}
          </a>
        ),
      )}
      <div className="muted" style={{ fontSize: 12 }}>
        Links expire after about 5 minutes; reload the page to open again. Do not download customer files to
        personal devices.
      </div>
    </div>
  );
}
