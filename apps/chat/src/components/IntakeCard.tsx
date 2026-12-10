import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import type { IntakeInfo } from '@vertex/shared';
import { PAYMENT_METHODS } from '@vertex/shared/forms';
import type { UiStrings } from '../i18n';
import { formStrings } from '../i18n/forms';

type TextKey = Exclude<keyof IntakeInfo, 'payment_method' | 'payment_number' | 'smartpit' | 'gmo'>;
type Field = TextKey | 'payment';

// ★2026-12-10 (CS request): one "How do you pay?" choice + the number for that
// method replaces the fixed SmartPit / GMO boxes (GMO and Stripe customers too).
const COMMON: Field[] = ['customer_number', 'payment', 'registered_phone'];
// 'reissue' / 'refund' kept for conversations started before the 2026-11-06 merge.
const TROUBLE = new Set(['internet', 'connection', 'reissue', 'lost', 'replace']);

/** Topic-appropriate intake fields (spec §6.2 v1.6). Common fields always shown. */
export function intakeFieldsFor(topic: string | null): Field[] {
  if (topic && TROUBLE.has(topic)) return [...COMMON, 'sim_iccid', 'device_model', 'tried_already'];
  return COMMON;
}

const LABEL: Record<TextKey, keyof UiStrings> = {
  customer_number: 'fieldCustomerNumber',
  registered_phone: 'fieldRegisteredPhone',
  sim_iccid: 'fieldSimIccid',
  device_model: 'fieldDeviceModel',
  tried_already: 'fieldTriedAlready',
};

/**
 * Pre-escalation "situation" card (§6.2 v1.6). All fields optional/skippable; on
 * Continue only non-empty fields are passed up, on Skip an empty object is passed.
 */
export function IntakeCard(props: {
  ui: UiStrings;
  topicCategory: string | null;
  lang: string;
  onDone: (intake: IntakeInfo) => void;
}): JSX.Element {
  const fields = intakeFieldsFor(props.topicCategory);
  const s = formStrings(props.lang);
  const [values, setValues] = useState<IntakeInfo>({});
  const set = (k: keyof IntakeInfo, v: string) => setValues((cur) => ({ ...cur, [k]: v }));
  const method = (values.payment_method ?? '') as keyof typeof s.paymentNumber | '';

  const submit = (e: Event) => {
    e.preventDefault();
    const cleaned: IntakeInfo = {};
    for (const [k, v] of Object.entries(values)) {
      const t = typeof v === 'string' ? v.trim() : '';
      if (t) cleaned[k as keyof IntakeInfo] = t;
    }
    // A number without a method is still useful; a method alone is kept too.
    props.onDone(cleaned);
  };

  return (
    <form class="escalation" onSubmit={submit} lang={props.lang}>
      <h2>{props.ui.intakeTitle}</h2>
      {fields.map((k) => {
        if (k === 'payment') {
          return (
            <div key={k}>
              <select
                aria-label={s.paymentMethod}
                value={values.payment_method ?? ''}
                onChange={(e) => set('payment_method', (e.target as HTMLSelectElement).value)}
              >
                <option value="">{s.paymentMethod}</option>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {s.paymentMethods[m.value as keyof typeof s.paymentMethods]}
                  </option>
                ))}
              </select>
              {method && (
                <input
                  type="text"
                  maxLength={120}
                  placeholder={s.paymentNumber[method]}
                  aria-label={s.paymentNumber[method]}
                  value={values.payment_number ?? ''}
                  onInput={(e) => set('payment_number', (e.target as HTMLInputElement).value)}
                />
              )}
            </div>
          );
        }
        return k === 'tried_already' ? (
          <textarea
            key={k}
            rows={2}
            placeholder={props.ui[LABEL[k]]}
            aria-label={props.ui[LABEL[k]]}
            value={values[k] ?? ''}
            onInput={(e) => set(k, (e.target as HTMLTextAreaElement).value)}
          />
        ) : (
          <input
            key={k}
            type="text"
            placeholder={props.ui[LABEL[k]]}
            aria-label={props.ui[LABEL[k]]}
            value={values[k] ?? ''}
            onInput={(e) => set(k, (e.target as HTMLInputElement).value)}
          />
        );
      })}
      <div class="row">
        <button type="button" class="btn btn--ghost" onClick={() => props.onDone({})}>
          {props.ui.intakeSkip}
        </button>
        <button type="submit" class="btn btn--primary">
          {props.ui.intakeContinue}
        </button>
      </div>
    </form>
  );
}
