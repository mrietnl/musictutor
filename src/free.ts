import { DUOS, DUO_IDS, type DuoId, pick, playDuo } from './duo';
import {
  type Chord,
  type Key,
  chordName,
  chordTones,
  noteNameIn,
  oftenFollows,
  palette,
  plain,
  sameChord,
  scaleOf,
} from './harmony';
import type { Patch } from './patch';
import { type Rhythm, type StyleId, isStyle } from './rhythms';
import { BPM_RANGE, PART_NAMES, type PartId } from './song';
import { low, tr } from './i18n';

/** One bar of eight moments: what shares a column sounds together. */
export const COLUMNS = 8;
/** Sixteenths per column. */
export const COLUMN_STEPS = 2;

/** The tones under your hands, high to low. `step` counts scale notes above the root. */
export const ROWS = [
  { id: 'm5', part: 'melodie', name: tr('Kwint'), step: 4 },
  { id: 'm4', part: 'melodie', name: tr('Kwart'), step: 3 },
  { id: 'm3', part: 'melodie', name: tr('Terts'), step: 2 },
  { id: 'm2', part: 'melodie', name: tr('Secunde'), step: 1 },
  { id: 'm1', part: 'melodie', name: tr('Grondtoon'), step: 0 },
  { id: 'a7', part: 'akkoorden', name: tr('Septiem'), step: 6 },
  { id: 'a5', part: 'akkoorden', name: tr('Kwint'), step: 4 },
  { id: 'a3', part: 'akkoorden', name: tr('Terts'), step: 2 },
  { id: 'a1', part: 'akkoorden', name: tr('Grondtoon'), step: 0 },
  { id: 'b5', part: 'bas', name: tr('of kwint'), step: 4 },
  { id: 'b3', part: 'bas', name: tr('of terts'), step: 2 },
  { id: 'b1', part: 'bas', name: tr('Grondtoon'), step: 0 },
] as const satisfies { id: string; part: PartId; name: string; step: number }[];
export type Row = (typeof ROWS)[number];
export type RowId = Row['id'];
/** Per tone one character per moment: `x` sounds, `.` does not. */
export type Grid = Record<RowId, string>;

export const VOICINGS = ['grond', 'eerste', 'tweede', 'wijd'] as const;
export type Voicing = (typeof VOICINGS)[number];

/** The playground. It has nothing to do with the song. */
export interface Free {
  key: Key;
  chord: Chord;
  grid: Grid;
  voicing: Voicing;
  bpm: number;
  /** What the drums play along, or null for none. */
  style: StyleId | null;
  rhythm: Exclude<Rhythm, 'uit'>;
  /** Tones ring on until the end of the bar, like with the piano pedal. */
  pedal: boolean;
  /** Every bar moves on to another chord by itself. */
  wander: boolean;
  /** Per hand: every bar gets a new pattern. */
  random: Record<Hand, boolean>;
  /** Both hands play something that fits together, with a new variation every two bars. */
  duo: DuoId | null;
  /** Uses the sounds of the song instead of the piano. */
  ownSounds: boolean;
}

/** The bass has one job here: the root under the chord. */
export const FREE_NAMES: Record<PartId, string> = { ...PART_NAMES, bas: tr('Grondtoon') };

const EMPTY_ROW = '.'.repeat(COLUMNS);
export const grid = (rows: Partial<Grid> = {}): Grid =>
  Object.fromEntries(ROWS.map(({ id }) => [id, rows[id] ?? EMPTY_ROW])) as Grid;

const block = (row: string): Partial<Grid> => ({ a1: row, a3: row, a5: row });
/** The left hand plays bass and chord, the right hand the melody. */
export const HANDS = ['links', 'rechts'] as const;
export type Hand = (typeof HANDS)[number];
export const handOf = (row: Row): Hand => (row.part === 'melodie' ? 'rechts' : 'links');

/** Takes the rows of one hand from `rows`, and leaves the other hand alone. */
export const layHand = (current: Grid, hand: Hand, rows: Grid): Grid =>
  Object.fromEntries(ROWS.map((r) => [r.id, (handOf(r) === hand ? rows : current)[r.id]])) as Grid;
export const sameHand = (a: Grid, b: Grid, hand: Hand) =>
  ROWS.every((r) => handOf(r) !== hand || a[r.id] === b[r.id]);

