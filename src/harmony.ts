import { tr } from './i18n';

export type Mode = 'major' | 'minor';

export interface Key {
  /** Pitch class: 0 is C, 11 is B. */
  tonic: number;
  mode: Mode;
}

export type ChordKind = 'triad' | 'seventh' | 'sus4';
export type Inversion = 'auto' | 0 | 1 | 2;

export interface Chord {
  /** 0 to 6: the scale note the chord is built on. */
  degree: number;
  /** The V of a minor key with a raised third, such as E instead of Em in A minor. */
  raised: boolean;
  kind: ChordKind;
  inversion: Inversion;
}

export type Role = 'home' | 'away' | 'tension';

const SCALES: Record<Mode, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
};
const TONICS: Record<Mode, string[]> = {
  major: ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'],
  minor: ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'],
};
const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const NATURAL = [0, 2, 4, 5, 7, 9, 11];
const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const ROLES: Record<Mode, Role[]> = {
  major: ['home', 'away', 'home', 'away', 'tension', 'home', 'tension'],
  minor: ['home', 'away', 'home', 'away', 'tension', 'away', 'tension'],
};

const mod12 = (n: number) => ((n % 12) + 12) % 12;
/** Shortest way from one pitch class to another, -6 to 5. */
export const nearestShift = (from: number, to: number) => mod12(to - from + 6) - 6;

/** Closest note to `target` that has one of these pitch classes. */
export function closest(target: number, pitchClasses: number[]): number {
  const shifts = pitchClasses.map((pc) => nearestShift(mod12(target), pc));
  return target + shifts.reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a));
}

export const tonicNames = (mode: Mode) => TONICS[mode];
export const keyName = ({ tonic, mode }: Key) =>
  `${TONICS[mode][tonic]} ${mode === 'major' ? tr('majeur') : tr('mineur')}`;
export const scaleOf = ({ tonic, mode }: Key) => SCALES[mode].map((s) => mod12(tonic + s));

function spell(pitchClass: number, letter: number): string {
  const shift = nearestShift(NATURAL[letter], pitchClass);
  return LETTERS[letter] + (shift > 0 ? '♯' : '♭').repeat(Math.abs(shift));
}

/** Name of a note as this key writes it: B♭ in F major, A♯ in B major. */
export function noteNameIn(key: Key, note: number): string {
  const scale = scaleOf(key);
  const first = LETTERS.indexOf(TONICS[key.mode][key.tonic][0]);
  const degree = scale.indexOf(mod12(note));
  if (degree >= 0) return spell(scale[degree], (first + degree) % 7);
  // Outside the scale: the scale note below it, raised.
  const below = scale.indexOf(mod12(note - 1));
  return spell(mod12(note), (first + below) % 7);
}

/** Pitch classes from the root upwards. */
export function chordTones(key: Key, chord: Chord): number[] {
  const scale = scaleOf(key);
  const at = (step: number) => scale[(chord.degree + step) % 7];
  const third = chord.kind === 'sus4' ? at(3) : mod12(at(2) + (chord.raised ? 1 : 0));
  const tones = [at(0), third, at(4)];
  if (chord.kind === 'seventh') tones.push(at(6));
  return tones;
}

export function canSuspend(key: Key, chord: Chord): boolean {
  const scale = scaleOf(key);
  const root = scale[chord.degree];
  const above = (step: number) => mod12(scale[(chord.degree + step) % 7] - root);
  return above(3) === 5 && above(4) === 7;
}

/** Major, minor or diminished, whatever variant is chosen. */
function quality(key: Key, chord: Chord): 'major' | 'minor' | 'diminished' {
  const [root, third, fifth] = chordTones(key, { ...chord, kind: 'triad' });
  if (mod12(fifth - root) === 6) return 'diminished';
  return mod12(third - root) === 4 ? 'major' : 'minor';
}

export function chordName(key: Key, chord: Chord): string {
  const tones = chordTones(key, chord);
  const root = noteNameIn(key, tones[0]);
  if (chord.kind === 'sus4') return `${root}sus4`;
  const q = quality(key, chord);
  if (chord.kind === 'triad') return root + { major: '', minor: 'm', diminished: '°' }[q];
  if (q === 'diminished') return `${root}m7♭5`;
  if (q === 'minor') return `${root}m7`;
  return root + (mod12(tones[3] - tones[0]) === 11 ? 'maj7' : '7');
}

