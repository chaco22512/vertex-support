import { Hono } from 'hono';
import type { ApiBindings, AppEnv, Deps } from './types';
import { runReminders } from './lib/reminders';
import { corsMiddleware } from './middleware/cors';
import { rateLimitMiddleware } from './middleware/rateLimit';
import { sessionMiddleware } from './middleware/session';
import { defaultDeps } from './lib/deps';
import { createConversation } from './routes/conversations';
import { postTopic } from './routes/topic';
import { listAiDiagnostics } from './routes/admin/aiDiagnostics';
import { getKbHealth } from './routes/admin/kbHealth';
import { getAiUsage } from './routes/admin/aiUsage';
import { listTopicCodes, putTopicCode } from './routes/admin/topicCodes';
import {
  getAiBehaviour,
  getVersion,
  publishVersion,
  restoreVersion,
  saveVersion,
  tryBehaviour,
} from './routes/admin/aiBehaviour';
import {
  archiveAll,
  bulkStatus,
  deleteArchived,
  disableView,
  listSnapshots,
  restoreSnapshot,
  undoSnapshot,
} from './routes/admin/rulesBulk';
import { getMessages, postMessage } from './routes/messages';
import { postContact } from './routes/contact';
import { postFeedback } from './routes/feedback';
import { adminOnly, authMiddleware, requirePage } from './middleware/auth';
import { postForm } from './routes/form';
import { uploadRuleFile } from './routes/admin/ruleFiles';
import { postAttachment } from './routes/attachment';
import {
  clearConversations,
  countConversations,
  getSettings,
  listAdminActions,
  putSettings,
} from './routes/admin/clearOut';
import {
  aiDraft,
  getConversation,
  listConversations,
  patchConversation,
  putDraft,
  replyConversation,
  translate,
} from './routes/admin/conversations';
import { approveRules, createRule, listRules, splitRule, updateRule } from './routes/admin/rules';
import { applyImport, exportRules, previewImport, undoImport } from './routes/admin/rulesCsv';
import { createStaff, deleteStaff, listStaff, updateStaff } from './routes/admin/staff';
import { listChangelog } from './routes/admin/changelog';
import {
  createTile,
  getPublicMenu,
  listTileChangelog,
  listTiles,
  reorderTiles,
  saveTileInstructions,
  translateTile,
  updateTile,
} from './routes/admin/tiles';

/**
 * Build the chat API (§9). `makeDeps` is injectable so tests can supply mock
 * db / llm / kv without touching the network.
 */