export interface Pattern {
  name: string;
  grid: Grid;
}
/** All chords at once, on the first beat. */
export const BLOCK = grid({ b1: 'x.......', ...block('x.......') });
const WAVE = grid({ b1: 'x.......', a1: '.x.....x', a3: '..x...x.', a5: '...x.x..' });
const CLIMB = grid({ m1: 'x.......', m2: '..x.....', m3: '....x...', m5: '......x.' });
export const PATTERNS: Record<Hand, Pattern[]> = {
  links: [
    { name: tr('Samen'), grid: BLOCK },
    { name: tr('Golf'), grid: WAVE },
    { name: tr('Oempa'), grid: grid({ b1: 'x.......', b5: '....x...', ...block('..x...x.') }) },
    {
      name: tr('Wiegend'),
      grid: grid({ b1: 'x.......', a1: 'x...x...', a3: '..x...x.', a5: '.x.x.x.x' }),
    },
    { name: tr('Tegendraads'), grid: grid({ b1: 'x..x..x.', ...block('..x..x..') }) },
    { name: tr('Hartslag'), grid: grid({ b1: 'x...x...', ...block('x.x.x.x.') }) },
  ],
  rechts: [
    { name: tr('Klimmen'), grid: CLIMB },
    {
      name: tr('Dalen'),
      grid: grid({ m5: 'x.......', m4: '..x.....', m3: '....x...', m1: '......x.' }),
    },
    { name: tr('Boog'), grid: grid({ m1: 'x.....x.', m3: '..x..x..', m5: '...x....' }) },
    { name: tr('Zucht'), grid: grid({ m4: 'x.......', m3: '...x....', m1: '......x.' }) },
    { name: tr('Roep'), grid: grid({ m5: 'xx......', m3: '...x....' }) },
    { name: tr('Naslag'), grid: grid({ m3: '.x...x..', m5: '...x....', m2: '.......x' }) },
  ],
};

export const START_FREE: Free = {
  key: { tonic: 0, mode: 'major' },
  chord: plain(0),
  grid: layHand(WAVE, 'rechts', CLIMB),
  voicing: 'grond',
  bpm: 90,
  style: null,
  rhythm: 'vol',
  pedal: true,
  wander: false,
  random: { links: false, rechts: false },
  duo: null,
  ownSounds: false,
};

/** A struck string: loud at once, then slowly dying away. */
export const PIANO: Patch = {
  osc1Wave: 'triangle',
  osc1Level: 0.85,
  osc2Wave: 'sawtooth',
  osc2Level: 0.25,
  osc2Semitones: 0,
  osc2Fine: 3,
  cutoff: 700,
  resonance: 0,
  filterEnvAmount: 2.4,
  filterAttack: 0.002,
  filterDecay: 0.7,
  filterSustain: 0.1,
  filterRelease: 0.3,
  ampAttack: 0.004,
  ampDecay: 2.4,
  ampSustain: 0,
  ampRelease: 0.3,
  lfoTarget: 'filter',
  lfoWave: 'sine',
  lfoRate: 3,
  lfoDepth: 0,
  volume: 0.7,
};

const mod12 = (n: number) => ((n % 12) + 12) % 12;
/**
 * Lowest bass root (F1). The left hand plays bass and chord, an octave apart and low
 * on the piano, so the melody has the middle to itself.
 */
const BASS_FROM = 29;
const OCTAVES: Record<PartId, number> = { bas: 0, akkoorden: 12, melodie: 36 };
/** Chord tones that move up an octave. */
const RAISED: Record<Voicing, RowId[]> = {
  grond: [],
  eerste: ['a1'],
  tweede: ['a1', 'a3'],
  wijd: ['a3'],
};

/** The key on the piano that a tone falls on, with the chord you chose. */
export function pitchOf({ key, chord, voicing }: Free, row: Row): number {
  const scale = scaleOf(key);
  const root = scale[chord.degree];
  const above =
    mod12(scale[(chord.degree + row.step) % 7] - root) + (row.step === 2 && chord.raised ? 1 : 0);
  const up = RAISED[voicing].includes(row.id) ? 12 : 0;
  return BASS_FROM + mod12(root - BASS_FROM) + OCTAVES[row.part] + above + up;
}

