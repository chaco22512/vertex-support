import { describe, expect, it } from 'vitest';
import { isValidRuleLink, linksForLanguage, parseRuleLink } from './ruleLinks';

describe('language-tagged rule links (2026-12-05)', () => {
  const links = [
    'id: https://youtu.be/ID',
    'en: https://youtu.be/EN',
    'vi: https://drive.google.com/file/d/VI/view',
    'https://example.com/for-everyone',
  ];

  it('parses plain and tagged links; rejects unknown codes and non-links', () => {
    expect(parseRuleLink('https://a.b/c')).toEqual({ lang: null, url: 'https://a.b/c' });
    expect(parseRuleLink(' ID :  https://a.b/c ')).toEqual({ lang: 'id', url: 'https://a.b/c' });
    expect(isValidRuleLink('fr: https://a.b/c')).toBe(false);
    expect(isValidRuleLink('id: not-a-link')).toBe(false);
    expect(isValidRuleLink('hello')).toBe(false);
  });

  it('gives a customer their language + English + links for everyone', () => {
    expect(linksForLanguage(links, 'id').map((l) => l.url)).toEqual([
      'https://youtu.be/ID',
      'https://youtu.be/EN',
      'https://example.com/for-everyone',
    ]);
    expect(linksForLanguage(links, 'tl').map((l) => l.url)).toEqual([
      'https://youtu.be/EN',
      'https://example.com/for-everyone',
    ]);
  });

  it('keeps every tagged link when neither their language nor English is there', () => {
    expect(linksForLanguage(['id: https://youtu.be/ID'], 'ne').map((l) => l.url)).toEqual(['https://youtu.be/ID']);
  });
});
