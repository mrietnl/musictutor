import type { App } from './app';
import { choice, el } from './controls';
import { DUOS, DUO_IDS } from './duo';
import {
  COLUMNS,
  FREE_NAMES,
  COLUMN_STEPS,
  type Free,
  type Grid,
  HANDS,
  type Hand,
  PATTERNS,
  ROWS,
  type Row,
  type RowId,
  VOICINGS,
  type Voicing,
  describe,
  grid as emptyGrid,
  layHand,
  nameNotes,
  pitchOf,
  roll,
  sameHand,
  setCell,
  setDuo,
  setRandom,
  vary,
  handOf,
} from './free';
import {
  type Mode,
  chordName,
  noteNameIn,
  numeral,
  oftenFollows,
  palette,
  roleOf,
  sameChord,
  tonicNames,
} from './harmony';
import { isTyping } from './keyboard';
import { STYLES, STYLE_IDS } from './rhythms';
import { styleOptions } from './style-picker';
import { BPM_RANGE } from './song';
import { low, tr } from './i18n';

const VOICING_NAMES: Record<Voicing, string> = {
  grond: tr('Dicht'),
  eerste: tr('1e omkering'),
  tweede: tr('2e omkering'),
  wijd: tr('Wijd'),
};

const HAND_NAMES: Record<Hand, string> = { links: tr('Linkerhand'), rechts: tr('Rechterhand') };

