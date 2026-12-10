/**
 * ★2026-12-01 ③ Customer forms. When the rules say the bot collects a fixed set
 * of details, the AI sets "form" and the chat shows a proper form instead of a
 * numbered list in the reply. A submission is stored as a customer message
 * (messages.form) and handed to staff; the AI only ever sees a placeholder.
 *
 * Labels shown to the CUSTOMER live in the chat's i18n files (6 languages);
 * the English labels here are for staff (admin, Slack) and the AI prompt.
 *
 * ★2026-12-10: select fields (`options`), "at least one of" (`needsOneOf`),
 * the payment method + number pair, and the new-order form (CS request).
 */

export interface CustomerFormOption {
  value: string;
  /** Staff-facing English label. */
  label: string;
}

export interface CustomerFormField {
  key: string;
  /** Staff-facing English label. */
  label: string;
  required?: boolean;
  multiline?: boolean;
  max: number;
  /** A choice from a fixed list (a select) instead of free text. */
  options?: CustomerFormOption[];
}

export interface CustomerForm {
  id: string;
  /** Staff-facing English title. */
  title: string;
  /** For the AI: when to show this form. */
  when: string;
  fields: CustomerFormField[];
  /** At least one optional field must be filled (e.g. "what to change"). */
  needsOneOptional?: boolean;
  /** At least one of these fields must be filled (e.g. a way to contact). */
  needsOneOf?: string[];
  /** Staff will reply with information → ask for a contact if none is on file. */
  askContact: boolean;
  /** The form's email / WhatsApp become the conversation's reply contact. */
  setsContact?: boolean;
}

/** How an existing customer pays — decides which number they have. */
export const PAYMENT_METHODS: CustomerFormOption[] = [
  { value: 'smartpit', label: 'SmartPit' },
  { value: 'gmo', label: 'GMO' },
  { value: 'stripe', label: 'Stripe' },
  { value: 'unknown', label: 'Not sure' },
];

export const CUSTOMER_FORMS: CustomerForm[] = [
  {
    id: 'contact_update',
    title: 'Personal information update',
    when:
      'the customer wants to change their registered (ownership) name, registered address, contact number, email address or other contact details (LINE, WhatsApp, Messenger)',
    fields: [
      { key: 'payment_method', label: 'Payment method', required: true, max: 20, options: PAYMENT_METHODS },
      { key: 'payment_number', label: 'Payment number', required: true, max: 120 },
      { key: 'name', label: 'Name / ownership name', max: 120 },
      { key: 'address', label: 'Registered address', multiline: true, max: 300 },
      { key: 'phone', label: 'Contact number', max: 40 },
      { key: 'email', label: 'Email address', max: 200 },
      { key: 'other', label: 'Other contact (LINE, WhatsApp, Messenger)', max: 200 },
    ],
    needsOneOptional: true,
    // CNE009: "No separate customer-support handoff is required."
    askContact: false,
  },
  {
    id: 'order_lookup',
    title: 'Order / delivery check',
    when:
      'customer support needs to look up the customer\'s order or shipment (for example a missing tracking number), so the customer\'s registered name and the plan they ordered are needed',
    fields: [
      { key: 'registered_name', label: 'Registered name', required: true, max: 120 },
      { key: 'plan', label: 'Plan ordered', required: true, max: 120 },
      { key: 'note', label: 'Anything else', multiline: true, max: 500 },
    ],
    askContact: true,
  },
  {
    id: 'new_order',
    title: 'New order',
    when:
      'a NEW customer (no plan with us yet) has decided to order a plan or SIM and wants to go ahead. Use this form INSTEAD of escalating; our staff will contact them to finish the order. Never say the order is placed or accepted',
    fields: [
      { key: 'name', label: 'Name', required: true, max: 120 },
      { key: 'email', label: 'Email address', max: 200 },
      { key: 'messaging', label: 'WhatsApp / LINE / Messenger', max: 200 },
      {
        key: 'preferred',
        label: 'Preferred contact method',
        max: 20,
        options: [
          { value: 'email', label: 'Email' },
          { value: 'whatsapp', label: 'WhatsApp' },
          { value: 'line', label: 'LINE' },
          { value: 'messenger', label: 'Messenger' },
        ],
      },
    ],
    needsOneOf: ['email', 'messaging'],
    askContact: false,
    setsContact: true,
  },
];

const BY_ID = new Map(CUSTOMER_FORMS.map((f) => [f.id, f]));

export function customerForm(id: string | null | undefined): CustomerForm | null {
  return (id && BY_ID.get(id)) || null;
}

export interface FormSubmission {
  id: string;
  values: Record<string, string>;
}

export type FormError = 'required' | 'too_long' | 'nothing_to_change' | 'no_contact' | 'bad_choice';

/**
 * Validate and trim a submission. Returns the cleaned values (empty optional
 * fields dropped) or an error code.
 */
export function cleanFormValues(
  form: CustomerForm,
  raw: Record<string, unknown>,
): { values: Record<string, string> } | { error: FormError; field?: string } {
  const values: Record<string, string> = {};
  for (const f of form.fields) {
    const v = typeof raw[f.key] === 'string' ? (raw[f.key] as string).trim() : '';
    // "N/A" (what the old chat answer asked for) means "no change".
    const empty = v === '' || /^n\/?a$/i.test(v);
    if (f.required && empty) return { error: 'required', field: f.key };
    if (v.length > f.max) return { error: 'too_long', field: f.key };
    if (!empty && f.options && !f.options.some((o) => o.value === v)) return { error: 'bad_choice', field: f.key };
    if (!empty) values[f.key] = v;
  }
  if (form.needsOneOptional && !form.fields.some((f) => !f.required && values[f.key])) {
    return { error: 'nothing_to_change' };
  }
  if (form.needsOneOf && !form.needsOneOf.some((k) => values[k])) {
    return { error: 'no_contact' };
  }
  return { values };
}

/** Staff-facing text of one value (an option's label for a choice). */
function staffValue(f: CustomerFormField, v: string): string {
  return f.options?.find((o) => o.value === v)?.label ?? v;
}

/** Readable English summary for staff (Inbox, conversation, translation). */
export function formSummary(form: CustomerForm, values: Record<string, string>): string {
  const lines = form.fields
    .filter((f) => values[f.key])
    .map((f) => `${f.label}: ${staffValue(f, values[f.key]!)}`);
  return [`📝 ${form.title}`, ...lines].join('\n');
}

/** What the AI sees instead of a submitted form (no personal details). */
export function formPlaceholder(formId: string): string {
  const title = customerForm(formId)?.title ?? 'a';
  return `[The customer sent the "${title}" form. Staff will handle it — do not ask for these details again.]`;
}
