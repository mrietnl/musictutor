import { describe, expect, it } from 'vitest';
import { TEXT_FILES, TRANSLATED, decimal, low, pickLanguage, tr } from './i18n';

const files = Object.entries(TEXT_FILES);
const known = new Set(files.flatMap(([, rows]) => Object.keys(rows)));
const code = Object.entries(
  import.meta.glob<string>(['./*.ts', '!./*.test.ts'], { eager: true, query: '?raw', import: 'default' }),
).filter(([path]) => path !== './i18n.ts');
const places = (text: string) => (text.match(/\{\d\}/g) ?? []).sort().join('');
const unquote = (text: string) => text.replace(/\\(.)/g, '$1');

describe('translations', () => {
  it('has a translation for every text in the code', () => {
    const missing = code.flatMap(([path, source]) =>
      [...source.matchAll(/\btr\(\s*'((?:[^'\\]|\\.)*)'/g)]
        .map((m) => unquote(m[1]))
        .filter((text) => !known.has(text))
        .map((text) => `${path}: ${text}`),
    );
    expect(missing).toEqual([]);
  });

  it('only has texts that the code still uses', () => {
    const all = unquote(code.map(([, source]) => source).join('\n'));
    expect([...known].filter((text) => !all.includes(`'${text}'`))).toEqual([]);
  });

  it('has every language, with the same places for values', () => {
    const wrong = files.flatMap(([path, rows]) =>
      Object.entries(rows)
        .filter(
          ([dutch, texts]) =>
            texts.length !== TRANSLATED.length ||
            texts.some((t) => !t.trim() || places(t) !== places(dutch)),
        )
        .map(([dutch]) => `${path}: ${dutch}`),
    );
    expect(wrong).toEqual([]);
  });

  it('has each text once', () => {
    expect(files.reduce((n, [, rows]) => n + Object.keys(rows).length, 0)).toBe(known.size);
  });
});

describe('language', () => {
  it('keeps your choice, and Dutch for whoever used the app before', () => {
    expect(pickLanguage('fr', true, ['de'])).toBe('fr');
    expect(pickLanguage(null, true, ['de'])).toBe('nl');
  });
  it('follows the browser, or else speaks English', () => {
    expect(pickLanguage(null, false, ['pl', 'es-MX', 'en'])).toBe('es');
    expect(pickLanguage('xx', false, ['pl'])).toBe('en');
  });
  it('fills in values and hides notes', () => {
    expect(tr('{1} na {0}', 'a', 'b')).toBe('b na a');
    expect(tr('Spanning|harmonie')).toBe('Spanning');
    expect(low('Couplet')).toBe('couplet');
    expect(decimal(1.25, 1)).toMatch(/^1,[23]$/);
  });
});
