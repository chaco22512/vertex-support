import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { customerForm } from '@vertex/shared/forms';
import { fieldText, formStrings } from '../i18n/forms';

/**
 * ★2026-12-01 ③ a customer form shown under the AI answer (e.g. personal
 * information update) instead of a numbered list in the reply. Optional
 * fields may be left empty; required ones are checked before sending.
 * ★2026-12-10: choice fields (select), "at least one contact", and the
 * payment number label that follows the chosen payment method.
 */
export function FormCard(props: {
  formId: string;
  lang: string;
  submitError: boolean;
  onSubmit: (values: Record<string, string>) => Promise<void> | void;
  onDismiss: () => void;
}): JSX.Element | null {
  const form = customerForm(props.formId);
  const s = formStrings(props.lang);
  const text = s.forms[props.formId];
  const [values, setValues] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<{ field?: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  if (!form || !text) return null;

  const submit = async (e: Event) => {
    e.preventDefault();
    const missing = form.fields.find((f) => f.required && !values[f.key]?.trim());
    if (missing) {
      setProblem({ field: missing.key, message: s.required });
      return;
    }
    if (form.needsOneOptional && !form.fields.some((f) => !f.required && values[f.key]?.trim())) {
      setProblem({ message: s.nothingToChange });
      return;
    }
    if (form.needsOneOf && !form.needsOneOf.some((k) => values[k]?.trim())) {
      setProblem({ message: s.noContact });
      return;
    }
    setProblem(null);
    setBusy(true);
    try {
      await props.onSubmit(values);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form class="escalation form-card" onSubmit={submit} lang={props.lang} noValidate>
      <h2>{text.title}</h2>
      {form.id === 'contact_update' && <span class="form-card__badge">{s.free}</span>}
      <p class="form-card__intro">{text.intro}</p>
      {form.fields.map((f) => {
        const t = fieldText(s, form.id, f.key, values);
        const label = t?.label ?? f.label;
        const id = `form-${form.id}-${f.key}`;
        const onInput = (e: Event) =>
          setValues((v) => ({
            ...v,
            [f.key]: (e.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value,
          }));
        const invalid = problem?.field === f.key ? true : undefined;
        return (
          <div key={f.key} class="form-card__field">
            <label for={id}>
              {label}
              {f.required && <span class="form-card__req"> *</span>}
            </label>
            {f.options ? (
              <select id={id} value={values[f.key] ?? ''} onChange={onInput} aria-invalid={invalid}>
                <option value="">{s.choose}</option>
                {f.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {t?.options?.[o.value] ?? o.label}
                  </option>
                ))}
              </select>
            ) : f.multiline ? (
              <textarea
                id={id}
                rows={2}
                maxLength={f.max}
                placeholder={t?.placeholder ?? ''}
                value={values[f.key] ?? ''}
                onInput={onInput}
                aria-invalid={invalid}
              />
            ) : (
              <input
                id={id}
                type="text"
                maxLength={f.max}
                placeholder={t?.placeholder ?? ''}
                value={values[f.key] ?? ''}
                onInput={onInput}
                aria-invalid={invalid}
              />
            )}
            {problem?.field === f.key && <div class="form-card__error">{problem.message}</div>}
          </div>
        );
      })}
      {problem && !problem.field && (
        <div class="form-card__error" role="alert">
          {problem.message}
        </div>
      )}
      {props.submitError && (
        <div class="form-card__error" role="alert">
          {s.error}
        </div>
      )}
      <div class="row">
        <button type="button" class="btn btn--ghost" onClick={props.onDismiss} disabled={busy}>
          {s.notNow}
        </button>
        <button type="submit" class="btn btn--primary" disabled={busy}>
          {busy ? s.sending : s.send}
        </button>
      </div>
    </form>
  );
}
