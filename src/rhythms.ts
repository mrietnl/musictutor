import { tr } from './i18n';

export type Rhythm = 'uit' | 'licht' | 'vol';
export type Drum = 'kick' | 'snare' | 'clap' | 'hat' | 'open' | 'rim' | 'shaker' | 'conga' | 'ride';

/** One bar per drum: a digit is loudness in tenths, `X` is full, `.` is silence. */
type Beat = Partial<Record<Drum, string>>;

export interface Style {
  name: string;
  /** A tempo that suits it. */
  bpm: number;
  /**
   * Which notes come late: every second eighth (jazz) or every second sixteenth
   * (hiphop). How late, in sixteenths.
   */
  swing?: { every: 'eighth' | 'sixteenth'; late: number };
  /** A quiet and a full version. */
  licht: Beat;
  vol: Beat;
}

const TRIPLET = { every: 'eighth', late: 2 / 3 } as const;

const styles = {
  pop: {
    name: 'Pop',
    bpm: 110,
    licht: { hat: '5.3.5.3.5.3.5.3.', rim: '....6.......6...' },
    vol: { kick: 'X.......X.7.....', snare: '....9.......9...', hat: '6.4.6.4.6.4.6.4.' },
  },
  rock: {
    name: 'Rock',
    bpm: 125,
    licht: { kick: '8.......8.......', rim: '....7.......7...', hat: '6.4.6.4.6.4.6.4.' },
    vol: {
      kick: 'X.....8.X.8.....',
      snare: '....X.......X...',
      hat: '8.6.8.6.8.6.8...',
      open: '..............7.',
    },
  },
  ballade: {
    name: tr('Ballade'),
    bpm: 70,
    licht: { kick: '7...............', rim: '........6.......', hat: '4.3.4.3.4.3.4.3.' },
    vol: { kick: '9.....5.........', snare: '........8.......', hat: '5.3.5.3.5.3.5.33' },
  },
  house: {
    name: 'House',
    bpm: 122,
    licht: { hat: '3.5.3.5.3.5.3.5.' },
    vol: { kick: 'X...X...X...X...', clap: '....8.......8...', hat: '..8...8...8...8.' },
  },
  disco: {
    name: 'Disco',
    bpm: 118,
    licht: { kick: '7...7...7...7...', hat: '3.63.363.3633.63' },
    vol: {
      kick: 'X...X...X...X...',
      snare: '....8.......8...',
      hat: '53.353.353.353.3',
      open: '..7...7...7...7.',
    },
  },
  funk: {
    name: 'Funk',
    bpm: 102,
    licht: { kick: '9.........7.....', rim: '....7.......7...', hat: '6.4.6.4.6.4.6.44' },
    vol: {
      kick: 'X.X.......8..7..',
      snare: '....X..3.3..X..3',
      hat: '6464646464646.64',
      open: '.............5..',
    },
  },
  hiphop: {
    name: 'Hiphop',
    bpm: 90,
    swing: { every: 'sixteenth', late: 0.33 },
    licht: { kick: '9.........7.....', rim: '....7.......7...', hat: '5.3.5.3.5.3.5.3.' },
    vol: { kick: 'X......7..X.....', snare: '....X.......X...', hat: '7.5.7.547.5.7.54' },
  },
  trap: {
    name: 'Trap',
    bpm: 140,
    licht: { clap: '........7.......', hat: '5.4.5.4.5.4.5.4.' },
    vol: { kick: 'X.....8...X.....', clap: '........9.......', hat: '6.4.6.4.64646.66' },
  },
  dnb: {
    name: 'Drum-’n-bass',
    bpm: 172,
    licht: { rim: '....7.......7...', shaker: '6.4.6.4.6.4.6.4.' },
    vol: { kick: 'X.........X.....', snare: '....X..3.3..X...', hat: '6.4.6.4.6.4.6.4.' },
  },
  reggae: {
    name: 'Reggae',
    bpm: 76,
    swing: TRIPLET,
    licht: { rim: '........8.......', hat: '4.6.4.6.4.6.4.6.' },
    vol: {
      kick: '........X.......',
      rim: '........9.......',
      hat: '5.7.5.7.5.7.5...',
      open: '..............5.',
    },
  },
  bossa: {
    name: 'Bossa nova',
    bpm: 130,
    licht: { rim: '7.....7.....7...', shaker: '6.4.6.4.6.4.6.4.' },
    vol: {
      kick: '8.....5.8.....5.',
      rim: '7..7..7...7..7..',
      shaker: '6464646464646464',
    },
  },
  latin: {
    name: 'Latin',
    bpm: 105,
    licht: { conga: '3.3.7.3.3.3.8.8.', shaker: '6.4.6.4.6.4.6.4.' },
    vol: {
      kick: 'X..7..7.X..7..7.',
      conga: '3.3.8.3.3.3.9.9.',
      rim: '7..7..7...7.7...',
      shaker: '6454645464546454',
    },
  },
  jazz: {
    name: 'Jazz',
    bpm: 130,
    swing: TRIPLET,
    licht: { ride: '6...7.4.6...7.4.' },
    vol: {
      ride: '7...8.5.7...8.5.',
      hat: '....6.......6...',
      kick: '4...3...4...3...',
      snare: '......3.......4.',
    },
  },
  shuffle: {
    name: 'Shuffle',
    bpm: 115,
    swing: TRIPLET,
    licht: { kick: '7.......7.......', rim: '....6.......6...', hat: '6.4.6.4.6.4.6.4.' },
    vol: { kick: 'X.....6.X.....6.', snare: '....9.......9...', hat: '7.5.7.5.7.5.7.5.' },
  },
} satisfies Record<string, Style>;

export type StyleId = keyof typeof styles;
export const STYLES: Record<StyleId, Style> = styles;
export const STYLE_IDS = Object.keys(styles) as StyleId[];
export const isStyle = (id: unknown): id is StyleId =>
  typeof id === 'string' && Object.hasOwn(styles, id);

const loudness = (mark: string | undefined) => (mark === 'X' ? 1 : Number(mark) / 10 || 0);

/** Drums and their loudness at one sixteenth of a bar. */
export function drumsAt(style: StyleId, rhythm: Rhythm, inBar: number): [Drum, number][] {
  if (rhythm === 'uit') return [];
  const beat = STYLES[style][rhythm];
  return (Object.entries(beat) as [Drum, string][])
    .map(([drum, marks]): [Drum, number] => [drum, loudness(marks[inBar])])
    .filter(([, l]) => l > 0);
}

/** The drum on the second and fourth beat, which also plays the rolls. */
export const backbeat = (style: StyleId): Drum => (STYLES[style].vol.clap ? 'clap' : 'snare');

/** How much later a sixteenth sounds than on the grid, counted in sixteenths. */
export function swingAt(style: StyleId, step: number): number {
  const { swing } = STYLES[style];
  if (!swing) return 0;
  const inBeat = ((step % 4) + 4) % 4;
  if (swing.every === 'sixteenth') return inBeat % 2 === 1 ? swing.late : 0;
  // The first half of the beat stretches, the second half shrinks.
  return inBeat <= 2 ? (inBeat / 2) * swing.late : ((4 - inBeat) / 2) * swing.late;
}