/** What starts at a moment, with lengths in sixteenths. */
export function notesAt(free: Free, column: number) {
  return ROWS.filter(({ id }) => free.grid[id][column] === 'x').map((row) => {
    const next = free.grid[row.id].indexOf('x', column + 1);
    const columns = free.pedal ? (next < 0 ? COLUMNS : next) - column : 1;
    return {
      part: row.part as PartId,
      note: { start: 0, note: pitchOf(free, row), length: columns * COLUMN_STEPS },
    };
  });
}

/** Tones that started earlier in the bar and still ring at this sixteenth. */
export function ringingAt(free: Free, step: number) {
  if (!free.pedal) return [];
  return ROWS.flatMap((row) => {
    const marks = free.grid[row.id];
    const from = marks.lastIndexOf('x', Math.floor(step / COLUMN_STEPS));
    if (from < 0 || from * COLUMN_STEPS >= step) return [];
    const next = marks.indexOf('x', from + 1);
    const end = (next < 0 ? COLUMNS : next) * COLUMN_STEPS;
    return [
      {
        part: row.part as PartId,
        note: { start: 0, note: pitchOf(free, row), length: end - step },
      },
    ];
  });
}

export const setCell = (free: Free, id: RowId, column: number, on: boolean): Free => {
  const row = free.grid[id];
  const next = row.slice(0, column) + (on ? 'x' : '.') + row.slice(column + 1);
  return next === row ? free : { ...free, grid: { ...free.grid, [id]: next } };
};

/** Number of tones per moment, for one part or for all. */
export const together = ({ grid }: Free, part?: PartId) =>
  Array.from(
    { length: COLUMNS },
    (_, c) => ROWS.filter((r) => (!part || r.part === part) && grid[r.id][c] === 'x').length,
  );

/* Chance */

/** A chord that often follows this one. */
export function wanderFrom({ key, chord }: Free, random = Math.random): Chord {
  const options = palette(key.mode).filter((c) => oftenFollows(key.mode, chord, c));
  return pick(options, random);
}

const fromCells = (cells: Set<string>) =>
  Object.fromEntries(
    ROWS.map(({ id }) => [
      id,
      Array.from({ length: COLUMNS }, (_, c) => (cells.has(`${id} ${c}`) ? 'x' : '.')).join(''),
    ]),
  ) as Grid;

/** A bass on the first beat, and a chord as a block or broken. */
function rollLeft(random: () => number): Grid {
  const cells = new Set(['b1 0']);
  if (random() < 0.6) cells.add(`${pick(['b1', 'b5', 'b3'], random)} ${pick([3, 4, 6], random)}`);
  const chord = ['a1', 'a3', 'a5', ...(random() < 0.4 ? ['a7'] : [])];
  if (random() < 0.5) {
    for (const column of pick([[0], [2, 6], [0, 3, 6], [2, 5], [1, 4]], random))
      chord.forEach((id) => cells.add(`${id} ${column}`));
  } else {
    // One after the other, in any order.
    let column = pick([0, 1], random);
    const left = [...chord, ...chord];
    while (left.length && column < COLUMNS) {
      const [id] = left.splice(Math.floor(random() * left.length), 1);
      cells.add(`${id} ${column}`);
      column += pick([1, 1, 2], random);
    }
  }
  return fromCells(cells);
}

/** A melody that walks in small steps. */
function rollRight(random: () => number): Grid {
  const cells = new Set<string>();
  const melody = ['m1', 'm2', 'm3', 'm4', 'm5'];
  let at = Math.floor(random() * melody.length);
  for (let column = pick([0, 1, 2], random); column < COLUMNS; column += pick([1, 2, 3], random)) {
    cells.add(`${melody[at]} ${column}`);
    at = Math.min(4, Math.max(0, at + pick([-1, -1, 1, 1, 2, -2], random)));
  }
  return fromCells(cells);
}

/** Throws the dice for one hand. The left hand also gets another voicing. */
export function roll(free: Free, hand: Hand, random = Math.random): Free {
  const rows = (hand === 'links' ? rollLeft : rollRight)(random);
  return {
    ...free,
    grid: layHand(free.grid, hand, rows),
    voicing: hand === 'links' ? pick(VOICINGS, random) : free.voicing,
  };
}

/** New patterns for the hands that are on random. */
export function vary(free: Free, random = Math.random): Free {
  if (free.duo) return { ...free, grid: fromCells(playDuo(free.duo, random)) };
  let { grid } = free;
  if (free.random.links) grid = layHand(grid, 'links', rollLeft(random));
  if (free.random.rechts) grid = layHand(grid, 'rechts', rollRight(random));
  return grid === free.grid ? free : { ...free, grid };
}

