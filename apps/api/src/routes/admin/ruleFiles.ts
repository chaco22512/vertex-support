import type { Context } from 'hono';
import type { AppEnv } from '../../types';
import { RULE_FILES_BUCKET, RULE_FILE_MAX_BYTES, randomId, sniffFile } from '../../lib/attachments';

/**
 * POST /api/admin/rule-files — ★2026-12-10 a guide image or PDF for a rule
 * (multipart field "file"). Knowledge / Review access. Stored in the PUBLIC
 * bucket under a random name (anyone with the link can open it — approved
 * guides only, never customer data; the editor says so). Returns the link,
 * which the editor adds to the rule's Links. Logged in admin_action_log.
 */
export async function uploadRuleFile(c: Context<AppEnv>): Promise<Response> {
  const deps = c.get('deps');
  const staff = c.get('staff');
  const len = Number(c.req.header('content-length') ?? 0);
  if (len > RULE_FILE_MAX_BYTES + 64 * 1024) return c.json({ error: 'too_large', message: 'Files must be under 10 MB.' }, 413);
  const body = await c.req.parseBody().catch(() => null);
  const file = body?.file;
  if (!file || typeof file === 'string') return c.json({ error: 'invalid_body' }, 400);
  if (file.size > RULE_FILE_MAX_BYTES) return c.json({ error: 'too_large', message: 'Files must be under 10 MB.' }, 413);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffFile(bytes);
  if (!kind)
    return c.json({ error: 'unsupported_type', message: 'Use a JPG, PNG, WebP or GIF image, or a PDF.' }, 415);

  const path = `${randomId()}.${kind.ext}`;
  const up = await deps.db.storage.from(RULE_FILES_BUCKET).upload(path, bytes, { contentType: kind.type, upsert: false });
  if (up.error) return c.json({ error: 'server_error', message: 'Upload failed. Please try again.' }, 500);
  const url = deps.db.storage.from(RULE_FILES_BUCKET).getPublicUrl(path).data.publicUrl;

  await deps.db.from('admin_action_log').insert({
    action: 'rule_file_upload',
    detail: { url, type: kind.type, size: bytes.length },
    done_by: staff.userId,
    done_by_name: staff.name,
  });
  return c.json({ url, type: kind.type });
}
