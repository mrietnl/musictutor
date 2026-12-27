import type { Drum } from './rhythms';
import type { Score } from './score';
import { PARTS, PART_NAMES } from './song';
import { tr } from './i18n';

const TICKS_PER_BEAT = 480;
const TICKS_PER_STEP = TICKS_PER_BEAT / 4;
/** General MIDI: drums live on channel 10, with a fixed note per drum. */
const DRUM_CHANNEL = 9;
const DRUM_NOTES: Record<Drum, number> = {
  kick: 36,
  rim: 37,
  snare: 38,
  clap: 39,
  hat: 42,
  open: 46,
  ride: 51,
  conga: 63,
  shaker: 70,
};

interface MidiEvent {
  tick: number;
  /** At the same moment: names first, then note ends, then note starts. */
  order: number;
  bytes: number[];
}

/** MIDI writes numbers in groups of 7 bits; all but the last have the high bit set. */
function variable(value: number): number[] {
  const bytes = [value & 0x7f];
  for (let v = value >> 7; v > 0; v >>= 7) bytes.unshift((v & 0x7f) | 0x80);
  return bytes;
}
const int = (value: number, size: number) =>
  Array.from({ length: size }, (_, i) => (value >> (8 * (size - 1 - i))) & 0xff);
const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));
const meta = (type: number, data: number[]) => [0xff, type, ...variable(data.length), ...data];
const text = (type: number, value: string) => meta(type, [...new TextEncoder().encode(value)]);

function track(events: MidiEvent[]): number[] {
  const sorted = [...events].sort((a, b) => a.tick - b.tick || a.order - b.order);
  let tick = 0;
  const body = sorted.flatMap((e) => {
    const bytes = [...variable(e.tick - tick), ...e.bytes];
    tick = e.tick;
    return bytes;
  });
  body.push(0, ...meta(0x2f, []));
  return [...ascii('MTrk'), ...int(body.length, 4), ...body];
}

function notes(
  name: string,
  channel: number,
  list: { note: number; start: number; length: number; velocity: number }[],
): MidiEvent[] {
  return [
    { tick: 0, order: 0, bytes: text(0x03, name) },
    ...list.flatMap(({ note, start, length, velocity }): MidiEvent[] => [
      {
        tick: Math.round(start * TICKS_PER_STEP),
        order: 2,
        bytes: [0x90 | channel, note, velocity],
      },
      {
        tick: Math.round((start + length) * TICKS_PER_STEP),
        order: 1,
        bytes: [0x80 | channel, note, 0],
      },
    ]),
  ];
}

/** A standard MIDI file with a track per part, and the sections as markers. */
export function midiFile(score: Score, bpm: number, title: string): Uint8Array<ArrayBuffer> {
  const start: MidiEvent[] = [
    { tick: 0, order: 0, bytes: text(0x03, title) },
    { tick: 0, order: 0, bytes: meta(0x51, int(Math.round(60_000_000 / bpm), 3)) },
    { tick: 0, order: 0, bytes: meta(0x58, [4, 2, 24, 8]) },
    ...score.sections.map((s) => ({
      tick: s.start * TICKS_PER_STEP,
      order: 0,
      bytes: text(0x06, s.name),
    })),
  ];
  const tracks = [
    start,
    ...PARTS.map((part, i) =>
      notes(
        PART_NAMES[part],
        i,
        score.parts[part].map((n) => ({ ...n, velocity: 102 })),
      ),
    ),
    notes(
      tr('Ritme'),
      DRUM_CHANNEL,
      score.drums.map((d) => ({
        note: DRUM_NOTES[d.drum],
        start: d.start,
        length: 1,
        velocity: Math.max(1, Math.round(d.loudness * 127)),
      })),
    ),
  ].map(track);
  return new Uint8Array([
    ...ascii('MThd'),
    ...int(6, 4),
    ...int(1, 2),
    ...int(tracks.length, 2),
    ...int(TICKS_PER_BEAT, 2),
    ...tracks.flat(),
  ]);
}