/** What changes by itself when bar number `bar` begins. */
export function nextBar(free: Free, bar = 0, random = Math.random): Free {
  // What fits together deserves to be heard twice.
  const varied = free.duo && bar % 2 === 1 ? free : vary(free, random);
  return free.wander ? { ...varied, chord: wanderFrom(free, random) } : varied;
}

/**
 * Puts a hand on random, or takes it off so that what lies there stays.
 * Either way the hands no longer play as a duo.
 */
export const setRandom = (free: Free, hand: Hand, on: boolean): Free =>
  free.random[hand] === on && !free.duo
    ? free
    : { ...free, random: { ...free.random, [hand]: on }, duo: null };

/** Lets the hands play together in this way, or leaves what lies there when `duo` is null. */
export const setDuo = (free: Free, duo: DuoId | null): Free => ({
  ...free,
  random: { links: false, rechts: false },
  duo,
});

/* Words */

/** Says what the composition does, in a name and a few sentences. */
export function describe(free: Free): { title: string; lines: string[] } {
  const { key, chord, grid } = free;
  const used = (id: RowId) => grid[id].includes('x');
  const counts = together(free);
  const moments = counts.filter(Boolean).length;
  if (!moments)
    return {
      title: tr('Stilte'),
      lines: [tr('Klik in het raster om tonen neer te leggen, of kies een patroon.')],
    };

  const third = used('a3') || used('b3') || used('m3');
  const root = noteNameIn(key, chordTones(key, chord)[0]);
  const bass = ROWS.filter((r) => r.part === 'bas' && used(r.id)).sort(
    (a, b) => grid[a.id].indexOf('x') - grid[b.id].indexOf('x') || a.step - b.step,
  )[0];
  const name = third
    ? chordName(key, { ...chord, kind: used('a7') ? 'seventh' : 'triad' })
    : tr('{0} zonder terts', root);
  const over =
    bass && bass.id !== 'b1' ? tr(' met {0} onderin', noteNameIn(key, pitchOf(free, bass))) : '';

  const most = Math.max(...counts);
  const lines = [
    moments === 1
      ? most === 1
        ? tr('Eén toon, meer niet.')
        : tr('Alle {0} tonen klinken tegelijk, als één blok.', most)
      : most === 1
        ? tr('Alles klinkt na elkaar. Je oor maakt er toch een akkoord van.')
        : tr('Er klinkt iets op {0} momenten, met hoogstens {1} tonen tegelijk.', moments, most),
    !bass
      ? tr('Zonder grondtoon onderin zweeft het: je hoort niet goed waar de basis is.')
      : bass.id === 'b1'
        ? tr('Onderin klinkt de grondtoon, dus het akkoord staat stevig.')
        : tr('Onderin klinkt de {0} in plaats van de grondtoon. Hetzelfde akkoord, maar het leunt en wil verder.', low(bass.name.replace(/^\S+ /, ''))),
  ];
  if (!third)
    lines.push(
      used('m4')
        ? tr('De kwart hangt waar de terts hoort. Dat vraagt om een oplossing.')
        : tr('Zonder terts is het licht noch donker, maar open.'),
    );
  else if (used('a7')) lines.push(tr('De septiem maakt het voller en minder af.'));
  if (free.duo) lines.unshift(DUOS[free.duo].text);
  return { title: name + over, lines };
}

