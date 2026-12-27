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
import { low, tr } from './i18n';

const ROLE_NAMES: Record<Role, string> = {
  home: tr('Thuis'),
  away: tr('Weg van huis'),
  tension: tr('Spanning|harmonie'),
};
const ROLE_TEXT: Record<Role, string> = {
  home: tr('Hier komt de muziek tot rust.'),
  away: tr('Dit akkoord trekt weg van huis en brengt beweging, zonder echt te wringen.'),
  tension: tr('Dit akkoord wil verder. Je oor verwacht dat het daarna thuiskomt.'),
};
const ROLES: Role[] = ['home', 'away', 'tension'];
const PART_TIPS = {
  bas: tr('De bas volgt je akkoorden vanzelf. Klik om een noot te zetten, sleep om hem te verplaatsen, dubbelklik om hem te wissen.'),
  melodie:
    tr('Volle noten horen bij het akkoord en klinken rustig. Lichte noten wringen een beetje, dat geeft beweging. Klik, sleep of dubbelklik om noten te zetten, te verplaatsen of te wissen.'),
  akkoorden:
    tr('Deze noten volgen uit de akkoorden hierboven. Kies een andere ligging en kijk hoe ze verschuiven.'),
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

  const tonic = select(tr('Grondtoon'), (v) =>
    app.setSong(changeKey(app.song, { ...app.song.key, tonic: Number(v) })),
  );
  const mode = choice<Mode>({
    label: tr('Majeur of mineur'),
    items: [
      { id: 'major', name: tr('Majeur'), content: () => tr('Majeur') },
      { id: 'minor', name: tr('Mineur'), content: () => tr('Mineur') },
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
  const known = select(tr('Bekende reeksen'), (v) => {
    const { chords } = PROGRESSIONS[app.song.key.mode][Number(v)];
    app.setLoop(changeChords(app.song.key, app.loop, chords));
    bar = 0;
    render();
  });
  /* Loops: sections of the song can each use another one */

  const loops = el('span', 'field');
  const addLoop = button(tr('Kopie maken'), () => {
    const { song } = app;
    app.setSong({ ...song, loops: [...song.loops, app.loop] });
    bar = 0;
    app.useLoop(song.loops.length);
  });
  const dropLoop = button(tr('Loop wissen'), () => app.setSong(removeLoop(app.song, app.loopIndex)));
  function renderLoops() {
    const { song, loopIndex } = app;
    const picker = choice<string>({
      label: tr('Loop'),
      items: song.loops.map((_, i) => ({
        id: String(i),
        name: tr('Loop {0}', loopLetter(i)),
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
    const usage = el('span', 'usage', users.length ? users.join(', ') : tr('nog niet gebruikt'));
    loops.replaceChildren(tr('Loop'), picker.element, usage);
  }

  const style = stylePicker(app);
  const settings = el(
    'div',
    'settings',
    loops,
    addLoop,
    dropLoop,
    el('span', 'field', tr('Toonsoort'), tonic, mode.element),
    el('label', 'field', 'Tempo', bpm),
    el('label', 'field', tr('Ritme'), style.select),
    el('span', 'field', known),
  );

  /* The four bars */

  const bars = Array.from({ length: BARS }, (_, i) => {
    const name = el('strong');
    const detail = el('span');
    const button = el('button', 'bar', el('small', '', tr('Maat {0}', i + 1)), name, detail);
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
    label: tr('Soort akkoord'),
    items: [
      { id: 'triad', name: tr('Drieklank'), content: () => tr('Drieklank') },
      { id: 'seventh', name: tr('Septiem'), content: () => tr('Septiem') },
      { id: 'sus4', name: 'Sus4', content: () => 'Sus4' },
    ],
    onChange: (k) => pick({ ...app.loop.chords[bar], kind: k }),
  });
  const inversion = choice<string>({
    label: tr('Ligging'),
    items: [
      { id: 'auto', name: tr('Vloeiend'), content: () => tr('Vloeiend') },
      { id: '0', name: tr('Grondligging'), content: () => tr('Grond') },
      { id: '1', name: tr('Eerste omkering'), content: () => tr('1e omkering') },
      { id: '2', name: tr('Tweede omkering'), content: () => tr('2e omkering') },
    ],
    onChange: (v) =>
      pick({ ...app.loop.chords[bar], inversion: v === 'auto' ? v : (Number(v) as Inversion) }),
  });
  const variants = el(
    'div',
    'variants',
    el('span', 'field', tr('Soort'), kind.element),
    el('span', 'field', tr('Ligging'), inversion.element),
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
    title.textContent = `${chordName(key, chord)}: ${low(ROLE_NAMES[role])}`;
    text.textContent = tr('De noten zijn {0}. {1}', tones.map((t) => noteNameIn(key, t)).join(', '), ROLE_TEXT[role]);

    const shared = chordTones(key, previous).filter((t) => tones.includes(t));
    const before = chordName(key, previous);
    if (sameChord(previous, chord))
      link.textContent = tr('Hetzelfde akkoord als ervoor, dus de harmonie staat even stil.');
    else if (shared.length > 1)
      link.textContent = tr('Deelt {0} noten met {1} ervoor. Daardoor klinkt de overgang zacht.', shared.length, before);
    else if (shared.length === 1)
      link.textContent = tr('Deelt één noot met {0} ervoor. Je hoort een duidelijke stap.', before);
    else link.textContent = tr('Deelt geen noot met {0} ervoor. Dat geeft een stevige sprong.', before);

    if (chord.kind === 'sus4')
      tip.textContent =
        tr('Sus4 houdt de klank open. Zet dezelfde maat eens terug op drieklank en hoor hoe hij oplost.');
    else if (chord.raised)
      tip.textContent = tr('De {0} valt net buiten {1}. Juist die noot trekt sterk terug naar huis.', noteNameIn(key, tones[1]), keyName(key));
    else if (bar === BARS - 1 && role !== 'home')
      tip.textContent =
        tr('De laatste maat eindigt open, dus de lus trekt vanzelf weer naar het begin.');
    else if (bar === BARS - 1)
      tip.textContent =
        tr('De lus eindigt thuis en klinkt daardoor af. Kies een akkoord met spanning als hij moet doorrollen.');
    else if (bar === 0 && role === 'home')
      tip.textContent =
        tr('Beginnen thuis geeft houvast. Voor een refrein kun je juist eens weg van huis beginnen.');
    else
      tip.textContent =
        tr('Zet dit akkoord op Septiem. Eén extra noot maakt het voller en minder stellig.');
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
            if (common) button.title = tr('Volgt vaak op {0}', chordName(key, previous));
            button.addEventListener('click', () =>
              pick({ ...c, kind: chords[bar].kind, inversion: chords[bar].inversion }),
            );
            return button;
          });
        return el('div', 'group', el('h3', '', ROLE_NAMES[role]), el('div', 'chords', ...items));
      }),
      el('p', 'legend', tr('Met stip: volgt vaak op {0}, het akkoord ervoor', chordName(key, previous))),
    );
    if (focused) groups.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
  }

  /* Piano roll with suggestions */

  const roll = createRoll(app);
  const pattern = select(tr('Baslijn voorstellen'), (v) => {
    app.setLoop({ ...app.loop, bas: suggestBass(app.song.key, app.loop.chords, v as BassPattern) });
    pattern.value = '';
  });
  const placeholder = (label: string) => {
    const o = option('', label);
    o.disabled = true;
    return o;
  };
  pattern.append(
    placeholder(tr('Stel een baslijn voor…')),
    ...Object.entries(BASS_PATTERNS).map(([id, name]) => option(id, name)),
  );
  pattern.value = '';
  const idea = button(tr('Stel een melodie voor'), () =>
    app.setLoop({ ...app.loop, melodie: suggestMelody(app.song.key, app.loop.chords) }),
  );
  const clear = button(tr('Wis alles'), () => {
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
      placeholder(tr('Begin met een bekende reeks…')),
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
      b.detail.textContent = `${numeral(key, chords[i])} · ${low(ROLE_NAMES[role])}`;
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
