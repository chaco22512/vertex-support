// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { CUSTOMER_FORMS } from '@vertex/shared/forms';
import { en } from './i18n/en';
import { fieldText, formStrings } from './i18n/forms';

/** 2026-12-01 ③ customer forms under an AI answer. */

let formId = 'contact_update';
const postForm = vi.fn();
const postAttachment = vi.fn();
vi.mock('./api/client', () => ({
  fetchMenu: () => Promise.resolve({ tiles: null, settings: null }),
  createConversation: vi.fn().mockResolvedValue({
    token: 'tok',
    id: 'c1',
    language: 'en',
    status: 'ai_handling',
    topic_category: 'notices',
  }),
  postMessage: vi.fn(() =>
    Promise.resolve({
      customer_message: { id: 1, sender: 'customer', body: 'x', ai_meta: null, created_at: '' },
      reply: {
        id: 2,
        sender: 'ai',
        body: 'You can send the changes with the form below. It is free.',
        ai_meta: { action: 'answer', escalate: false, reason: 'none', rule_ids: ['CNE009'], model: 'm', form: formId },
        created_at: '',
      },
      escalated: false,
      status: 'ai_handling',
    }),
  ),
  postForm: (...a: unknown[]) => postForm(...a),
  postAttachment: (...a: unknown[]) => postAttachment(...a),
  getMessages: vi.fn().mockResolvedValue({ messages: [], status: 'ai_handling', reply_due_at: null }),
  postContact: vi.fn(),
  postFeedback: vi.fn(),
  changeTopic: vi.fn(),
}));

const { App } = await import('./app');
const s = formStrings('en');

async function ask() {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'English' }));
  fireEvent.click(screen.getByRole('button', { name: en.categories.others }));
  const box = await screen.findByPlaceholderText(en.ui.othersPrompt);
  fireEvent.input(box, { target: { value: 'How can I update my contact information?' } });
  fireEvent.click(screen.getByRole('button', { name: en.ui.send }));
  await screen.findByText('You can send the changes with the form below. It is free.');
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  postForm.mockReset();
  formId = 'contact_update';
});

