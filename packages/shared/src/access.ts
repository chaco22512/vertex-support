/**
 * ★2026-12-01: which admin pages a staff member may open (per-person checkboxes).
 * Admins always open every page. "Staff" (staff management) and Inbox "Clear out"
 * are admin-only and never grantable.
 */
export const STAFF_PAGES = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'inbox', label: 'Inbox' },
  { key: 'knowledge', label: 'Knowledge' },
  { key: 'topics', label: 'Topics' },
  { key: 'topic_codes', label: 'Topic codes' },
  { key: 'review', label: 'Review queue' },
  { key: 'history', label: 'Change history' },
  { key: 'ai_behaviour', label: 'AI behaviour' },
  { key: 'ai_diagnostics', label: 'AI diagnostics' },
] as const;

export type StaffPageKey = (typeof STAFF_PAGES)[number]['key'];

/** What a staff member could open before per-page access existed. */
export const DEFAULT_STAFF_PAGES: StaffPageKey[] = ['dashboard', 'inbox'];

const KEYS = new Set<string>(STAFF_PAGES.map((p) => p.key));

export function isStaffPageKey(v: string): v is StaffPageKey {
  return KEYS.has(v);
}

/** May this person open the page? Admins: always. Staff: if ticked. */
export function canOpenPage(
  who: { role: string; pages?: readonly string[] | null } | null | undefined,
  page: StaffPageKey,
): boolean {
  if (!who) return false;
  if (who.role === 'admin') return true;
  return (who.pages ?? DEFAULT_STAFF_PAGES).includes(page);
}
