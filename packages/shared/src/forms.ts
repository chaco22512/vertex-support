/**
 * ★2026-12-01 ③ Customer forms. When the rules say the bot collects a fixed set
 * of details, the AI sets "form" and the chat shows a proper form instead of a
 * numbered list in the reply. A submission is stored as a customer message
 * (messages.form) and handed to staff; the AI only ever sees a placeholder.
 *
 * Labels shown to the CUSTOMER live in the chat's i18n files (5 languages);
 * the English labels here are for staff (admin, Slack) and the AI prompt.
 */

export interface CustomerFormField {
  key: string;
  /** Staff-facing English label. */
  label: string;
  required?: boolean;
  multiline?: boolean;
  max: number;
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
  /** Staff will reply with information → ask for a contact if none is on file. */
  askContact: boolean;
}

export const CUSTOMER_FORMS: CustomerForm[] = [
  {
    id: 'contact_update',
    title: 'Personal information update',
    when:
      'the customer wants to change their registered (ownership) name, registered address, contact number, email address or other contact details (LINE, WhatsApp, Messenger)',
    fields: [
      { key: 'smartpit', label: 'Smartpit number', required: true, max: 40 },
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
];

const BY_ID = new Map(CUSTOMER_FORMS.map((f) => [f.id, f]));

export function customerForm(id: string | null | undefined): CustomerForm | null {
  return (id && BY_ID.get(id)) || null;
}

export interface FormSubmission {
  id: string;
  values: Record<string, string>;
}

/**
 * Validate and trim a submission. Returns the cleaned values (empty optional
 * fields dropped) or an error code: unknown_form | required | too_long | nothing_to_change.
 */
export function cleanFormValues(
  form: CustomerForm,
  raw: Record<string, unknown>,
): { values: Record<string, string> } | { error: 'required' | 'too_long' | 'nothing_to_change'; field?: string } {
  const values: Record<string, string> = {};
  for (const f of form.fields) {
    const v = typeof raw[f.key] === 'string' ? (raw[f.key] as string).trim() : '';
    // "N/A" (what the old chat answer asked for) means "no change".
    const empty = v === '' || /^n\/?a$/i.test(v);
    if (f.required && empty) return { error: 'required', field: f.key };
    if (v.length > f.max) return { error: 'too_long', field: f.key };
    if (!empty) values[f.key] = v;
  }
  if (form.needsOneOptional && !form.fields.some((f) => !f.required && values[f.key])) {
    return { error: 'nothing_to_change' };
  }
  return { values };
}

/** Readable English summary for staff (Inbox, conversation, translation). */
export function formSummary(form: CustomerForm, values: Record<string, string>): string {
  const lines = form.fields
    .filter((f) => values[f.key])
    .map((f) => `${f.label}: ${values[f.key]}`);
  return [`📝 ${form.title}`, ...lines].join('\n');
}

/** What the AI sees instead of a submitted form (no personal details). */
export function formPlaceholder(formId: string): string {
  const title = customerForm(formId)?.title ?? 'a';
  return `[The customer sent the "${title}" form. Staff will handle it — do not ask for these details again.]`;
}