export function createApp(makeDeps: (env: ApiBindings) => Deps = defaultDeps) {
  const app = new Hono<AppEnv>();

  app.use('*', corsMiddleware());
  app.use('*', async (c, next) => {
    c.set('deps', makeDeps(c.env));
    await next();
  });

  app.get('/health', (c) => c.json({ status: 'ok', service: 'vertex-support-api' }));
  app.post('/api/conversations', createConversation);
  // ★2026-11-14: the chat menu (CS-managed tiles). Public, read-only.
  app.get('/api/menu', getPublicMenu);

  // Session-scoped routes: resolve the conversation from the token, then apply the
  // KV-backed rate limit ONLY to mutating (POST) routes. GET /messages is the 5s
  // chat poll — a read-only DB fetch — and must NOT hit the KV counter, which
  // wrote to KV on every request and blew the 1000/day put limit (fixed-window
  // counter puts once per allowed request). Reads carry no LLM/cost, so a KV
  // write-limit on them is both wasteful and the cause of the incident.
  const session = new Hono<AppEnv>();
  session.use('*', sessionMiddleware);
  session.get('/messages', getMessages);
  session.post('/messages', rateLimitMiddleware, postMessage);
  session.post('/contact', rateLimitMiddleware, postContact);
  session.post('/feedback', rateLimitMiddleware, postFeedback);
  session.post('/topic', rateLimitMiddleware, postTopic);
  session.post('/form', rateLimitMiddleware, postForm);
  session.post('/attachments', rateLimitMiddleware, postAttachment);
  app.route('/api/conversations/:token', session);

  // Admin API (§7/§9): JWT-authenticated. Knowledge & staff are admin-only.
  const admin = new Hono<AppEnv>();
  admin.use('*', authMiddleware);
  // ★2026-12-01: per-page access (Staff → page checkboxes). Admins pass every
  // gate; "Staff" and Inbox "Clear out" stay admin-only.
  const inbox = requirePage('inbox');
  const knowledge = requirePage('knowledge');
  const kbOrReview = requirePage('knowledge', 'review');
  // The conversation screen opens the rules an AI reply was based on.
  const rulesRead = requirePage('knowledge', 'review', 'inbox');
  const history = requirePage('history');
  const aiDiag = requirePage('ai_diagnostics');
  const topics = requirePage('topics');
  const topicCodes = requirePage('topic_codes');
  const aiBehaviour = requirePage('ai_behaviour');
  // Who am I: the browser resolves the signed-in staff profile (role gate) here,
  // via the service client, instead of a browser-side RLS read.
  admin.get('/me', (c) => c.json({ staff: c.get('staff') }));
  // The Dashboard counts conversations too.
  admin.get('/conversations', requirePage('inbox', 'dashboard'), listConversations);
  admin.get('/conversations/count', adminOnly, countConversations);
  admin.post('/conversations/clear-out', adminOnly, clearConversations);
  admin.get('/admin-actions', history, listAdminActions);
  admin.get('/settings', adminOnly, getSettings);
  admin.put('/settings', adminOnly, putSettings);
  admin.get('/conversations/:id', inbox, getConversation);
  admin.patch('/conversations/:id', inbox, patchConversation);
  admin.post('/conversations/:id/reply', inbox, replyConversation);
  admin.post('/conversations/:id/translate', inbox, translate);
  admin.post('/conversations/:id/ai-draft', inbox, aiDraft);
  admin.put('/conversations/:id/draft', inbox, putDraft);
  admin.get('/rules', rulesRead, listRules);
  admin.get('/rules/export', knowledge, exportRules);
  admin.post('/rule-files', kbOrReview, uploadRuleFile);
  admin.post('/rules', knowledge, createRule);
  admin.post('/rules/approve', kbOrReview, approveRules);
  admin.post('/rules/import/preview', knowledge, previewImport);
  admin.post('/rules/import/apply', knowledge, applyImport);
  admin.post('/rules/import/undo', knowledge, undoImport);
  admin.post('/rules/disable-view', knowledge, disableView);
  admin.post('/rules/bulk-status', knowledge, bulkStatus);
  admin.post('/rules/archive-all', knowledge, archiveAll);
  admin.post('/rules/delete-archived', knowledge, deleteArchived);
  admin.get('/rules/snapshots', knowledge, listSnapshots);
  admin.post('/rules/snapshots/:id/undo', knowledge, undoSnapshot);
  admin.post('/rules/snapshots/:id/restore', knowledge, restoreSnapshot);
  admin.post('/rules/:id/split', kbOrReview, splitRule);
  admin.patch('/rules/:id', kbOrReview, updateRule);
  admin.get('/staff', adminOnly, listStaff);
  admin.post('/staff', adminOnly, createStaff);
  admin.patch('/staff/:id', adminOnly, updateStaff);
  admin.delete('/staff/:id', adminOnly, deleteStaff);
  admin.get('/changelog', history, listChangelog);
  admin.get('/ai-diagnostics', aiDiag, listAiDiagnostics);
  admin.get('/tiles', topics, listTiles);
  admin.post('/tiles', topics, createTile);
  admin.post('/tiles/order', topics, reorderTiles);
  admin.post('/tiles/translate', topics, translateTile);
  admin.get('/tiles/changelog', history, listTileChangelog);
  admin.put('/tiles/:id', topics, updateTile);
  admin.post('/tiles/:id/instructions', topics, saveTileInstructions);
  admin.get('/topic-codes', topicCodes, listTopicCodes);
  admin.put('/topic-codes/:code', topicCodes, putTopicCode);
  admin.get('/kb-health', getKbHealth);
  admin.get('/ai-usage', getAiUsage);
  admin.get('/ai-behaviour', aiBehaviour, getAiBehaviour);
  admin.get('/ai-behaviour/versions/:id', aiBehaviour, getVersion);
  admin.post('/ai-behaviour/versions', aiBehaviour, saveVersion);
  admin.post('/ai-behaviour/versions/:id/publish', aiBehaviour, publishVersion);
  admin.post('/ai-behaviour/versions/:id/restore', aiBehaviour, restoreVersion);
  admin.post('/ai-behaviour/try', aiBehaviour, tryBehaviour);
  app.route('/api/admin', admin);

  return app;
}

const app = createApp();

/**
 * Worker entry: HTTP via Hono, plus an hourly Cron trigger (§8) that re-notifies
 * Slack about escalations nearing or past their reply deadline.
 */
export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledEvent, env: ApiBindings, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(runReminders(defaultDeps(env), Date.now()));
  },
};
