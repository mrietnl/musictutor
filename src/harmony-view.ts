import type { App } from './app';
import { choice, el } from './controls';
import { loopLetter, sectionName } from './arrange';
import {
  type Chord,
  type ChordKind,
  type Inversion,
  type Mode,
  PROGRESSIONS,
  type Role,
  canSuspend,
  chordName,
  chordTones,
  keyName,
  noteNameIn,
  numeral,
  oftenFollows,
  palette,
  roleOf,
  sameChord,
  tonicNames,
} from './harmony';
import { createRoll } from './roll';
import {
  BARS,
  BPM_RANGE,
  MAX_LOOPS,
  barOf,
  loopInUse,
  removeLoop,
  changeChord,
  changeChords,
  changeKey,
} from './song';
import { BASS_PATTERNS, type BassPattern, suggestBass, suggestMelody } from './phrases';
import { stylePicker } from './style-picker';

const ROLE_NAMES: Record<Role, string> = {
  home: 'Thuis',
  away: 'Weg van huis',
  tension: 'Spanning',
};
const ROLE_TEXT: Record<Role, string> = {
  home: 'Hier komt de muziek tot rust.',
  away: 'Dit akkoord trekt weg van huis en brengt beweging, zonder echt te wringen.',
  tension: 'Dit akkoord wil verder. Je oor verwacht dat het daarna thuiskomt.',
};
const ROLES: Role[] = ['home', 'away', 'tension'];
const PART_TIPS = {
  bas: 'De bas volgt je akkoorden vanzelf. Klik om een noot te zetten, sleep om hem te verplaatsen, dubbelklik om hem te wissen.',
  melodie:
    'Volle noten horen bij het akkoord en klinken rustig. Lichte noten wringen een beetje, dat geeft beweging. Klik, sleep of dubbelklik om noten te zetten, te verplaatsen of te wissen.',
  akkoorden:
    'Deze noten volgen uit de akkoorden hierboven. Kies een andere ligging en kijk hoe ze verschuiven.',
};

