import type { ViewId } from './app';
import { el, svg } from './controls';
import { createLanguagePicker } from './language-picker';
import { createThemePicker } from './theme';
import { tr } from './i18n';

export type PartView = Exclude<ViewId, 'start'>;

export const VIEW_NAMES: Record<ViewId, string> = {
  start: tr('Start|pagina'),
  opbouw: tr('Opbouw'),
  harmonie: tr('Harmonie'),
  synthesizer: tr('Synthesizer'),
  elektronica: tr('Elektronica'),
  vrij: tr('Vrij spelen'),
  soundscaping: 'Soundscaping',
  modulair: tr('Modulair'),
};
export const VIEWS = Object.keys(VIEW_NAMES) as ViewId[];

const TEXTS: Record<PartView, string> = {
  opbouw: tr('Zet intro, couplet en refrein op een rij en bepaal waar het losbarst.'),
  harmonie: tr('Kies akkoorden en teken er een bas en een melodie bij.'),
  synthesizer: tr('Draai aan de knoppen tot je partij klinkt zoals jij wilt.'),
  elektronica: tr('Kijk in de synth en zie hoe elk onderdeel de klank maakt.'),
  vrij: tr('Dobbel een patroon, wissel akkoorden en speel eroverheen.'),
  soundscaping: tr('Bouw een landschap van geluid dat vanzelf blijft bewegen.'),
  modulair: tr('Laat een sequencer instrumenten starten en verbind alles met kabels.'),
};

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/* Drawings of 220 by 150, and one behind the whole tile. a is the darkest shade, b sits in between, c is the lightest. */

