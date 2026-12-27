import {
  type Chord,
  type Key,
  PROGRESSIONS,
  canSuspend,
  chordTones,
  closest,
  nearestShift,
  plain,
  sameChord,
  scaleOf,
  voiceChords,
} from './harmony';
import { FORMS, type Section, sanitizeSections } from './arrange';
import { type Note, STEPS_PER_BAR, suggestBass, suggestMelody } from './phrases';
import { type StyleId, isStyle } from './rhythms';
import { tr } from './i18n';

export { type Note, STEPS_PER_BAR } from './phrases';

export type PartId = 'bas' | 'akkoorden' | 'melodie';
export const PARTS: readonly PartId[] = ['bas', 'akkoorden', 'melodie'];
export const PART_NAMES: Record<PartId, string> = {
  bas: tr('Bas'),
  akkoorden: tr('Akkoorden'),
  melodie: tr('Melodie'),
};
/** Parts you draw yourself; the chord part follows from the chords. */
export type DrawnPart = Exclude<PartId, 'akkoorden'>;

export const BARS = 4;
export const STEPS = BARS * STEPS_PER_BAR;

/** Four bars of harmony. A section of the song plays one loop, once or more. */
export interface Loop {
  chords: Chord[];
  bas: Note[];
  melodie: Note[];
}

export interface Song {
  key: Key;
  bpm: number;
  /** How the drums play, and whether everything swings. */
  style: StyleId;
  loops: Loop[];
  sections: Section[];
}

export const MAX_LOOPS = 4;

export const BPM_RANGE = { min: 60, max: 180 };
/** Lowest and highest note of each piano roll. */
export const ROLL_RANGE: Record<PartId, [number, number]> = {
  bas: [24, 60],
  akkoorden: [48, 84],
  melodie: [55, 91],
};

const mod12 = (n: number) => ((n % 12) + 12) % 12;
export const barOf = (step: number) => Math.floor(step / STEPS_PER_BAR);

/** Moves a note by octaves until it fits the part. */
function fit(note: number, part: PartId): number {
  const [low, high] = ROLL_RANGE[part];
  while (note < low) note += 12;
  while (note > high) note -= 12;
  return note;
}

export function notesOf(key: Key, loop: Loop, part: PartId): Note[] {
  if (part !== 'akkoorden') return loop[part];
  return voiceChords(key, loop.chords).flatMap((notes, bar) =>
    notes.map((note) => ({ start: bar * STEPS_PER_BAR, length: STEPS_PER_BAR - 1, note })),
  );
}

/** Changes the key and takes everything along. */
export function changeKey(song: Song, key: Key): Song {
  const from = scaleOf(song.key);
  const to = scaleOf(key);
  const shift = nearestShift(song.key.tonic, key.tonic);
  const move = (loop: Loop, part: DrawnPart) =>
    loop[part].map((n) => {
      const degree = from.indexOf(mod12(n.note));
      const target = n.note + shift;
      return { ...n, note: fit(degree < 0 ? target : closest(target, [to[degree]]), part) };
    });
  const loops = song.loops.map((loop) => ({
    chords: loop.chords.map((c) => valid(key, c)),
    bas: move(loop, 'bas'),
    melodie: move(loop, 'melodie'),
  }));
  return { ...song, key, loops };
}

function valid(key: Key, chord: Chord): Chord {
  return {
    ...chord,
    raised: chord.raised && key.mode === 'minor' && chord.degree === 4 && chord.kind !== 'sus4',
    kind: chord.kind === 'sus4' && !canSuspend(key, chord) ? 'triad' : chord.kind,
  };
}

/** Replaces the chord of one bar. The bass follows; the melody stays yours. */
export function changeChord(key: Key, loop: Loop, bar: number, next: Chord): Loop {
  const chord = valid(key, next);
  const before = chordTones(key, loop.chords[bar]);
  const after = chordTones(key, chord);
  const shift = nearestShift(before[0], after[0]);
  const bas = loop.bas.map((n) => {
    if (barOf(n.start) !== bar) return n;
    const tone = before.indexOf(mod12(n.note));
    const targets = tone >= 0 ? [after[tone] ?? after[0]] : scaleOf(key);
    return { ...n, note: fit(closest(n.note + shift, targets), 'bas') };
  });
  return { ...loop, chords: loop.chords.map((c, i) => (i === bar ? chord : c)), bas };
}

export const changeChords = (key: Key, loop: Loop, chords: Chord[]) =>
  chords.reduce((l, chord, bar) => changeChord(key, l, bar, chord), loop);