function select(label: string, onChange: (value: string) => void) {
  const element = el('select');
  element.setAttribute('aria-label', label);
  element.addEventListener('change', () => onChange(element.value));
  return element;
}
const button = (label: string, onClick: () => void) => {
  const b = el('button', '', label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
};
const option = (value: string, text: string) => new Option(text, value);

export function createHarmonyView(app: App) {
  let bar = 0;

  /* Key, tempo and well-known progressions */

  const tonic = select('Grondtoon', (v) =>
    app.setSong(changeKey(app.song, { ...app.song.key, tonic: Number(v) })),
  );
  const mode = choice<Mode>({
    label: 'Majeur of mineur',
    items: [
      { id: 'major', name: 'Majeur', content: () => 'Majeur' },
      { id: 'minor', name: 'Mineur', content: () => 'Mineur' },
    ],
    onChange: (m) => app.setSong(changeKey(app.song, { ...app.song.key, mode: m })),
  });
  const bpm = el('input');
  bpm.type = 'number';
  bpm.min = String(BPM_RANGE.min);
  bpm.max = String(BPM_RANGE.max);
  bpm.addEventListener('change', () => {
    const value = Math.round(Number(bpm.value)) || app.song.bpm;
    const next = Math.min(BPM_RANGE.max, Math.max(BPM_RANGE.min, value));
    if (next !== app.song.bpm) app.setSong({ ...app.song, bpm: next });
    bpm.value = String(next);
  });
  const known = select('Bekende reeksen', (v) => {
    const { chords } = PROGRESSIONS[app.song.key.mode][Number(v)];
    app.setLoop(changeChords(app.song.key, app.loop, chords));
    bar = 0;
    render();
  });
  /* Loops: sections of the song can each use another one */

  const loops = el('span', 'field');
  const addLoop = button('Kopie maken', () => {
    const { song } = app;
    app.setSong({ ...song, loops: [...song.loops, app.loop] });
    bar = 0;
    app.useLoop(song.loops.length);
  });
  const dropLoop = button('Loop wissen', () => app.setSong(removeLoop(app.song, app.loopIndex)));
  function renderLoops() {
    const { song, loopIndex } = app;
    const picker = choice<string>({
      label: 'Loop',
      items: song.loops.map((_, i) => ({
        id: String(i),
        name: `Loop ${loopLetter(i)}`,
        content: () => loopLetter(i),
      })),
      onChange: (v) => {
        bar = 0;
        app.useLoop(Number(v));
        loops.querySelector<HTMLElement>('input:checked')?.focus();
      },
    });
    picker.show(String(loopIndex));
    const users = song.sections
      .map((s, i) => (s.loop === loopIndex ? sectionName(song.sections, i) : ''))
      .filter(Boolean);
    addLoop.disabled = song.loops.length >= MAX_LOOPS;
    dropLoop.hidden = song.loops.length < 2 || loopInUse(song, loopIndex);
    const usage = el('span', 'usage', users.length ? users.join(', ') : 'nog niet gebruikt');
    loops.replaceChildren('Loop', picker.element, usage);
  }

  const style = stylePicker(app);
  const settings = el(
    'div',
    'settings',
    loops,
    addLoop,
    dropLoop,
    el('span', 'field', 'Toonsoort', tonic, mode.element),
    el('label', 'field', 'Tempo', bpm),
    el('label', 'field', 'Ritme', style.select),
    el('span', 'field', known),
  );

  /* The four bars */

  const bars = Array.from({ length: BARS }, (_, i) => {
    const name = el('strong');
    const detail = el('span');
    const button = el('button', 'bar', el('small', '', `Maat ${i + 1}`), name, detail);
    button.type = 'button';
    button.addEventListener('click', () => {
      bar = i;
      render();
      app.previewChord(i);
    });
    return { button, name, detail };
  });

  /* Choosing a chord */

  const pick = (chord: Chord) => {
    app.setLoop(changeChord(app.song.key, app.loop, bar, chord));
    app.previewChord(bar);
  };
  const groups = el('div', 'palette');
  const kind = choice<ChordKind>({
    label: 'Soort akkoord',
    items: [
      { id: 'triad', name: 'Drieklank', content: () => 'Drieklank' },
      { id: 'seventh', name: 'Septiem', content: () => 'Septiem' },
      { id: 'sus4', name: 'Sus4', content: () => 'Sus4' },
    ],
    onChange: (k) => pick({ ...app.loop.chords[bar], kind: k }),
  });
  const inversion = choice<string>({
    label: 'Ligging',
    items: [
      { id: 'auto', name: 'Vloeiend', content: () => 'Vloeiend' },
      { id: '0', name: 'Grondligging', content: () => 'Grond' },
      { id: '1', name: 'Eerste omkering', content: () => '1e omkering' },
      { id: '2', name: 'Tweede omkering', content: () => '2e omkering' },
    ],
    onChange: (v) =>
      pick({ ...app.loop.chords[bar], inversion: v === 'auto' ? v : (Number(v) as Inversion) }),
  });
  const variants = el(
    'div',
    'variants',
    el('span', 'field', 'Soort', kind.element),
    el('span', 'field', 'Ligging', inversion.element),
  );

  const title = el('h2');
  const text = el('p');
  const link = el('p');
  const tip = el('p', 'try');
  const explanation = el('section', 'explain', title, text, link, tip);

  function explain() {
    const { key } = app.song;
    const { chords } = app.loop;
    const chord = chords[bar];
    const previousBar = (bar + BARS - 1) % BARS;
    const previous = chords[previousBar];
    const role = roleOf(key, chord);
    const tones = chordTones(key, chord);
    title.textContent = `${chordName(key, chord)}: ${ROLE_NAMES[role].toLowerCase()}`;
    text.textContent = `De noten zijn ${tones.map((t) => noteNameIn(key, t)).join(', ')}. ${ROLE_TEXT[role]}`;

    const shared = chordTones(key, previous).filter((t) => tones.includes(t));
    const before = chordName(key, previous);
    if (sameChord(previous, chord))
      link.textContent = `Hetzelfde akkoord als ervoor, dus de harmonie staat even stil.`;
    else if (shared.length > 1)
      link.textContent = `Deelt ${shared.length} noten met ${before} ervoor. Daardoor klinkt de overgang zacht.`;
    else if (shared.length === 1)
      link.textContent = `Deelt één noot met ${before} ervoor. Je hoort een duidelijke stap.`;
    else link.textContent = `Deelt geen noot met ${before} ervoor. Dat geeft een stevige sprong.`;

    if (chord.kind === 'sus4')
      tip.textContent =
        'Sus4 houdt de klank open. Zet dezelfde maat eens terug op drieklank en hoor hoe hij oplost.';
    else if (chord.raised)
      tip.textContent = `De ${noteNameIn(key, tones[1])} valt net buiten ${keyName(key)}. Juist die noot trekt sterk terug naar huis.`;
    else if (bar === BARS - 1 && role !== 'home')
      tip.textContent =
        'De laatste maat eindigt open, dus de lus trekt vanzelf weer naar het begin.';
    else if (bar === BARS - 1)
      tip.textContent =
        'De lus eindigt thuis en klinkt daardoor af. Kies een akkoord met spanning als hij moet doorrollen.';
    else if (bar === 0 && role === 'home')
      tip.textContent =
        'Beginnen thuis geeft houvast. Voor een refrein kun je juist eens weg van huis beginnen.';
    else
      tip.textContent =
        'Zet dit akkoord op Septiem. Eén extra noot maakt het voller en minder stellig.';
  }

  function renderPalette() {
    const { key } = app.song;
    const { chords } = app.loop;
    const previous = chords[(bar + BARS - 1) % BARS];
    const focused = groups.contains(document.activeElement);
    groups.replaceChildren(
      ...ROLES.map((role) => {
        const items = palette(key.mode)
          .filter((c) => roleOf(key, c) === role)
          .map((c) => {
            const current = sameChord(c, chords[bar]);
            const common = oftenFollows(key.mode, previous, c);
            const button = el(
              'button',
              `chord ${role}${common ? ' common' : ''}`,
              el('strong', '', chordName(key, c)),
              el('span', '', numeral(key, c)),
            );
            button.type = 'button';
            button.setAttribute('aria-pressed', String(current));
            if (common) button.title = `Volgt vaak op ${chordName(key, previous)}`;
            button.addEventListener('click', () =>
              pick({ ...c, kind: chords[bar].kind, inversion: chords[bar].inversion }),
            );
            return button;
          });
        return el('div', 'group', el('h3', '', ROLE_NAMES[role]), el('div', 'chords', ...items));
      }),
      el('p', 'legend', `Met stip: volgt vaak op ${chordName(key, previous)}, het akkoord ervoor`),
    );
    if (focused) groups.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
  }

  /* Piano roll with suggestions */

  const roll = createRoll(app);
  const pattern = select('Baslijn voorstellen', (v) => {
    app.setLoop({ ...app.loop, bas: suggestBass(app.song.key, app.loop.chords, v as BassPattern) });
    pattern.value = '';
  });
  const placeholder = (label: string) => {
    const o = option('', label);
    o.disabled = true;
    return o;
  };
  pattern.append(
    placeholder('Stel een baslijn voor…'),
    ...Object.entries(BASS_PATTERNS).map(([id, name]) => option(id, name)),
  );
  pattern.value = '';
  const idea = button('Stel een melodie voor', () =>
    app.setLoop({ ...app.loop, melodie: suggestMelody(app.song.key, app.loop.chords) }),
  );
  const clear = button('Wis alles', () => {
    if (app.part !== 'akkoorden') app.setLoop({ ...app.loop, [app.part]: [] });
  });
  const rollTip = el('p', 'roll-tip');
  const tools = el('div', 'tools', rollTip, pattern, idea, clear);

  function renderTools() {
    pattern.hidden = app.part !== 'bas';
    idea.hidden = app.part !== 'melodie';
    clear.hidden = app.part === 'akkoorden';
    clear.disabled = app.part !== 'akkoorden' && !app.loop[app.part].length;
    rollTip.textContent = PART_TIPS[app.part];
  }

  function render() {
    const { song } = app;
    const { key } = song;
    const { chords } = app.loop;
    tonic.replaceChildren(...tonicNames(key.mode).map((n, i) => option(String(i), n)));
    tonic.value = String(key.tonic);
    mode.show(key.mode);
    bpm.value = String(song.bpm);
    style.show();
    known.replaceChildren(
      placeholder('Begin met een bekende reeks…'),
      ...PROGRESSIONS[key.mode].map((p, i) =>
        option(String(i), `${p.chords.map((c) => chordName(key, c)).join('  ')}   (${p.mood})`),
      ),
    );
    known.value = '';
    bars.forEach((b, i) => {
      const role = roleOf(key, chords[i]);
      b.button.className = `bar ${role}`;
      b.button.setAttribute('aria-pressed', String(i === bar));
      b.name.textContent = chordName(key, chords[i]);
      b.detail.textContent = `${numeral(key, chords[i])} · ${ROLE_NAMES[role].toLowerCase()}`;
    });
    renderLoops();
    renderPalette();
    kind.show(chords[bar].kind);
    const sus = kind.element.querySelector<HTMLInputElement>('input[value="sus4"]')!;
    sus.disabled = !canSuspend(key, chords[bar]);
    inversion.show(String(chords[bar].inversion));
    explain();
    renderTools();
  }

  app.onSong(render);
  app.onPart(renderTools);
  app.onStep((position) => {
    const playing = position && position.section === null ? barOf(position.step) : -1;
    bars.forEach((b, i) => b.button.classList.toggle('now', i === playing));
  });
  render();

  const element = el(
    'div',
    'view harmony',
    settings,
    el('div', 'chord-area', el('div', 'chord-choice', groups, variants), explanation),
    el('div', 'song-grid', el('div', 'bars', ...bars.map((b) => b.button)), roll.element),
    tools,
  );
  return { element, shown: roll.center };
}
