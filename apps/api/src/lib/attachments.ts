import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * ★2026-12-10 attachments (owner decisions, information protection first).
 *
 * Customer files: private bucket, path = <conversation id>/<random>.<ext> (the
 * customer's file name is never used in the path), staff see them only through
 * a signed link that expires after SIGNED_URL_SECONDS. The AI and Slack never
 * receive a file or its name.
 */
export const CUSTOMER_BUCKET = 'customer-attachments';
export const RULE_FILES_BUCKET = 'rule-files';
export const CUSTOMER_MAX_BYTES = 8 * 1024 * 1024;
export const RULE_FILE_MAX_BYTES = 10 * 1024 * 1024;
/** Files one conversation may send (stops storage abuse). */
export const MAX_ATTACHMENTS_PER_CONVERSATION = 10;
export const SIGNED_URL_SECONDS = 300;

export interface StoredAttachment {
  path: string;
  /** Original file name, shown to staff only (trimmed, max 100 chars). */
  name: string;
  type: string;
  size: number;
}

export interface Sniffed {
  type: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif' | 'application/pdf';
  ext: string;
}

/** Identify a file by its first bytes (never trust the browser's type or name). */
export function sniffFile(bytes: Uint8Array): Sniffed | null {
  const b = (i: number) => bytes[i] ?? -1;
  const ascii = (from: number, len: number) => String.fromCharCode(...bytes.slice(from, from + len));
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return { type: 'image/jpeg', ext: 'jpg' };
  if (b(0) === 0x89 && ascii(1, 3) === 'PNG') return { type: 'image/png', ext: 'png' };
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return { type: 'image/webp', ext: 'webp' };
  if (ascii(0, 4) === 'GIF8') return { type: 'image/gif', ext: 'gif' };
  if (ascii(0, 5) === '%PDF-') return { type: 'application/pdf', ext: 'pdf' };
  return null;
}

/** A display-only name: no path parts or control characters, max 100 chars. */
export function safeFileName(name: string | undefined, fallback: string): string {
  const base = (name ?? '').split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  const clean = base.replace(/[\u0000-\u001f\u007f<>"]/g, '').trim();
  return (clean || fallback).slice(0, 100);
}

export function randomId(): string {
  return crypto.randomUUID().replace(/-/g, '');
}

/** Short-lived links for staff (admin conversation view). Missing files are skipped. */
export async function signAttachments(
  db: SupabaseClient,
  list: StoredAttachment[],
): Promise<(StoredAttachment & { url: string | null })[]> {
  return Promise.all(
    list.map(async (a) => {
      try {
        const { data } = await db.storage.from(CUSTOMER_BUCKET).createSignedUrl(a.path, SIGNED_URL_SECONDS);
        return { ...a, url: data?.signedUrl ?? null };
      } catch {
        return { ...a, url: null };
      }
    }),
  );
}

/**
 * Paths of every customer file in these conversations (null = all conversations),
 * read BEFORE the conversations are deleted so the files can be removed after.
 */
export async function attachmentPathsFor(db: SupabaseClient, conversationIds: string[] | null): Promise<string[]> {
  const paths: string[] = [];
  for (let from = 0; ; from += 1000) {
    let q = db.from('messages').select('attachments').not('attachments', 'is', null);
    if (conversationIds) q = q.in('conversation_id', conversationIds);
    const { data, error } = await q.range(from, from + 999);
    if (error) break;
    const rows = (data ?? []) as { attachments: StoredAttachment[] | null }[];
    for (const r of rows) for (const a of r.attachments ?? []) if (a?.path) paths.push(a.path);
    if (rows.length < 1000) break;
  }
  return paths;
}

/**
 * ★2026-12-10 (leak review): after conversations are deleted, remove every file
 * in their folders (also files uploaded meanwhile). null = the whole bucket.
 */
export async function removeConversationFolders(db: SupabaseClient, conversationIds: string[] | null): Promise<number> {
  const bucket = db.storage.from(CUSTOMER_BUCKET);
  let folders = conversationIds;
  if (!folders) {
    const { data } = await bucket.list('', { limit: 1000 });
    const names = ((data ?? []) as { name: string }[]).map((f) => f.name);
    // Never touch a conversation that still exists (e.g. one started just now).
    const { data: alive } = names.length
      ? await db.from('conversations').select('id').in('id', names)
      : { data: [] };
    const keep = new Set(((alive ?? []) as { id: string }[]).map((r) => r.id));
    folders = names.filter((n) => !keep.has(n));
  }
  let left = 0;
  for (const folder of folders) {
    const { data } = await bucket.list(folder, { limit: 1000 });
    const paths = ((data ?? []) as { name: string }[]).map((f) => `${folder}/${f.name}`);
    if (!paths.length) continue;
    const { error } = await bucket.remove(paths);
    if (error) {
      left += paths.length;
      console.error(`[attachments] could not remove ${paths.length} file(s) in a cleared conversation`);
    }
  }
  return left;
}

/** Remove stored customer files (best effort, 100 per call). */
export async function removeAttachments(db: SupabaseClient, paths: string[]): Promise<void> {
  for (let i = 0; i < paths.length; i += 100) {
    try {
      await db.storage.from(CUSTOMER_BUCKET).remove(paths.slice(i, i + 100));
    } catch {
      /* a leftover file is still private; never block the clear-out */
    }
  }
}