const SHAPES: [intervals: string, suffix: string, text: string][] = [
  ['0 4 7', '', tr('Een majeurakkoord: grondtoon, grote terts en kwint.')],
  ['0 3 7', 'm', tr('Een mineurakkoord: de terts ligt een halve toon lager dan in majeur.')],
  ['0 3 6', '°', tr('Verminderd: twee kleine tertsen op elkaar. Dat wringt.')],
  ['0 4 8', '+', tr('Overmatig: overal evenveel afstand, dus nergens thuis.')],
  ['0 5 7', 'sus4', tr('De kwart hangt waar de terts hoort.')],
  ['0 2 7', 'sus2', tr('De secunde houdt het open, zonder licht of donker te kiezen.')],
  ['0 4 7 10', '7', tr('Een dominant septiemakkoord. Het wil sterk ergens heen.')],
  ['0 4 7 11', 'maj7', tr('Zacht en dromerig, door de septiem vlak onder het octaaf.')],
  ['0 3 7 10', 'm7', tr('Mineur met een septiem: donker, maar ontspannen.')],
  ['0 3 6 10', 'm7♭5', tr('Halfverminderd: vol spanning en toch zacht.')],
  ['0 3 6 9', '°7', tr('Drie kleine tertsen op elkaar. Het kan alle kanten op.')],
  ['0 2 4 7', 'add9', tr('Majeur met een extra kleur, zonder dat het verder wil.')],
  ['0 2 3 7', 'm add9', tr('Mineur met een schurende secunde tegen de terts.')],
];
const INTERVALS = [
  [tr('octaaf'), tr('Dezelfde toon, hoger. Ze smelten samen.')],
  [tr('kleine secunde'), tr('Vlak naast elkaar. Scherper schuren kan niet.')],
  [tr('grote secunde'), tr('Buren. Het wringt een beetje.')],
  [tr('kleine terts'), tr('Zacht en wat donker.')],
  [tr('grote terts'), tr('Warm en licht.')],
  [tr('kwart'), tr('Open, alsof er nog iets komt.')],
  [tr('tritonus'), tr('Precies een half octaaf. Onrustig.')],
  [tr('kwint'), tr('Stevig en open.')],
  [tr('kleine sext'), tr('Weemoedig.')],
  [tr('grote sext'), tr('Warm en wijd.')],
  [tr('klein septiem'), tr('Wil verder.')],
  [tr('groot septiem'), tr('Schuurt, maar dromerig.')],
];

/** Finds a name for the keys you hold down yourself. */
export function nameNotes(key: Key, held: number[]): { name: string; text: string } | null {
  const notes = [...new Set(held)].sort((a, b) => a - b);
  if (notes.length < 2) return null;
  const spell = (n: number) => noteNameIn(key, n);
  const classes = [...new Set(notes.map(mod12))];
  if (classes.length <= 2) {
    // Two tones, maybe with doubles: what counts is the distance from the lowest.
    const other = notes.find((n) => mod12(n) !== mod12(notes[0])) ?? notes[1];
    const [name, text] = INTERVALS[mod12(other - notes[0])];
    return { name: tr('{0} en {1}: {2}', spell(notes[0]), spell(other), name), text };
  }
  // The lowest note is the likeliest root.
  for (const root of classes) {
    const intervals = classes
      .map((c) => mod12(c - root))
      .sort((a, b) => a - b)
      .join(' ');
    const shape = SHAPES.find(([s]) => s === intervals);
    if (!shape) continue;
    const bass = root === classes[0] ? '' : tr(' met {0} onderin', spell(notes[0]));
    return { name: spell(root) + shape[1] + bass, text: shape[2] };
  }
  return {
    name: notes.map(spell).join(' '),
    text: tr('Hier is geen gewone naam voor. Klinkt het goed, dan is het goed.'),
  };
}

/* Storage */

/** Accepts anything and returns a valid playground. */
export function sanitizeFree(data: unknown): Free {
  const d = (data ?? {}) as Partial<Free>;
  const mode = d.key?.mode === 'minor' ? 'minor' : 'major';
  const tonic = Number.isInteger(d.key?.tonic) ? mod12(d.key!.tonic) : START_FREE.key.tonic;
  const chord = palette(mode).find((c) => d.chord && sameChord(c, d.chord)) ?? plain(0);
  const rows = (d.grid ?? START_FREE.grid) as Record<string, unknown>;
  const valid = ROWS.filter(
    ({ id }) => typeof rows[id] === 'string' && /^[x.]{8}$/.test(rows[id] as string),
  ).map(({ id }) => [id, rows[id]]);
  const { bpm } = d;
  return {
    key: { tonic, mode },
    chord,
    grid: grid(Object.fromEntries(valid)),
    voicing: VOICINGS.find((v) => v === d.voicing) ?? 'grond',
    bpm:
      Number.isInteger(bpm) && bpm! >= BPM_RANGE.min && bpm! <= BPM_RANGE.max
        ? bpm!
        : START_FREE.bpm,
    style: isStyle(d.style) ? d.style : null,
    rhythm: d.rhythm === 'licht' ? 'licht' : 'vol',
    pedal: d.pedal !== false,
    wander: d.wander === true,
    random: { links: d.random?.links === true, rechts: d.random?.rechts === true },
    duo: DUO_IDS.find((id) => id === d.duo) ?? null,
    ownSounds: d.ownSounds === true,
  };
}
