import { noteName, noteToFrequency } from './notes';
import { POINTS } from './signals';
import { decimal, tr } from './i18n';

/** Real time that fits in the picture. */
export const LIVE_SECONDS = 4;
/** The drawn wave turns this many times slower than the tone, or it would be a solid block. */
const FEWER_TURNS = 60;
const SILENT = 0.005;

/** One volt per octave, counted from C0. */
export const pitchVolts = (note: number) => (note - 12) / 12;
export const pitchLabel = (note: number) =>
  `${noteName(note)} = ${decimal(pitchVolts(note), 2)} V`;

/** What the sound engine is really doing at one moment. */
export interface Heard {
  /** The volume envelope, 0 to 1. */
  level: number;
  /** The filter envelope, 0 to 1. */
  filter: number;
  /** The LFO, -1 to 1. */
  lfo: number;
}

export const noteLabel = (note: number) => {
  const f = noteToFrequency(note);
  return `${noteName(note)} (${Math.round(f)} Hz)`;
};

const row = (value = 0) => new Float32Array(POINTS).fill(value);

/** Follows the key you pressed last, at true speed, and remembers the last few seconds. */
export class LiveNote {
  private readonly held = new Set<number>();
  /** The last seconds, oldest first: 1 while the key is down, otherwise 0. */
  readonly gate = row();
  readonly level = row();
  readonly filter = row();
  readonly lfo = row();
  /** A sawtooth with the pitch of the note, much slower and without envelope. */
  readonly wave = row();
  /** The key as a line in the graph, from -1 to 1. */
  readonly key = row(-1);
  note = 60;
  /** Seconds since the last press. */
  age = 0;
  private phase = 0;
  /** Time that did not fill a whole point yet. */
  private rest = 0;
  /** Points since you last heard something. */
  private quiet = Infinity;

  press(note: number) {
    if (!this.active) {
      for (const r of [this.gate, this.level, this.filter, this.lfo, this.wave]) r.fill(0);
      this.key.fill(-1);
      this.rest = 0;
    }
    this.held.add(note);
    this.note = note;
    this.age = 0;
    this.quiet = 0;
  }
  release(note: number) {
    this.held.delete(note);
  }
  releaseAll() {
    this.held.clear();
  }

  /** Leaves the picture to the example until the next press. */
  forget() {
    this.quiet = Infinity;
  }

  /** Until the last note has left the picture. */
  get active() {
    return this.quiet < POINTS;
  }
  get pressed() {
    return this.held.has(this.note);
  }
  get frequency() {
    return noteToFrequency(this.note);
  }

  /** Lets time pass, with what the engine really does now. */
  advance(seconds: number, heard: Heard) {
    this.age += seconds;
    this.rest += (seconds / LIVE_SECONDS) * POINTS;
    const steps = Math.min(POINTS, Math.floor(this.rest));
    this.rest -= Math.floor(this.rest);
    if (!steps) return;
    const { pressed } = this;
    const first = POINTS - steps;
    /** Moves a row along and draws a straight line to its new value. */
    const slide = (r: Float32Array, next: number) => {
      const before = r[POINTS - 1];
      r.copyWithin(0, steps);
      for (let i = 0; i < steps; i++) r[first + i] = before + ((next - before) * (i + 1)) / steps;
    };
    slide(this.level, heard.level);
    slide(this.filter, heard.filter);
    slide(this.lfo, heard.lfo);
    this.gate.copyWithin(0, steps).fill(pressed ? 1 : 0, first);
    this.key.copyWithin(0, steps).fill(pressed ? 1 : -1, first);
    this.wave.copyWithin(0, steps);
    const turn = (this.frequency / FEWER_TURNS) * (LIVE_SECONDS / POINTS);
    for (let p = first; p < POINTS; p++) {
      this.phase = (this.phase + turn) % 1;
      this.wave[p] = 2 * this.phase - 1;
    }
    this.quiet = pressed || heard.level > SILENT ? 0 : this.quiet + steps;
  }

  /** What the envelope makes the VCA do right now. */
  get doing() {
    const now = this.level[POINTS - 1];
    // Compared with a twentieth of a second ago.
    const change = now - this.level[POINTS - 1 - Math.round((0.05 / LIVE_SECONDS) * POINTS)];
    if (now < 0.01) return tr('is dicht');
    if (!this.pressed) return tr('gaat dicht');
    return change > 0.01 ? tr('gaat open') : change < -0.01 ? tr('zakt') : tr('blijft open');
  }
}
