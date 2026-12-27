import { el } from './controls';
import { LANGUAGES, language, setLanguage, tr } from './i18n';

/** All languages, each by its own name. Choosing one opens the page again. */
export function createLanguagePicker() {
  const element = el('div', 'languages');
  element.setAttribute('role', 'group');
  element.setAttribute('aria-label', tr('Kies je taal'));
  for (const { id, name } of LANGUAGES) {
    const button = el('button', '', name);
    button.type = 'button';
    button.lang = id;
    button.setAttribute('aria-pressed', String(id === language));
    button.addEventListener('click', () => setLanguage(id));
    element.append(button);
  }
  return element;
}
