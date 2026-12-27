/** Every language in its own words, for the picker on the first page. */
export const LANGUAGES = [
  { id: 'nl', name: 'Nederlands' },
  { id: 'en', name: 'English' },
  { id: 'de', name: 'Deutsch' },
  { id: 'fr', name: 'Français' },
  { id: 'es', name: 'Español' },
] as const;
export type Language = (typeof LANGUAGES)[number]['id'];

/** The order of the translations behind each Dutch text in the files under texts/. */
export const TRANSLATED = ['en', 'de', 'fr', 'es'] as const satisfies Language[];

const STORAGE_KEY = 'musictutor.taal';

export const isLanguage = (id: unknown): id is Language => LANGUAGES.some((l) => l.id === id);

/** What you chose, or else what your browser asks for. Whoever used the app before knows it in Dutch. */
export function pickLanguage(stored: unknown, usedBefore: boolean, wanted: readonly string[]): Language {
  if (isLanguage(stored)) return stored;
  if (usedBefore) return 'nl';
  return wanted.map((w) => w.slice(0, 2).toLowerCase()).find(isLanguage) ?? 'en';
}

function loadLanguage(): Language {
  // Tests run without a page, and check the Dutch texts.
  if (typeof document === 'undefined') return 'nl';
  let picked: Language;
  try {
    const usedBefore = Object.keys(localStorage).some((key) => key.startsWith('musictutor.'));
    picked = pickLanguage(localStorage.getItem(STORAGE_KEY), usedBefore, navigator.languages);
    // Remembered right away, because from now on you have used the app before.
    localStorage.setItem(STORAGE_KEY, picked);
  } catch {
    picked = pickLanguage(null, false, navigator.languages);
  }
  document.documentElement.lang = picked;
  return picked;
}

export const language = loadLanguage();

/** Opens the page again in another language. Everything you made is stored and stays. */
export function setLanguage(next: Language) {
  if (next === language) return;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    return;
  }
  location.reload();
}

export type Rows = Record<string, string[]>;
/** Dutch text → its translations, one file for each part of the app. */
export const TEXT_FILES = import.meta.glob<Rows>('./texts/*.json', { eager: true, import: 'default' });
const ROWS: Rows = Object.assign({}, ...Object.values(TEXT_FILES));

/**
 * The text in the chosen language, with the values in the places {0}, {1} and so on.
 * Write the Dutch text here and its translations in texts/. When one Dutch word needs two
 * translations, put a note after a bar that nobody sees: 'Spanning|harmonie'.
 */
export function tr(dutch: string, ...values: unknown[]): string {
  const column = TRANSLATED.indexOf(language as (typeof TRANSLATED)[number]);
  const text = ROWS[dutch]?.[column] ?? dutch.split('|')[0];
  return values.length ? text.replace(/\{(\d)\}/g, (_, i) => String(values[i])) : text;
}

/** For a name in the middle of a sentence. German nouns keep their capital. */
export const low = (text: string) => (language === 'de' ? text : text.toLowerCase());

/** A number with the decimal sign of the language. */
export const decimal = (value: number, digits: number) => {
  const text = value.toFixed(digits);
  return language === 'en' ? text : text.replace('.', ',');
};
