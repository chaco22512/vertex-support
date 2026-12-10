import type { JSX } from 'preact';
import { customerForm } from '@vertex/shared/forms';
import { fieldText, formStrings } from '../i18n/forms';
import type { ChatMessage } from '../state/flow';

const URL_RE = /(https?:\/\/[^\s]+)/g;

/** Render text, turning URLs into link cards (§6.2). */
/** ★2026-12-05: YouTube / Google Drive video links show as a short button. */
const VIDEO_RE = /^https?:\/\/(?:www\.|m\.)?(?:youtu\.be\/|youtube\.com\/|drive\.google\.com\/file\/)/i;

/** ★2026-12-10 rule guide files (our public storage only — no images from other sites). */
const RULE_IMAGE_RE = /\/storage\/v1\/object\/public\/rule-files\/[^\s]+\.(?:jpe?g|png|webp|gif)$/i;
const PDF_RE = /\.pdf(?:[?#][^\s]*)?$/i;

function Linkified(props: { text: string; videoLabel?: string; pdfLabel?: string }): JSX.Element {
  // split() with a capturing group puts the URLs at the odd indexes.
  const parts = props.text.split(URL_RE);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          RULE_IMAGE_RE.test(part) ? (
            <a key={i} class="linkimage" href={part} target="_blank" rel="noopener noreferrer">
              <img src={part} alt="" loading="lazy" referrerPolicy="no-referrer" />
            </a>
          ) : props.pdfLabel && PDF_RE.test(part) ? (
            <a key={i} class="linkcard linkcard--video" href={part} target="_blank" rel="noopener noreferrer">
              <span aria-hidden="true">📄</span> {props.pdfLabel}
            </a>
          ) : props.videoLabel && VIDEO_RE.test(part) ? (
            <a key={i} class="linkcard linkcard--video" href={part} target="_blank" rel="noopener noreferrer">
              <span aria-hidden="true">▶</span> {props.videoLabel}
            </a>
          ) : (
            <a key={i} class="linkcard" href={part} target="_blank" rel="noopener noreferrer">
              {part}
            </a>
          )
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

export function Bubble(props: {
  message: ChatMessage;
  answeredByAiLabel: string;
  lang: string;
  time?: string;
  /** ★2026-12-05 button text for video links, e.g. "Watch the video". */
  videoLabel?: string;
  /** ★2026-12-10 button text for PDF links. */
  pdfLabel?: string;
}): JSX.Element | null {
  const { message } = props;
  if (message.sender === 'system') {
    if (!message.body) return null; // hidden internal marker
    return (
      <div class="msg msg--system" lang={props.lang}>
        {message.body}
      </div>
    );
  }
  const isBot = message.sender === 'ai' || message.sender === 'staff';
  return (
    <div class={`msg msg--${message.sender}`} lang={props.lang}>
      {message.sender === 'ai' && (
        <div class="msg__by">
          <span class="msg__by-dot" aria-hidden="true" />
          {props.answeredByAiLabel}
        </div>
      )}
      {message.attachments?.length ? (
        <div>
          {message.attachments.map((a, i) => (
            <div key={i} class="msg__file">
              📎 {a.name}
            </div>
          ))}
        </div>
      ) : message.form ? (
        <FormSummary form={message.form} lang={props.lang} fallback={message.body} />
      ) : (
        <div>{isBot ? <Linkified text={message.body} videoLabel={props.videoLabel} pdfLabel={props.pdfLabel} /> : message.body}</div>
      )}
      {props.time && !message.pending ? <div class="msg__time">{props.time}</div> : null}
    </div>
  );
}

export function TypingIndicator(props: { label: string }): JSX.Element {
  return (
    <div class="typing" role="status" aria-label={props.label}>
      <span />
      <span />
      <span />
    </div>
  );
}

/** ★2026-12-01 ③ a sent customer form, labelled in the customer's language. */
function FormSummary(props: {
  form: { id: string; values: Record<string, string> };
  lang: string;
  fallback: string;
}): JSX.Element {
  const def = customerForm(props.form.id);
  const s = formStrings(props.lang);
  const text = s.forms[props.form.id];
  if (!def || !text) return <div>{props.fallback}</div>;
  const v = props.form.values;
  return (
    <div>
      <div class="msg__form-title">{text.title}</div>
      {def.fields
        .filter((f) => props.form.values[f.key])
        .map((f) => (
          <div key={f.key}>
            {fieldText(s, def.id, f.key, v)?.label ?? f.label}:{' '}
            {fieldText(s, def.id, f.key, v)?.options?.[v[f.key]!] ?? v[f.key]}
          </div>
        ))}
    </div>
  );
}
