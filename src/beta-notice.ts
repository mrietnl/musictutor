import { el } from './controls';
import { tr } from './i18n';

const STORAGE_KEY = 'musictutor.beta';

/** Tells at the first visit that the app is not finished. It stays until you close it. */
export function createBetaNotice() {
  const close = el('button', '', tr('Begrepen'));
  close.type = 'button';
  const element = el(
    'section',
    'beta',
    el(
      'p',
      '',
      el('strong', '', tr('Deze app is een bèta')),
      tr('Er wordt nog aan gewerkt, dus er kunnen fouten in zitten.'),
    ),
    close,
  );
  element.setAttribute('aria-label', tr('Deze app is een bèta'));
  try {
    element.hidden = localStorage.getItem(STORAGE_KEY) === 'gezien';
  } catch {
    // Without storage it shows at every visit.
  }
  close.addEventListener('click', () => {
    element.hidden = true;
    try {
      localStorage.setItem(STORAGE_KEY, 'gezien');
    } catch {
      // It then comes back next time.
    }
  });
  return element;
}
