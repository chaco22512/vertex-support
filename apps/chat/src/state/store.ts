import { useCallback, useEffect, useReducer, useRef, useState } from 'preact/hooks';
import type { PublicTile } from '@vertex/shared/tiles';
import type { IntakeInfo, LanguageCode } from '@vertex/shared';
import * as api from '../api/client';
import { getMessages } from '../i18n';
import { formStrings } from '../i18n/forms';
import { ATTACH_ACCEPT, ATTACH_MAX_BYTES } from '../components/Composer';
import { localizedCategories, type LocalizedCategory } from '../data/menuLocalized';
import { initialState, reducer, type ChatMessage } from './flow';

const STORAGE_KEY = 'vertex_chat_session';
const AI_TIMEOUT_MS = 15_000; // §6.3, criterion 10 (client-side safety net)
// §6.3 staff-reply poll. 15s (was 5s) and paused while the tab is hidden — a
// 24h reply SLA doesn't need 5s freshness, and the tighter interval + no pause
// was hammering the API (and, previously, the KV rate-limit counter).
const POLL_MS = 15_000;

interface Persisted {
  token: string;
  language: LanguageCode;
}

function loadPersisted(): Persisted | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Persisted) : null;
  } catch {
    return null;
  }
}

function savePersisted(p: Persisted): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    /* ignore quota / privacy-mode errors */
  }
}

function sourceTag(): string {
  try {
    return new URLSearchParams(window.location.search).get('src') ?? '';
  } catch {
    return '';
  }
}

/** session_token from the email deep link (?t=…, §8). Restores a prior chat. */
function linkToken(): string | null {
  try {
    return new URLSearchParams(window.location.search).get('t');
  } catch {
    return null;
  }
}

function toChatMessages(msgs: api.ApiMessage[]): ChatMessage[] {
  return msgs
    .filter((m) => !(m.sender === 'system' && m.body === '')) // hide escalation markers
    .map((m) => ({
      key: `srv-${m.id}`,
      sender: m.sender,
      body: m.body,
      at: m.created_at || undefined,
      form: m.form ?? null,
      attachments: m.attachments ?? null,
    }));
}