export function numeral(key: Key, chord: Chord): string {
  const n = NUMERALS[chord.degree];
  return { major: n, minor: n.toLowerCase(), diminished: `${n.toLowerCase()}°` }[
    quality(key, chord)
  ];
}

export const roleOf = (key: Key, chord: Chord) => ROLES[key.mode][chord.degree];

export const plain = (degree: number, raised = false): Chord => ({
  degree,
  raised,
  kind: 'triad',
  inversion: 'auto',
});

/** The chords you can pick in this key. */
export function palette(mode: Mode): Chord[] {
  const chords = [0, 1, 2, 3, 4, 5, 6].map((d) => plain(d));
  return mode === 'minor' ? [...chords, plain(4, true)] : chords;
}

// What usually comes next. "4+" is the raised V of a minor key.
const FOLLOWERS: Record<Mode, Record<string, string[]>> = {
  major: {
    '0': ['3', '4', '5'],
    '1': ['4', '3'],
    '2': ['5', '3'],
    '3': ['4', '0', '1'],
    '4': ['0', '5'],
    '5': ['3', '1', '4'],
    '6': ['0'],
  },
  minor: {
    '0': ['5', '3', '6'],
    '1': ['4+', '4'],
    '2': ['5', '6', '3'],
    '3': ['0', '4+', '6'],
    '4': ['5', '0'],
    '5': ['2', '6', '3'],
    '6': ['0', '2', '5'],
    '4+': ['0', '5'],
  },
};
const id = (c: Chord) => `${c.degree}${c.raised ? '+' : ''}`;
export const sameChord = (a: Chord, b: Chord) => id(a) === id(b);
export const oftenFollows = (mode: Mode, previous: Chord, next: Chord) =>
  FOLLOWERS[mode][id(previous)]?.includes(id(next)) ?? false;

export interface Progression {
  mood: string;
  chords: Chord[];
}
const progression = (mood: string, ...chords: (number | 'V')[]): Progression => ({
  mood,
  chords: chords.map((c) => (c === 'V' ? plain(4, true) : plain(c))),
});
export const PROGRESSIONS: Record<Mode, Progression[]> = {
  minor: [
    progression(tr('meeslepend'), 0, 5, 2, 6),
    progression(tr('begint niet thuis'), 5, 2, 6, 0),
    progression(tr('donker, met een sterke terugkeer'), 0, 3, 5, 'V'),
    progression(tr('stuwend'), 0, 6, 5, 6),
    progression(tr('ingetogen'), 0, 4, 5, 3),
  ],
  major: [
    progression(tr('de bekendste popreeks'), 0, 4, 5, 3),
    progression(tr('begint weemoedig'), 5, 3, 0, 4),
    progression(tr('jaren vijftig'), 0, 5, 3, 4),
    progression(tr('jazzy terugkeer'), 1, 4, 0, 5),
    progression(tr('zwevend, zonder thuis'), 3, 4, 2, 5),
  ],
};

const CENTER = 60;

/** Notes of one chord in a given inversion, as close as possible to `center`. */
function stack(tones: number[], inversion: number, center: number): number[] {
  const order = [...tones.slice(inversion), ...tones.slice(0, inversion)];
  const notes = [order[0]];
  for (const pc of order.slice(1)) {
    const last = notes[notes.length - 1];
    notes.push(last + (mod12(pc - last) || 12));
  }
  const middle = notes.reduce((a, b) => a + b, 0) / notes.length;
  const octave = Math.round((center - middle) / 12) * 12;
  return notes.map((n) => n + octave);
}

/** How far the voices travel between two chords. */
const movement = (from: number[], to: number[]) =>
  to.reduce((sum, n) => sum + Math.min(...from.map((m) => Math.abs(m - n))), 0);

/** Turns chords into notes. "auto" picks the inversion that moves least. */
export function voiceChords(key: Key, chords: Chord[]): number[][] {
  let previous: number[] | null = null;
  return chords.map((chord) => {
    const tones = chordTones(key, chord);
    let notes: number[];
    if (chord.inversion !== 'auto') {
      notes = stack(tones, chord.inversion, CENTER);
    } else {
      const options = tones.map((_, i) => stack(tones, i, CENTER));
      const cost = (o: number[]) => {
        const drift = Math.abs(o.reduce((a, b) => a + b, 0) / o.length - CENTER);
        return previous ? movement(previous, o) + drift * 0.3 : drift;
      };
      notes = options.reduce((best, o) => (cost(o) < cost(best) ? o : best));
    }
    previous = notes;
    return notes;
  });
}
