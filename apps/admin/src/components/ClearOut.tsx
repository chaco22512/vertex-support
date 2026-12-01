import { useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api';
import { Dialog } from './Dialog';
import { useToast } from './Toast';

/**
 * ★2026-12-01 ② / ④ admin-only testing tools above the Inbox:
 * - the chat switch "reloading the page starts a new chat"
 * - Delete selected / Delete all conversations (typed DELETE confirmation)
 */
export function TestingTools({
  selectedIds,
  onDeleted,
}: {
  selectedIds: string[];
  onDeleted: () => void;
}) {
  const toast = useToast();
  const [reset, setReset] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<{ scope: 'selected' | 'all'; count: number } | null>(null);
  const [counting, setCounting] = useState(false);

  useEffect(() => {
    api
      .getSettings()
      .then((r) => setReset(r.settings.reset_on_reload))
      .catch(() => setReset(null));
  }, []);

  async function toggle(next: boolean) {
    setSaving(true);
    try {
      const r = await api.saveSettings({ reset_on_reload: next });
      setReset(r.settings.reset_on_reload);
      toast.show({
        message: next
          ? 'Reloading the customer chat now starts a new chat (within about 30 seconds).'
          : 'Reloading the customer chat now keeps the conversation (within about 30 seconds).',
      });
    } catch {
      toast.show({ message: 'Could not save the setting. Please try again.' });
    } finally {
      setSaving(false);
    }
  }

  async function askAll() {
    setCounting(true);
    try {
      const { count } = await api.countConversations();
      if (count === 0) toast.show({ message: 'There are no conversations to delete.' });
      else setConfirm({ scope: 'all', count });
    } catch {
      toast.show({ message: 'Could not count the conversations. Please try again.' });
    } finally {
      setCounting(false);
    }
  }

  return (
    <div className="testing-tools" aria-label="Testing tools (admin only)">
      <label className="row" style={{ gap: 6 }}>
        <input
          type="checkbox"
          checked={reset === true}
          disabled={reset === null || saving}
          onChange={(e) => void toggle(e.target.checked)}
        />
        Reloading the customer chat starts a new chat
        <span className="muted">(for testing — turn off at go-live)</span>
      </label>
      <span className="grow" />
      <button
        className="btn btn-sm btn-danger"
        disabled={selectedIds.length === 0}
        onClick={() => setConfirm({ scope: 'selected', count: selectedIds.length })}
      >
        Delete selected ({selectedIds.length})
      </button>
      <button className="btn btn-sm btn-danger" disabled={counting} onClick={() => void askAll()}>
        {counting ? 'Counting…' : 'Delete all conversations…'}
      </button>
      {confirm ? (
        <ClearOutDialog
          scope={confirm.scope}
          count={confirm.count}
          ids={selectedIds}
          onClose={() => setConfirm(null)}
          onDone={(deleted) => {
            setConfirm(null);
            toast.show({ message: `${deleted} conversation(s) deleted.` });
            onDeleted();
          }}
        />
      ) : null}
    </div>
  );
}

export function ClearOutDialog({
  scope,
  count,
  ids,
  onClose,
  onDone,
}: {
  scope: 'selected' | 'all';
  count: number;
  ids: string[];
  onClose: () => void;
  onDone: (deleted: number) => void;
}) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = typed.trim() === 'DELETE';

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const r =
        scope === 'all'
          ? await api.clearConversations({ scope: 'all', confirm: 'DELETE', confirm_count: count })
          : await api.clearConversations({ scope: 'selected', ids, confirm: 'DELETE', confirm_count: count });
      onDone(r.deleted);
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 409
          ? 'The conversations changed meanwhile (a new chat may have started). Nothing was deleted. Close this and try again.'
          : 'Nothing was deleted. Please try again.',
      );
      setBusy(false);
    }
  }

  return (
    <Dialog title={scope === 'all' ? 'Delete ALL conversations?' : 'Delete the selected conversations?'} onClose={onClose}>
      <p style={{ margin: 0 }}>
        <strong>
          {count} conversation{count === 1 ? '' : 's'}
        </strong>{' '}
        {scope === 'all' ? '(every conversation in the Inbox, in every status)' : ''} will be permanently deleted,
        with their messages, contact details, form submissions and reply drafts.
      </p>
      <p className="muted" style={{ margin: 0 }}>
        This cannot be undone. Change history records who deleted how many. A customer who still has one of these
        chats open will need to start a new chat.
      </p>
      <div className="field">
        <label htmlFor="clear-confirm">Type DELETE to confirm</label>
        <input
          id="clear-confirm"
          type="text"
          autoComplete="off"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
        />
      </div>
      {error ? (
        <div className="state error" style={{ padding: 0 }} role="alert">
          {error}
        </div>
      ) : null}
      <div className="dialog-actions">
        <button className="btn" onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button className="btn btn-danger" onClick={() => void run()} disabled={!ready || busy}>
          {busy ? 'Deleting…' : `Delete ${count} conversation${count === 1 ? '' : 's'}`}
        </button>
      </div>
    </Dialog>
  );
}
