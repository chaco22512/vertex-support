import { describe, expect, it } from 'vitest';
import { detectLanguage, getMessages, languageOrder, SUPPORTED_LANGUAGES } from './index';
import { en } from './en';

describe('detectLanguage', () => {
  it('maps region locales to supported codes', () => {
    expect(detectLanguage('ne-NP')).toBe('ne');
    expect(detectLanguage('vi')).toBe('vi');
    expect(detectLanguage('fil-PH')).toBe('tl'); // Filipino → Tagalog
    expect(detectLanguage('fr-FR')).toBe('en'); // unsupported → en
    expect(detectLanguage(undefined)).toBe('en');
  });
});

describe('languageOrder', () => {
  it('puts the detected language first', () => {
    const order = languageOrder('vi');
    expect(order[0]).toBe('vi');
    expect(order).toHaveLength(SUPPORTED_LANGUAGES.length);
    expect(new Set(order).size).toBe(SUPPORTED_LANGUAGES.length);
  });
});

describe('locale completeness', () => {
  const uiKeys = Object.keys(en.ui).sort();
  const catKeys = Object.keys(en.categories).sort();
  const subKeys = Object.keys(en.subQuestions).sort();

  for (const lang of SUPPORTED_LANGUAGES) {
    it(`${lang} has all keys with matching sub-question counts`, () => {
      const m = getMessages(lang);
      expect(Object.keys(m.ui).sort()).toEqual(uiKeys);
      expect(Object.keys(m.categories).sort()).toEqual(catKeys);
      expect(Object.keys(m.subQuestions).sort()).toEqual(subKeys);
      for (const id of subKeys) {
        expect(m.subQuestions[id]!.length).toBe(en.subQuestions[id]!.length);
      }
    });
  }
});

describe('Japanese (2026-12-05)', () => {
  it('is offered last, and first for a Japanese browser', () => {
    expect(SUPPORTED_LANGUAGES.at(-1)).toBe('ja');
    expect(detectLanguage('ja-JP')).toBe('ja');
    expect(languageOrder('ja')[0]).toBe('ja');
  });

  it('has every UI string, tile label and sample-question list that English has', () => {
    const en = getMessages('en');
    const ja = getMessages('ja');
    for (const k of Object.keys(en.ui)) expect(ja.ui[k as keyof typeof en.ui], k).toBeTruthy();
    for (const k of Object.keys(en.categories)) expect(ja.categories[k], k).toBeTruthy();
    for (const k of Object.keys(en.subQuestions)) expect(ja.subQuestions[k]?.length, k).toBe(en.subQuestions[k]!.length);
  });
});