const button = (label: string, onClick: () => void, className = '') => {
  const b = el('button', className, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
};
const check = (label: string, onChange: (on: boolean) => void) => {
  const input = el('input');
  input.type = 'checkbox';
  input.addEventListener('change', () => onChange(input.checked));
  return { input, element: el('label', 'check', input, label) };
};

/** The playground: lay tones together or after each other, and change the chord under them. */
export function createFreeView(app: App) {
  const change = (changes: Partial<Free>) => app.setFree({ ...app.free, ...changes });

  /* Chords, as big pads */

  const pads = el('div', 'pads');
  const press = (index: number) => {
    const chord = palette(app.free.key.mode)[index];
    if (chord) app.playChord(chord);
  };
  window.addEventListener('keydown', (e) => {
    if (app.view !== 'vrij' || isTyping(e.target) || e.repeat) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const digit = /^(?:Digit|Numpad)([1-8])$/.exec(e.code);
    if (digit) press(Number(digit[1]) - 1);
  });

  let padsFor = '';
  function renderPads() {
    const { key, chord } = app.free;
    const chords = palette(key.mode);
    const wanted = `${key.tonic} ${key.mode}`;
    if (wanted !== padsFor) {
      padsFor = wanted;
      pads.replaceChildren(
        ...chords.map((c, i) => {
          const pad = button('', () => press(i), `chord pad ${roleOf(key, c)}`);
          pad.append(
            el('kbd', '', String(i + 1)),
            el('strong', '', chordName(key, c)),
            el('span', '', numeral(key, c)),
          );
          return pad;
        }),
      );
    }
    [...pads.children].forEach((pad, i) => {
      pad.setAttribute('aria-pressed', String(sameChord(chords[i], chord)));
      pad.classList.toggle('common', oftenFollows(key.mode, chord, chords[i]));
    });
  }

  /* The grid: a row is a tone, a column a moment */

  const board = el('div', 'board');
  board.setAttribute('role', 'group');
  board.setAttribute('aria-label', tr('Raster: een rij is een toon, een kolom een moment'));
  const cells: { row: Row; column: number; cell: HTMLButtonElement }[] = [];
  const labels = ROWS.map((row, i) => {
    const note = el('b');
    const first = i === 0 || ROWS[i - 1].part !== row.part;
    const label = el(
      'div',
      `tone ${row.part}${first ? ' first' : ''}`,
      el('span', '', row.name),
      note,
    );
    if (row.id === 'b1') label.replaceChildren(el('small', '', row.name), el('span'), note);
    else if (first && row.part !== 'bas') label.prepend(el('small', '', FREE_NAMES[row.part]));
    board.append(label);
    for (let column = 0; column < COLUMNS; column++) {
      const cell = el('button', `spot ${row.part}${first ? ' first' : ''}`);
      cell.type = 'button';
      cell.dataset.row = row.id;
      cell.dataset.column = String(column);
      cell.setAttribute(
        'aria-label',
        `${FREE_NAMES[row.part]}, ${low(row.name)}, moment ${column + 1}`,
      );
      // The pointer paints; a click without a pointer comes from the keyboard.
      cell.addEventListener('click', (e) => {
        if (e.detail === 0) put(row.id, column, app.free.grid[row.id][column] !== 'x', true);
      });
      cells.push({ row, column, cell });
      board.append(cell);
    }
    return { row, note };
  });

  function put(id: RowId, column: number, on: boolean, remember: boolean) {
    const row = ROWS.find((r) => r.id === id)!;
    const cell = setCell(app.free, id, column, on);
    if (cell === app.free) return;
    // What you lay down yourself should not be swept away by the next bar.
    const next = setRandom(cell, handOf(row), false);
    app.setFree(next, remember);
    if (on) app.preview(row.part, [pitchOf(next, row)], 500);
  }

  let painting: boolean | null = null;
  const spotAt = (e: PointerEvent) => {
    const { row, column } =
      document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.spot')?.dataset ?? {};
    return row ? { id: row as RowId, column: Number(column) } : null;
  };
  board.addEventListener('pointerdown', (e) => {
    const spot = e.button === 0 && spotAt(e);
    if (!spot) return;
    board.setPointerCapture(e.pointerId);
    painting = app.free.grid[spot.id][spot.column] !== 'x';
    put(spot.id, spot.column, painting, true);
  });
  board.addEventListener('pointermove', (e) => {
    const spot = painting !== null && spotAt(e);
    if (spot) put(spot.id, spot.column, painting!, false);
  });
  board.addEventListener('lostpointercapture', () => (painting = null));

  let shownColumn = -1;
  app.onStep((position) => {
    const column = position && app.view === 'vrij' ? Math.floor(position.step / COLUMN_STEPS) : -1;
    if (column === shownColumn) return;
    shownColumn = column;
    for (const c of cells) c.cell.classList.toggle('now', c.column === column);
  });

  /* Settings */

  const tonic = el('select');
  tonic.setAttribute('aria-label', tr('Grondtoon van de toonsoort'));
  tonic.addEventListener('change', () =>
    change({ key: { ...app.free.key, tonic: Number(tonic.value) } }),
  );
  const mode = choice<Mode>({
    label: tr('Majeur of mineur'),
    items: [
      { id: 'major', name: tr('Majeur'), content: () => tr('Majeur') },
      { id: 'minor', name: tr('Mineur'), content: () => tr('Mineur') },
    ],
    onChange: (m) => {
      const { key, chord } = app.free;
      change({ key: { ...key, mode: m }, chord: { ...chord, raised: false } });
    },
  });
  const bpm = el('input');
  bpm.type = 'number';
  bpm.min = String(BPM_RANGE.min);
  bpm.max = String(BPM_RANGE.max);
  bpm.addEventListener('change', () => {
    const value = Math.round(Number(bpm.value)) || app.free.bpm;
    const next = Math.min(BPM_RANGE.max, Math.max(BPM_RANGE.min, value));
    change({ bpm: next });
    bpm.value = String(next);
  });
  const style = el('select');
  style.setAttribute('aria-label', tr('Stijl van het ritme'));
  style.append(new Option(tr('Geen'), ''), ...styleOptions());
  style.addEventListener('change', () => {
    const id = STYLE_IDS.find((s) => s === style.value) ?? null;
    // A style comes alive at its own tempo.
    change(id ? { style: id, bpm: STYLES[id].bpm } : { style: null });
  });
  const rhythm = choice<Free['rhythm']>({
    label: tr('Hoeveel ritme'),
    items: [
      { id: 'licht', name: tr('Licht'), content: () => tr('Licht') },
      { id: 'vol', name: tr('Vol'), content: () => tr('Vol') },
    ],
    onChange: (r) => change({ rhythm: r }),
  });
  const sound = choice<'piano' | 'eigen'>({
    label: tr('Klank'),
    items: [
      { id: 'piano', name: tr('Piano-achtig'), content: () => tr('Piano-achtig') },
      { id: 'eigen', name: tr('De klanken van je nummer'), content: () => tr('Uit je nummer') },
    ],
    onChange: (s) => change({ ownSounds: s === 'eigen' }),
  });
  const voicing = choice<Voicing>({
    label: tr('Ligging van het akkoord'),
    items: VOICINGS.map((id) => ({
      id,
      name: VOICING_NAMES[id],
      content: () => VOICING_NAMES[id],
    })),
    onChange: (v) => change({ voicing: v }),
  });
  const pedal = check(tr('Laten doorklinken'), (on) => change({ pedal: on }));
  const wander = check(tr('Laat het akkoord dwalen'), (on) => change({ wander: on }));

  /** Swaps the whole composition, and lets you hear it. */
  const use = (next: Free) => {
    app.setFree(next);
    if (!app.looper.playing) app.playChord(next.chord);
  };
  const back = button(tr('Stap terug'), () => app.undoFree());
  const useHand = (hand: Hand, rows: Grid) =>
    use({ ...setRandom(app.free, hand, false), grid: layHand(app.free.grid, hand, rows) });
  const duos = DUO_IDS.map((id) => {
    const b = button(DUOS[id].name, () =>
      use(vary(setDuo(app.free, app.free.duo === id ? null : id))),
    );
    b.title = DUOS[id].text;
    return { id, button: b };
  });
  const together = el(
    'div',
    'starts samen',
    el('strong', '', tr('Handen samen')),
    ...duos.map((d) => d.button),
  );
  together.setAttribute('role', 'group');
  together.setAttribute('aria-label', tr('Handen die op elkaar reageren'));

  const starts: { hand: Hand; grid: Grid; button: HTMLButtonElement }[] = [];
  const randoms: { hand: Hand; button: HTMLButtonElement }[] = [];
  const hands = el(
    'div',
    'hands',
    ...HANDS.map((hand) => {
      const patterns = [...PATTERNS[hand], { name: tr('Leeg'), grid: emptyGrid() }].map((p) => {
        const b = button(p.name, () => useHand(hand, p.grid));
        starts.push({ hand, grid: p.grid, button: b });
        return b;
      });
      const dice = button(
        tr('Dobbel'),
        () => use(roll(setRandom(app.free, hand, false), hand)),
        'dice',
      );
      dice.title = tr('Gooi een nieuw patroon voor de {0}', low(HAND_NAMES[hand]));
      const random = button(tr('Random'), () => {
        const on = !app.free.random[hand];
        use(vary(setRandom(app.free, hand, on)));
      });
      random.title = tr('Elke maat een nieuw patroon voor de {0}', low(HAND_NAMES[hand]));
      randoms.push({ hand, button: random });
      const row = el(
        'div',
        `starts ${hand}`,
        el('strong', '', HAND_NAMES[hand]),
        dice,
        random,
        ...patterns,
      );
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', tr('Patroon voor de {0}', low(HAND_NAMES[hand])));
      return row;
    }),
  );

  /* What you hear, in words */

  const title = el('h2');
  const lines = el('div');
  const handTitle = el('h2');
  const handText = el('p');
  const hand = el('div', 'hand', el('p', 'try', tr('Jij speelt')), handTitle, handText);
  const explanation = el('section', 'explain', title, lines, hand);

  function render() {
    const { free } = app;
    const { key, chord } = free;
    tonic.replaceChildren(...tonicNames(key.mode).map((n, i) => new Option(n, String(i))));
    tonic.value = String(key.tonic);
    mode.show(key.mode);
    bpm.value = String(free.bpm);
    style.value = free.style ?? '';
    rhythm.show(free.rhythm);
    rhythm.element.hidden = !free.style;
    sound.show(free.ownSounds ? 'eigen' : 'piano');
    voicing.show(free.voicing);
    pedal.input.checked = free.pedal;
    wander.input.checked = free.wander;
    back.disabled = !app.canUndoFree;
    renderPads();
    for (const d of duos) d.button.setAttribute('aria-pressed', String(free.duo === d.id));
    for (const r of randoms) r.button.setAttribute('aria-pressed', String(free.random[r.hand]));
    for (const s of starts)
      s.button.setAttribute(
        'aria-pressed',
        String(!free.duo && !free.random[s.hand] && sameHand(s.grid, free.grid, s.hand)),
      );

    for (const { row, note } of labels) note.textContent = noteNameIn(key, pitchOf(free, row));
    for (const { row, column, cell } of cells) {
      const on = free.grid[row.id][column] === 'x';
      cell.classList.toggle('on', on);
      cell.setAttribute('aria-pressed', String(on));
    }

    const said = describe(free);
    title.textContent = said.title;
    lines.replaceChildren(...said.lines.map((l) => el('p', '', l)));
    const played = nameNotes(key, app.held);
    handTitle.textContent = played?.name ?? tr('Speel zelf mee op de piano');
    handText.textContent =
      played?.text ??
      tr('Tonen met een stip horen bij {0}. Met "Noten vasthouden" stapel je ze op.', chordName(key, chord));
  }
  app.onFree(render);
  render();

  return el(
    'div',
    'view free',
    el(
      'div',
      'settings',
      el('span', 'field', tr('Toonsoort'), tonic, mode.element),
      el('label', 'field', 'Tempo', bpm),
      el('span', 'field', tr('Ritme'), style, rhythm.element),
      el('span', 'field', tr('Klank'), sound.element),
      wander.element,
      back,
    ),
    pads,
    hands,
    el(
      'div',
      'free-area',
      el('div', 'board-frame', board),
      el(
        'div',
        'free-side',
        together,
        el('span', 'field', tr('Akkoord'), voicing.element),
        pedal.element,
        explanation,
      ),
    ),
  );
}