const DRAWINGS: Record<PartView, () => string> = {
  // The energy of each section, with its layers below.
  opbouw: () =>
    [34, 58, 96, 50, 112, 30]
      .map((h, i) => {
        const x = 8 + i * 36;
        const layers = [5, 3, 1].filter((need) => h > need * 18).length;
        return `<rect class="${i === 4 ? 'a' : 'b'}" x="${x}" y="${116 - h}" width="32" height="${h}" rx="4"/>
          ${range(layers + 1).map((l) => `<rect class="c" x="${x}" y="${120 + l * 9}" width="32" height="6" rx="2"/>`).join('')}`;
      })
      .join(''),
  // Three chords as stacked notes, and a melody above.
  harmonie: () =>
    `${range(8).map((i) => `<rect class="b" x="0" y="${14 + i * 17}" width="220" height="1.5"/>`).join('')}
    ${[
      [6, 100], [6, 83], [6, 117], [78, 83], [78, 66], [78, 117], [150, 100], [150, 66], [150, 117],
    ]
      .map(([x, y]) => `<rect class="c" x="${x}" y="${y}" width="66" height="13" rx="4"/>`)
      .join('')}
    ${[[6, 32, 30], [42, 15, 30], [78, 32, 48], [132, 49, 12], [150, 32, 66]]
      .map(([x, y, w]) => `<rect class="a" x="${x}" y="${y}" width="${w}" height="13" rx="4"/>`)
      .join('')}`,
  synthesizer: () =>
    [
      [52, 50, 38, -60], [148, 44, 30, 40], [196, 104, 20, -20], [120, 112, 24, 100], [58, 124, 18, 10],
    ]
      .map(
        ([x, y, r, turn]) =>
          `<circle class="b" cx="${x}" cy="${y}" r="${r + 7}"/><circle class="a" cx="${x}" cy="${y}" r="${r}"/>
          <rect class="c" x="${x - 2.5}" y="${y - r + 4}" width="5" height="${r * 0.55}" rx="2.5" transform="rotate(${turn} ${x} ${y})"/>`,
      )
      .join(''),
  // A round oscillator, a filter and an amplifier, wired together.
  elektronica: () =>
    `<path class="wire" d="M-20 48H36M96 48H150V104H96M44 104H18V170M150 48H240"/>
    <circle class="c" cx="66" cy="48" r="30"/><path class="wire" d="M48 48q9 -20 18 0t18 0"/>
    <rect class="a" x="124" y="58" width="52" height="34" rx="4"/><path class="wire light" d="M132 68h18q10 0 14 16"/>
    <path class="c" d="M96 74v60L44 104z"/>
    <circle class="a" cx="150" cy="48" r="5"/><circle class="a" cx="200" cy="48" r="5"/>`,
  // The grid of the playground above a few piano keys.
  vrij: () =>
    `${range(4)
      .flatMap((row) =>
        range(8).map((col) => {
          const on = [3, 1, 2, 0, 1, 3, 2, 0][col] === row;
          return `<rect class="${on ? 'a' : 'b'}" x="${2 + col * 27}" y="${2 + row * 21}" width="23" height="17" rx="5"/>`;
        }),
      )
      .join('')}
    ${range(8).map((i) => `<rect class="c" x="${2 + i * 27}" y="92" width="25" height="70" rx="3"/>`).join('')}
    ${[0, 1, 3, 4, 5].map((i) => `<rect class="a" x="${21 + i * 27}" y="92" width="15" height="36" rx="2"/>`).join('')}`,
  // Steps of a sequencer, with cables to two instruments.
  modulair: () =>
    `${range(8).map((i) => `<rect class="${i % 3 ? 'b' : 'a'}" x="${2 + i * 27}" y="14" width="23" height="24" rx="5"/>`).join('')}
    ${[[4, 'c'], [116, 'b']].map(([x, c]) => `<rect class="${c}" x="${x}" y="88" width="100" height="80" rx="8"/>`).join('')}
    <path class="wire" d="M13 38C13 74 40 62 40 102M94 38C94 92 152 50 152 102"/>
    ${[40, 152].map((x) => `<circle class="a" cx="${x}" cy="104" r="8"/>`).join('')}
    ${[76, 188].map((x) => `<circle class="a" cx="${x}" cy="122" r="16"/><rect class="c" x="${x - 2}" y="109" width="4" height="11" rx="2"/>`).join('')}`,
  soundscaping: () =>
    `<circle class="c" cx="352" cy="46" r="28"/>
    <path class="b" d="M0 132C80 118 150 138 220 104S300 62 340 88S410 60 440 72V160H0z"/>
    <path class="mid" d="M0 142C90 126 170 150 250 118S360 96 440 112V160H0z"/>
    <path class="a" d="M0 152C110 136 210 156 300 134S400 128 440 134V160H0z"/>`,
};

/** The first page: choose what to work on, and how the app looks. */
export function createStartView(open: (view: PartView) => void) {
  const tile = (view: PartView) => {
    const text = el(
      'span',
      'tile-text',
      el('strong', '', VIEW_NAMES[view]),
      el('span', '', TEXTS[view]),
    );
    const drawing = svg(
      `<svg viewBox="0 0 ${view === 'soundscaping' ? '440 160' : '220 150'}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${DRAWINGS[view]()}</svg>`,
    );
    const button = el('button', 'tile', text, drawing);
    button.type = 'button';
    button.dataset.view = view;
    button.addEventListener('click', () => open(view));
    return button;
  };
  const group = (name: string, ...views: PartView[]) =>
    el('section', '', el('h3', '', name), el('div', 'tiles', ...views.map(tile)));
  return el(
    'div',
    'view start',
    el(
      'div',
      'welcome',
      el(
        'div',
        '',
        el('h2', '', tr('Wat ga je maken?')),
        el('p', '', tr('Werk aan je eigen nummer, ontdek hoe klank ontstaat of speel gewoon wat.')),
      ),
      el(
        'div',
        'choices-start',
        el('div', '', el('h3', '', tr('Kies je taal')), createLanguagePicker()),
        el('div', '', el('h3', '', tr('Kies je thema')), createThemePicker()),
      ),
    ),
    group(tr('Je nummer'), 'opbouw', 'harmonie', 'synthesizer'),
    group(tr('Ontdekken en spelen'), 'elektronica', 'modulair', 'vrij', 'soundscaping'),
  );
}