export function useChat() {
  const persisted = loadPersisted();
  // A ?t= link (from a staff-reply email) wins over localStorage so the customer
  // can reopen the conversation from the email on any device (§8).
  const restoreToken = linkToken() ?? persisted?.token ?? null;
  const restoreLanguage = persisted?.language ?? null;
  const [state, dispatch] = useReducer(reducer, initialState(restoreLanguage, restoreToken));
  const t = getMessages(state.language ?? 'en');
  const lastFailedBody = useRef<string | null>(null);
  // ★2026-11-14: CS-managed tiles; the built-in menu shows until (or unless) they load.
  const [remoteMenu, setRemoteMenu] = useState<PublicTile[] | null>(null);
  // ★2026-12-01 ④: the same request carries the "reload starts a new chat" switch.
  const menuRequest = useRef<Promise<api.MenuResult> | null>(null);
  if (!menuRequest.current) menuRequest.current = api.fetchMenu();
  useEffect(() => {
    let cancelled = false;
    void menuRequest.current!.then((m) => {
      if (!cancelled && m.tiles) setRemoteMenu(m.tiles);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const lang = state.language ?? 'en';

  // Restore a prior session's messages (§6.3 session_token history restore).
  useEffect(() => {
    if (!restoreToken) return;
    let cancelled = false;
    const fromLink = Boolean(linkToken());
    // ★2026-12-10 (leak review): take the chat link out of the address bar and
    // history so it is not shared by copying the address or left on the device.
    if (fromLink) {
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('t');
        window.history.replaceState(window.history.state, '', url.toString());
      } catch {
        /* ignore */
      }
    }
    // ★2026-12-01 ④: while the admin switch "reload starts a new chat" is on
    // (testing), a conversation remembered on this device is not reopened. An
    // email link (?t=) always reopens. Unknown switch (offline) → reopen as before.
    menuRequest
      .current!.then((m) => {
        if (cancelled) return null;
        if (!fromLink && m.settings?.reset_on_reload) {
          try {
            localStorage.removeItem(STORAGE_KEY);
          } catch {
            /* ignore */
          }
          dispatch({ type: 'NEW_QUESTION' });
          return null;
        }
        return api.getMessages(restoreToken);
      })
      .then((res) => {
        if (cancelled || !res) return;
        // ★2026-11-07: a finished conversation remembered on this device is not
        // reopened — the customer starts fresh. An email link (?t=) still opens
        // it, so a staff reply can be read.
        if (!fromLink && (res.status === 'resolved' || res.status === 'closed')) {
          try {
            localStorage.removeItem(STORAGE_KEY);
          } catch {
            /* ignore */
          }
          dispatch({ type: 'NEW_QUESTION' });
          return;
        }
        const msgs = toChatMessages(res.messages);
        const lastId = res.messages.reduce((m, x) => Math.max(m, x.id), 0);
        dispatch({
          type: 'MERGE_MESSAGES',
          messages: msgs,
          lastMessageId: lastId,
          hasNewStaff: false,
        });
        if (restoreLanguage) dispatch({ type: 'SELECT_LANGUAGE', language: restoreLanguage });
        // Persist the link token so polling/resend and later visits keep working.
        savePersisted({ token: restoreToken, language: restoreLanguage ?? 'en' });
      })
      .catch(() => {
        /* stale token — start fresh silently */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Offline / online banner + auto-resend on reconnect (§5.4/§6.3).
  // Driven solely by the browser's connectivity events, never by request errors.
  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      dispatch({ type: 'SET_OFFLINE', offline: true });
    }
    const goOffline = () => dispatch({ type: 'SET_OFFLINE', offline: true });
    const goOnline = () => {
      dispatch({ type: 'SET_OFFLINE', offline: false });
      if (lastFailedBody.current) {
        const body = lastFailedBody.current;
        lastFailedBody.current = null;
        void send(body);
      }
    };
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, []);

  // Poll for staff replies after escalation (§6.3, "Our team replied" banner).
  useEffect(() => {
    if (!state.token || state.resolved || !state.escalated) return;
    const id = setInterval(() => {
      if (!state.token) return;
      // Pause polling while the tab is hidden (backgrounded / phone screen off):
      // no point fetching, and it avoids needless load. Resumes when visible.
      if (typeof document !== 'undefined' && document.hidden) return;
      api
        .getMessages(state.token, state.lastMessageId)
        .then((res) => {
          if (res.messages.length === 0) return;
          const merged = toChatMessages([
            ...state.messages
              .filter((m) => m.key.startsWith('srv-'))
              .map((m) => ({
                id: Number(m.key.slice(4)),
                sender: m.sender,
                body: m.body,
                ai_meta: null,
                created_at: m.at ?? '',
                form: m.form ?? null,
                attachments: m.attachments ?? null,
              })),
            ...res.messages,
          ]);
          const lastId = res.messages.reduce((mx, x) => Math.max(mx, x.id), state.lastMessageId);
          const hasNewStaff = res.messages.some((m) => m.sender === 'staff');
          dispatch({
            type: 'MERGE_MESSAGES',
            messages: dedupe(merged),
            lastMessageId: lastId,
            hasNewStaff,
          });
        })
        .catch(() => {
          /* Transient poll error — retry next tick. Offline state is driven only
             by the browser's online/offline events, not by request failures. */
        });
    }, POLL_MS);
    return () => clearInterval(id);
  }, [state.token, state.escalated, state.resolved, state.lastMessageId, state.messages]);

  const ensureConversation = useCallback(
    async (topicCategory: string): Promise<string | null> => {
      if (state.token) return state.token;
      try {
        const res = await api.createConversation({
          language: state.language ?? 'en',
          source_tag: sourceTag(),
          topic_category: topicCategory,
        });
        dispatch({ type: 'CONVERSATION_CREATED', token: res.token });
        savePersisted({ token: res.token, language: state.language ?? 'en' });
        return res.token;
      } catch {
        dispatch({ type: 'AI_ERROR' });
        return null;
      }
    },
    [state.token, state.language],
  );

  const selectLanguage = useCallback((language: LanguageCode) => {
    dispatch({ type: 'SELECT_LANGUAGE', language });
  }, []);

  const selectCategory = useCallback(
    async (category: LocalizedCategory) => {
      const existing = state.token;
      dispatch({
        type: 'SELECT_CATEGORY',
        topicCategory: category.id,
        behavior: category.behavior,
        chips: category.subQuestions,
        topicLabel: `Topic: ${category.label}`,
        plansMessage: t.ui.plansMessage,
      });
      if (!existing) {
        await ensureConversation(category.id);
        return;
      }
      // ★v1.8: same conversation, new topic (re-scopes the AI server-side).
      try {
        const res = await api.changeTopic(existing, category.id);
        if (res.followup_escalated)
          dispatch({ type: 'FOLLOWUP_NOTE', note: t.ui.addedToOpenRequest });
      } catch {
        dispatch({ type: 'AI_ERROR' });
      }
    },
    [state.token, ensureConversation, t],
  );

  const send = useCallback(
    async (body: string) => {
      const trimmed = body.trim();
      if (!trimmed) return;
      const token = state.token ?? (await ensureConversation(state.topicCategory ?? 'others'));
      if (!token) return;

      dispatch({ type: 'SEND_START', body: trimmed, at: new Date().toISOString() });
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
      try {
        const res = await api.postMessage(token, trimmed, controller.signal);
        clearTimeout(timer);
        lastFailedBody.current = null;
        const meta = res.reply.ai_meta;
        const action = meta?.action ?? (res.escalated ? 'escalate' : 'answer');
        const topic = res.topic_category
          ? localizedCategories(t, lang, remoteMenu).find((c) => c.id === res.topic_category)
          : undefined;
        dispatch({
          type: 'AI_REPLY',
          body: res.reply.body,
          action,
          options: meta?.follow_up?.options ?? [],
          messageId: res.reply.id,
          at: res.reply.created_at || new Date().toISOString(),
          followUpNote: res.followup_escalated ? t.ui.addedToOpenRequest : undefined,
          form: meta?.form ?? null,
          topic: topic
            ? { id: topic.id, behavior: topic.behavior, label: `Topic: ${topic.label}` }
            : undefined,
        });
      } catch (err) {
        clearTimeout(timer);
        if (controller.signal.aborted) {
          // 15s timeout → auto-escalation (§6.3, criterion 10).
          dispatch({
            type: 'AI_REPLY',
            body: t.ui.escalationTitle,
            action: 'escalate',
            options: [],
            messageId: 0,
            at: new Date().toISOString(),
          });
        } else {
          lastFailedBody.current = trimmed;
          // 429 from our API = per-session limit (10 messages a minute, §2).
          const rate = err instanceof Error && err.message === 'request_failed_429';
          dispatch({ type: 'AI_ERROR', kind: rate ? 'rate' : undefined });
        }
      }
    },
    [state.token, state.topicCategory, ensureConversation, t, lang, remoteMenu],
  );

  // ★2026-12-01 ③ send the form shown under the AI answer.
  const submitForm = useCallback(
    async (values: Record<string, string>) => {
      if (!state.token || !state.form) return;
      try {
        const res = await api.postForm(state.token, state.form, values);
        dispatch({
          type: 'FORM_SENT',
          message: {
            key: `srv-${res.message.id}`,
            sender: 'customer',
            body: res.message.body,
            at: res.message.created_at || new Date().toISOString(),
            form: res.message.form ?? { id: state.form, values },
          },
          note: formStrings(lang).sent,
          needsContact: res.needs_contact,
          messageId: res.message.id,
        });
      } catch {
        dispatch({ type: 'FORM_ERROR' });
      }
    },
    [state.token, state.form, lang],
  );
  const dismissForm = useCallback(() => dispatch({ type: 'FORM_DISMISS' }), []);

  // ★2026-12-10 a photo / PDF for our staff (never shown to the AI).
  const sendAttachment = useCallback(
    async (file: File) => {
      if (file.size > ATTACH_MAX_BYTES) {
        dispatch({ type: 'UPLOAD_ERROR', message: t.ui.attachTooBig });
        return;
      }
      if (!ATTACH_ACCEPT.split(',').includes(file.type)) {
        dispatch({ type: 'UPLOAD_ERROR', message: t.ui.attachWrongType });
        return;
      }
      const token = state.token ?? (await ensureConversation(state.topicCategory ?? 'others'));
      if (!token) return;
      dispatch({ type: 'UPLOAD_START' });
      try {
        const res = await api.postAttachment(token, file);
        dispatch({
          type: 'FORM_SENT',
          message: {
            key: `srv-${res.message.id}`,
            sender: 'customer',
            body: res.message.body,
            at: res.message.created_at || new Date().toISOString(),
            attachments: res.message.attachments ?? [{ name: file.name, type: file.type }],
          },
          note: t.ui.attachSent,
          needsContact: res.needs_contact,
          messageId: res.message.id,
        });
      } catch (err) {
        const code = err instanceof Error ? err.message : '';
        dispatch({
          type: 'UPLOAD_ERROR',
          message:
            code === 'request_failed_413'
              ? t.ui.attachTooBig
              : code === 'request_failed_415'
                ? t.ui.attachWrongType
                : code === 'request_failed_429'
                  ? t.ui.attachTooMany
                  : t.ui.attachError,
        });
      }
    },
    [state.token, state.topicCategory, ensureConversation, t],
  );

  const intakeDone = useCallback(
    (intake: IntakeInfo) => dispatch({ type: 'INTAKE_DONE', intake }),
    [],
  );

  const submitContact = useCallback(
    async (contact: { name?: string; email?: string; whatsapp?: string }) => {
      if (!state.token) return;
      const reason = state.behavior === 'always_escalate' ? 'price_question' : 'not_in_manual';
      try {
        await api.postContact(state.token, {
          ...contact,
          reason,
          intake: state.intake ?? undefined,
        });
        dispatch({ type: 'CONTACT_SENT', contact });
      } catch {
        // Surface an error on the escalation card so the customer can retry (§5.4).
        dispatch({ type: 'CONTACT_ERROR' });
      }
    },
    [state.token, state.behavior, state.intake],
  );

  const feedbackSolved = useCallback(async () => {
    if (!state.token) return;
    try {
      await api.postFeedback(state.token, 'solved');
    } catch {
      /* non-critical */
    }
    dispatch({ type: 'FEEDBACK_SOLVED' });
  }, [state.token]);

  const stillNeedHelp = useCallback(async () => {
    // ★v1.8: contact already on file → hand straight to staff, no cards again.
    if (state.contactSent && state.token) {
      try {
        await api.postFeedback(state.token, 'still_need_help');
        dispatch({ type: 'FOLLOWUP_NOTE', note: t.ui.addedToOpenRequest });
      } catch {
        dispatch({ type: 'AI_ERROR' });
      }
      return;
    }
    dispatch({ type: 'SHOW_ESCALATION' });
  }, [state.contactSent, state.token, t]);
  const openComposer = useCallback(() => dispatch({ type: 'OPEN_COMPOSER' }), []);
  const changeTopic = useCallback(() => {
    // Only an empty conversation is abandoned; a live one keeps going (★v1.8).
    if (!state.firstMessageSent && !state.contactSent) {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        /* ignore */
      }
    }
    dispatch({ type: 'CHANGE_TOPIC' });
  }, [state.firstMessageSent, state.contactSent]);
  const backToChat = useCallback(() => dispatch({ type: 'BACK_TO_CHAT' }), []);
  const changeLanguage = useCallback(() => dispatch({ type: 'CHANGE_LANGUAGE' }), []);
  const newQuestion = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    dispatch({ type: 'NEW_QUESTION' });
  }, []);
  const retry = useCallback(() => {
    dispatch({ type: 'CLEAR_ERROR' });
    if (lastFailedBody.current) void send(lastFailedBody.current);
  }, [send]);

  return {
    state,
    t,
    categories: localizedCategories(t, lang, remoteMenu),
    selectLanguage,
    selectCategory,
    send,
    intakeDone,
    submitForm,
    dismissForm,
    sendAttachment,
    submitContact,
    feedbackSolved,
    stillNeedHelp,
    openComposer,
    changeTopic,
    backToChat,
    changeLanguage,
    newQuestion,
    retry,
  };
}

function dedupe(msgs: ChatMessage[]): ChatMessage[] {
  const seen = new Set<string>();
  return msgs.filter((m) => (seen.has(m.key) ? false : (seen.add(m.key), true)));
}
