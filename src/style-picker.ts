import type { App } from './app';
import { el } from './controls';
import { STYLES, STYLE_IDS, type StyleId } from './rhythms';
import { tr } from './i18n';

export const styleOptions = () => STYLE_IDS.map((id) => new Option(STYLES[id].name, id));

/** The drum style of the song. The tempo stays yours; the list says what is usual. */
export function stylePicker(app: App) {
  const select = el('select');
  select.setAttribute('aria-label', tr('Stijl van het ritme'));
  select.append(
    ...STYLE_IDS.map((id) => new Option(tr('{0} (rond {1})', STYLES[id].name, STYLES[id].bpm), id)),
  );
  select.addEventListener('change', () =>
    app.setSong({ ...app.song, style: select.value as StyleId }),
  );
  return { select, show: () => (select.value = app.song.style) };
}
