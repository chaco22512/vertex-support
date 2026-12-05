/**
 * ★2026-12-05 language-tagged rule links. A line in a rule's Links may start
 * with a chat language code ("id: https://…") — the bot then gives that link
 * only to customers in that language, plus the English one. Lines without a
 * code go to everyone (as before).
 */

export const LINK_LANGUAGES: Record<string, string> = {
  en: 'English',
  id: 'Indonesian',
  tl: 'Tagalog',
  ne: 'Nepali',
  vi: 'Vietnamese',
  ja: 'Japanese',
};

const TAGGED = /^([a-z]{2})\s*:\s*(\S+)$/i;
const HTTP = /^https?:\/\/\S+$/i;

export interface RuleLink {
  /** Chat language code, or null = for everyone. */
  lang: string | null;
  url: string;
}

/** Parse one Links line; null when it is not a usable link. */
export function parseRuleLink(line: string): RuleLink | null {
  const s = line.trim();
  const m = TAGGED.exec(s);
  if (m && !/^https?$/i.test(m[1]!)) {
    const lang = m[1]!.toLowerCase();
    if (!(lang in LINK_LANGUAGES) || !HTTP.test(m[2]!)) return null;
    return { lang, url: m[2]! };
  }
  return HTTP.test(s) ? { lang: null, url: s } : null;
}

export function isValidRuleLink(line: string): boolean {
  return parseRuleLink(line) !== null;
}

/**
 * The links one customer should get: links for everyone, the ones tagged with
 * their language, and the English ones. If nothing is tagged with their
 * language or English, every tagged link is kept (nothing is lost).
 */
export function linksForLanguage(links: readonly string[], language: string | null | undefined): RuleLink[] {
  const parsed = links.map(parseRuleLink).filter((l): l is RuleLink => l !== null);
  if (!language) return parsed;
  const lang = language.toLowerCase();
  const tagged = parsed.filter((l) => l.lang !== null);
  const wanted = tagged.filter((l) => l.lang === lang || l.lang === 'en');
  const keep = wanted.length > 0 ? new Set(wanted) : new Set(tagged);
  return parsed.filter((l) => l.lang === null || keep.has(l));
}
