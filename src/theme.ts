import { el } from './controls';
import { tr } from './i18n';

/** The colours of each theme are in themes.css, under the same id. */
export const THEMES = [
  { id: 'festival', name: tr('Festival'), text: tr('Vrolijk en zonnig') },
  { id: 'platenhoes', name: tr('Platenhoes'), text: tr('Mosterdgeel met diepe kleuren') },
  { id: 'bamboe', name: tr('Bamboe'), text: tr('Zacht groen') },
  { id: 'partituur', name: tr('Partituur'), text: tr('Wit papier, rood en zwart') },
  { id: 'nachtclub', name: tr('Nachtclub'), text: tr('Donker met felle lichten') },
  { id: 'diepzee', name: tr('Diepzee'), text: tr('Donker en rustig') },
] as const;
export type ThemeId = (typeof THEMES)[number]['id'];

/** index.html also reads this item, so the page opens in the right colours. */
const STORAGE_KEY = 'musictutor.thema';

export const themeOr = (stored: unknown): ThemeId =>
  THEMES.find((t) => t.id === stored)?.id ?? 'festival';

const listeners: ((theme: ThemeId) => void)[] = [];
let current: ThemeId = 'festival';

function apply(theme: ThemeId) {
  current = theme;
  document.documentElement.dataset.theme = theme;
  listeners.forEach((l) => l(theme));
}

export function loadTheme() {
  let stored: unknown = null;
  try {
    stored = localStorage.getItem(STORAGE_KEY);
  } catch {
    // Without storage you start in the first theme.
  }
  apply(themeOr(stored));
}

function setTheme(theme: ThemeId) {
  apply(theme);
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // The theme then only lasts until you close the page.
  }
}

let pickers = 0;

/** All themes, each shown in its own colours. Several pickers stay in step. */
export function createThemePicker() {
  const group = `thema-${++pickers}`;
  const element = el('div', 'themes');
  element.setAttribute('role', 'radiogroup');
  element.setAttribute('aria-label', tr('Thema'));
  const inputs = THEMES.map(({ id, name, text }) => {
    const input = el('input');
    input.type = 'radio';
    input.name = group;
    input.value = id;
    input.addEventListener('change', () => setTheme(id));
    const colors = el('span', 'theme-colors', el('i'), el('i'), el('i'), el('i'));
    colors.dataset.theme = id;
    const label = el('label', 'theme', input, colors, el('span', 'theme-name', name));
    label.title = text;
    element.append(label);
    return input;
  });
  const show = (theme: ThemeId) =>
    inputs.forEach((input) => (input.checked = input.value === theme));
  listeners.push(show);
  show(current);
  return element;
}
