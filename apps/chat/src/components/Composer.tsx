import { useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';

/** ★2026-12-10 what the customer may attach (the server checks the bytes too). */
export const ATTACH_ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf';
export const ATTACH_MAX_BYTES = 8 * 1024 * 1024;

export function Composer(props: {
  placeholder: string;
  sendLabel: string;
  disabled?: boolean;
  onSend: (body: string) => void;
  /** ★2026-12-10 the 📎 button (photo or PDF for our staff). */
  attachLabel?: string;
  onAttach?: (file: File) => void;
}): JSX.Element {
  const [value, setValue] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const submit = (e: Event) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) return;
    props.onSend(trimmed);
    setValue('');
  };

  return (
    <form class="composer" onSubmit={submit}>
      {props.onAttach && (
        <>
          <button
            type="button"
            class="btn btn--ghost composer__attach"
            aria-label={props.attachLabel}
            title={props.attachLabel}
            disabled={props.disabled}
            onClick={() => fileRef.current?.click()}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M21 12.5l-8.5 8.5a5.5 5.5 0 0 1-7.8-7.8l9-9a3.7 3.7 0 0 1 5.2 5.2l-9 9a1.8 1.8 0 0 1-2.6-2.6l8.3-8.3" />
            </svg>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept={ATTACH_ACCEPT}
            hidden
            data-testid="attach-input"
            onChange={(e) => {
              const input = e.target as HTMLInputElement;
              const file = input.files?.[0];
              input.value = '';
              if (file) props.onAttach!(file);
            }}
          />
        </>
      )}
      <input
        type="text"
        value={value}
        placeholder={props.placeholder}
        aria-label={props.placeholder}
        onInput={(e) => setValue((e.target as HTMLInputElement).value)}
        disabled={props.disabled}
      />
      <button type="submit" class="btn btn--primary" disabled={props.disabled || !value.trim()}>
        {props.sendLabel}
      </button>
    </form>
  );
}