describe('customer forms', () => {
  it('shows the form instead of Solved / Still need help, checks the payment method and number, and sends', async () => {
    await ask();
    expect(screen.getByText(s.forms.contact_update!.title)).toBeTruthy();
    expect(screen.getByText(s.free)).toBeTruthy();
    expect(screen.queryByRole('button', { name: en.ui.solved })).toBeNull();

    // Nothing filled → required message, nothing sent.
    fireEvent.click(screen.getByRole('button', { name: s.send }));
    expect(await screen.findByText(s.required)).toBeTruthy();
    expect(postForm).not.toHaveBeenCalled();

    // ★2026-12-10: choose how they pay; the number box follows the method.
    fireEvent.change(screen.getByLabelText(/How do you pay/), { target: { value: 'gmo' } });
    expect(screen.getByLabelText(/GMO number/)).toBeTruthy();
    fireEvent.input(screen.getByLabelText(/GMO number/), { target: { value: '1234567' } });
    // Payment details only → must change at least one thing.
    fireEvent.click(screen.getByRole('button', { name: s.send }));
    expect(await screen.findByText(s.nothingToChange)).toBeTruthy();
    expect(postForm).not.toHaveBeenCalled();

    postForm.mockResolvedValue({
      message: {
        id: 9,
        sender: 'customer',
        body: '📝 Personal information update',
        ai_meta: null,
        created_at: '',
        form: { id: 'contact_update', values: { payment_method: 'gmo', payment_number: '1234567', address: 'Tokyo 1-2-3' } },
      },
      status: 'escalated',
      needs_contact: false,
    });
    fireEvent.input(screen.getByLabelText('Registered address'), { target: { value: 'Tokyo 1-2-3' } });
    fireEvent.click(screen.getByRole('button', { name: s.send }));
    expect(await screen.findByText(s.sent)).toBeTruthy();
    expect(postForm).toHaveBeenCalledWith('tok', 'contact_update', { payment_method: 'gmo', payment_number: '1234567', address: 'Tokyo 1-2-3' });
    // The sent form shows as the customer's message with labels; no contact card (CNE009).
    expect(screen.getByText('Registered address: Tokyo 1-2-3')).toBeTruthy();
    expect(screen.queryByText(s.forms.contact_update!.intro)).toBeNull();
    expect(screen.queryByText(en.ui.escalationTitle)).toBeNull();
  });

  it('"Not now" closes the form and brings back Solved / Still need help', async () => {
    await ask();
    fireEvent.click(screen.getByRole('button', { name: s.notNow }));
    expect(screen.queryByText(s.forms.contact_update!.title)).toBeNull();
    expect(screen.getByRole('button', { name: en.ui.solved })).toBeTruthy();
  });

  it('order check: after sending, the contact card asks how staff can reply', async () => {
    formId = 'order_lookup';
    await ask();
    postForm.mockResolvedValue({
      message: { id: 9, sender: 'customer', body: 'x', ai_meta: null, created_at: '', form: null },
      status: 'escalated',
      needs_contact: true,
    });
    fireEvent.input(screen.getByLabelText(/Registered name/), { target: { value: 'Juan' } });
    fireEvent.input(screen.getByLabelText(/Plan you ordered/), { target: { value: 'Plan A' } });
    fireEvent.click(screen.getByRole('button', { name: s.send }));
    expect(await screen.findByText(en.ui.escalationTitle)).toBeTruthy();
  });

  it('a send failure keeps the form and shows an error', async () => {
    await ask();
    postForm.mockRejectedValue(new Error('request_failed_500'));
    fireEvent.change(screen.getByLabelText(/How do you pay/), { target: { value: 'smartpit' } });
    fireEvent.input(screen.getByLabelText(/SmartPit number/), { target: { value: '1' } });
    fireEvent.input(screen.getByLabelText('Email address'), { target: { value: 'a@b.co' } });
    fireEvent.click(screen.getByRole('button', { name: s.send }));
    expect(await screen.findByText(s.error)).toBeTruthy();
    expect(screen.getByText(s.forms.contact_update!.title)).toBeTruthy();
  });

  it('every form has text for every field and choice in all 6 languages', () => {
    for (const lang of ['en', 'id', 'tl', 'ne', 'vi', 'ja']) {
      const t = formStrings(lang);
      for (const f of CUSTOMER_FORMS) {
        expect(t.forms[f.id]?.title, `${lang} ${f.id}`).toBeTruthy();
        for (const field of f.fields) {
          const ft = fieldText(t, f.id, field.key, { payment_method: 'stripe' });
          expect(ft?.label, `${lang} ${f.id}.${field.key}`).toBeTruthy();
          for (const o of field.options ?? []) expect(ft?.options?.[o.value], `${lang} ${o.value}`).toBeTruthy();
        }
      }
    }
  });

  it('new order: name + at least one contact; the reply contact is not asked again', async () => {
    formId = 'new_order';
    await ask();
    expect(screen.getByText(s.forms.new_order!.title)).toBeTruthy();
    fireEvent.input(screen.getByLabelText(/^Name/), { target: { value: 'Juan' } });
    fireEvent.click(screen.getByRole('button', { name: s.send }));
    expect(await screen.findByText(s.noContact)).toBeTruthy();
    expect(postForm).not.toHaveBeenCalled();
    postForm.mockResolvedValue({
      message: { id: 9, sender: 'customer', body: 'x', ai_meta: null, created_at: '', form: null },
      status: 'escalated',
      needs_contact: false,
    });
    fireEvent.input(screen.getByLabelText(/WhatsApp \/ LINE/), { target: { value: '+81 90 1234 5678' } });
    fireEvent.change(screen.getByLabelText(/How should we contact you/), { target: { value: 'whatsapp' } });
    fireEvent.click(screen.getByRole('button', { name: s.send }));
    expect(await screen.findByText(s.sent)).toBeTruthy();
    expect(postForm).toHaveBeenCalledWith('tok', 'new_order', {
      name: 'Juan',
      messaging: '+81 90 1234 5678',
      preferred: 'whatsapp',
    });
    expect(screen.queryByText(en.ui.escalationTitle)).toBeNull();
  });

  it('2026-12-10 the 📎 button sends a photo for our staff; too-large files are stopped before upload', async () => {
    await ask();
    const input = screen.getByTestId('attach-input') as HTMLInputElement;
    const big = new File([new Uint8Array(9 * 1024 * 1024)], 'big.jpg', { type: 'image/jpeg' });
    fireEvent.change(input, { target: { files: [big] } });
    expect(await screen.findByText(en.ui.attachTooBig)).toBeTruthy();
    expect(postAttachment).not.toHaveBeenCalled();
    postAttachment.mockResolvedValue({
      message: { id: 11, sender: 'customer', body: '📎 Photo', ai_meta: null, created_at: '', attachments: [{ name: 'notice.jpg', type: 'image/jpeg' }] },
      status: 'escalated',
      needs_contact: false,
    });
    const ok = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'notice.jpg', { type: 'image/jpeg' });
    fireEvent.change(input, { target: { files: [ok] } });
    expect(await screen.findByText(en.ui.attachSent)).toBeTruthy();
    expect(screen.getByText(/notice.jpg/)).toBeTruthy();
    expect(postAttachment).toHaveBeenCalledWith('tok', ok);
  });
});
