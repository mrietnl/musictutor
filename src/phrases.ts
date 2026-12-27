import { type Chord, type Key, chordTones, closest, scaleOf } from './harmony';
import { tr } from './i18n';

export const STEPS_PER_BAR = 16;

/** Start and length in sixteenth notes. */
export interface Note {
  start: number;
  length: number;
  note: number;
}

export type BassPattern = 'lang' | 'puls' | 'sprong';
export const BASS_PATTERNS: Record<BassPattern, string> = {
  lang: tr('Lange noten'),
  puls: tr('Achtsten'),
  sprong: tr('Met octaafsprong'),
};

export function suggestBass(key: Key, chords: Chord[], pattern: BassPattern): Note[] {
  return chords.flatMap((chord, bar) => {
    const root = closest(33, [chordTones(key, chord)[0]]);
    const at = (step: number, length: number, note = root) => ({
      start: bar * STEPS_PER_BAR + step,
      length,
      note,
    });
    if (pattern === 'lang') return [at(0, 15)];
    if (pattern === 'puls') return [0, 2, 4, 6, 8, 10, 12, 14].map((s) => at(s, 1));
    return [at(0, 2), at(3, 2), at(6, 2), at(8, 2), at(11, 2), at(14, 2, root + 12)];
  });
}

const RHYTHMS: [start: number, length: number][][] = [
  [
    [0, 4],
    [4, 2],
    [6, 2],
    [8, 6],
  ],
  [
    [0, 3],
    [3, 3],
    [6, 2],
    [8, 4],
    [12, 3],
  ],
  [
    [0, 6],
    [6, 2],
    [8, 7],
  ],
  [
    [2, 2],
    [4, 4],
    [8, 2],
    [10, 2],
    [12, 3],
  ],
  [
    [0, 2],
    [2, 2],
    [4, 4],
    [8, 7],
  ],
];

/**
 * Chord tones on the first and third beat, small steps in between, and a
 * rhythm that returns (A A B A), which makes it sound like a melody.
 */
export function suggestMelody(
  key: Key,
  chords: Chord[],
  random: () => number = Math.random,
  /** Around which note the melody moves; a chorus usually sits a little higher. */
  center = 72,
): Note[] {
  const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)];
  const a = pick(RHYTHMS);
  const b = pick(RHYTHMS.filter((r) => r !== a));
  const scale = scaleOf(key);
  const step = (from: number, direction: number) => {
    let n = from + direction;
    while (!scale.includes(n % 12)) n += direction;
    return n;
  };
  let current = center - 3 + Math.floor(random() * 7);
  return [a, a, b, a].flatMap((rhythm, bar) => {
    const tones = chordTones(key, chords[bar]);
    return rhythm.map(([start, length]) => {
      // Lean back towards the middle, so the line does not wander off.
      const direction = random() < 0.5 + (center - current) * 0.06 ? 1 : -1;
      if (start % 8 === 0) current = closest(current + direction * pick([0, 2, 3]), tones);
      else current = step(current, direction);
      return { start: bar * STEPS_PER_BAR + start, length, note: current };
    });
  });
}