/** A second loop that differs enough from the first to serve as a chorus. */
export function contrast(key: Key, loop: Loop): Loop {
  // Fixed numbers, so everyone starts with the same chorus.
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const [first, second] = [PROGRESSIONS[key.mode][1].chords, PROGRESSIONS[key.mode][0].chords];
  const chords = sameChord(first[0], loop.chords[0]) ? second : first;
  return {
    chords,
    bas: suggestBass(key, chords, 'puls'),
    melodie: suggestMelody(key, chords, random, 76),
  };
}

export const loopInUse = (song: Song, index: number) => song.sections.some((s) => s.loop === index);

/** Only for loops that no section plays. */
export const removeLoop = (song: Song, index: number): Song => ({
  ...song,
  loops: song.loops.filter((_, i) => i !== index),
  sections: song.sections.map((s) => (s.loop > index ? { ...s, loop: s.loop - 1 } : s)),
});

/* Start and storage */

const list = (...notes: [number, number, number][]): Note[] =>
  notes.map(([start, length, note]) => ({ start, length, note }));

const START_KEY: Key = { tonic: 9, mode: 'minor' };
const startLoop: Loop = {
  chords: [plain(0), plain(5), plain(2), plain(6)],
  bas: suggestBass(START_KEY, [plain(0), plain(5), plain(2), plain(6)], 'sprong'),
  melodie: list(
    [0, 4, 76],
    [4, 2, 74],
    [6, 2, 72],
    [8, 6, 69],
    [16, 4, 72],
    [20, 2, 74],
    [22, 2, 72],
    [24, 6, 69],
    [32, 4, 67],
    [36, 2, 72],
    [38, 2, 74],
    [40, 6, 76],
    [48, 4, 74],
    [52, 2, 72],
    [54, 2, 71],
    [56, 6, 67],
  ),
};
export const START_SONG: Song = {
  key: START_KEY,
  bpm: 110,
  style: 'house',
  loops: [startLoop, contrast(START_KEY, startLoop)],
  sections: FORMS[0].make(),
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isInt = (v: unknown, min: number, max: number): v is number =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

function sanitizeLoop(key: Key, data: unknown): Loop | null {
  if (!isRecord(data) || !Array.isArray(data.chords) || data.chords.length !== BARS) return null;
  const notes = (part: DrawnPart): Note[] => {
    const stored = data[part];
    if (!Array.isArray(stored)) return [];
    const [low, high] = ROLL_RANGE[part];
    return stored
      .filter(
        (n) =>
          isRecord(n) &&
          isInt(n.start, 0, STEPS - 1) &&
          isInt(n.length, 1, STEPS - n.start) &&
          isInt(n.note, low, high),
      )
      .map(({ start, length, note }) => ({ start, length, note }));
  };
  return {
    chords: data.chords.map((c) => {
      if (!isRecord(c) || !isInt(c.degree, 0, 6)) return plain(0);
      return valid(key, {
        degree: c.degree,
        raised: c.raised === true,
        kind: c.kind === 'seventh' || c.kind === 'sus4' ? c.kind : 'triad',
        inversion: isInt(c.inversion, 0, 2) ? (c.inversion as 0 | 1 | 2) : 'auto',
      });
    }),
    bas: notes('bas'),
    melodie: notes('melodie'),
  };
}

/** Turns stored data into a valid song; anything broken falls back. */
export function sanitizeSong(data: unknown): Song {
  if (!isRecord(data)) return START_SONG;
  const { bpm } = data;
  const stored = data.key;
  if (!isRecord(stored) || !isInt(stored.tonic, 0, 11)) return START_SONG;
  if (stored.mode !== 'major' && stored.mode !== 'minor') return START_SONG;
  const key: Key = { tonic: stored.tonic, mode: stored.mode };
  // The version before "Opbouw" stored a single loop in the song itself.
  const single = !Array.isArray(data.loops);
  const loops = (single ? [data] : (data.loops as unknown[]).slice(0, MAX_LOOPS))
    .map((l) => sanitizeLoop(key, l))
    .filter((l) => l !== null);
  if (!loops.length) return START_SONG;
  if (single) loops.push(contrast(key, loops[0]));
  return {
    key,
    bpm: isInt(bpm, BPM_RANGE.min, BPM_RANGE.max) ? bpm : START_SONG.bpm,
    style: isStyle(data.style) ? data.style : START_SONG.style,
    loops,
    sections: sanitizeSections(data.sections, loops.length),
  };
}
