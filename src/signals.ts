/** Idealised signals of the circuits on the page Elektronica, evenly spread over the picture. */

export const POINTS = 800;

/** Supply for the oscillator and the LFO, in volts, and their capacitors in farads. */
export const VOLTS = 5;
export const OSCILLATOR_CAPACITOR = 10e-9;
export const LFO_CAPACITOR = 1e-6;
export const ENVELOPE_CAPACITOR = 1e-6;

export const sample = (f: (position: number) => number, points = POINTS) =>
  Float32Array.from({ length: points }, (_, p) => f(p / points));

/** Part of a sawtooth period spent on emptying the capacitor. */
const RESET = 0.04;

/** Capacitor voltage from 0 to 1: a steady current fills it, a switch empties it. */
export function sawtooth(phase: number): number {
  const p = phase % 1;
  return p < 1 - RESET ? p / (1 - RESET) : (1 - p) / RESET;
}
export const emptying = (phase: number) => (phase % 1 >= 1 - RESET ? 1 : 0);

/** Amperes that make the oscillator run at a frequency: the charge of one period, each period. */
export const oscillatorCurrent = (frequency: number) => OSCILLATOR_CAPACITOR * VOLTS * frequency;

/** Capacitor voltage from 0 to 1 while the LFO fills and empties it with the same current. */
export const triangle = (phase: number) => 1 - Math.abs(2 * (phase % 1) - 1);
export const filling = (phase: number) => (phase % 1 < 0.5 ? 1 : 0);

/** Up and down by VOLTS in every period. */
export const lfoCurrent = (frequency: number) => 2 * LFO_CAPACITOR * VOLTS * frequency;

export interface EnvelopeTimes {
  attack: number;
  decay: number;
  /** 0 to 1 */
  sustain: number;
  release: number;
}

/** The attack aims at one and a half times the top, so that it really gets there. */
const AIM = 1.5;
/** After this many times R x C a capacitor is as good as empty. */
const SETTLED = 5;

export const attackResistance = (seconds: number) =>
  seconds / (Math.log(AIM / (AIM - 1)) * ENVELOPE_CAPACITOR);
export const fallResistance = (seconds: number) => seconds / (SETTLED * ENVELOPE_CAPACITOR);

export const enum Path {
  Release = 0,
  Attack = 1,
  Decay = 2,
}

/** One note: how long it lasts, when you let go, and the capacitor voltage from 0 to 1. */
export function envelope({ attack, decay, sustain, release }: EnvelopeTimes) {
  const pressed = attack + decay;
  const hold = Math.max(0.1, 0.35 * (pressed + release));
  const letGo = pressed + hold;
  const seconds = letGo + release * 1.1;
  const down = (t: number) =>
    t < attack
      ? AIM * (1 - Math.exp((-t / attack) * Math.log(AIM / (AIM - 1))))
      : sustain + (1 - sustain) * Math.exp((-SETTLED * (t - attack)) / decay);
  const level = (t: number) =>
    t < letGo ? down(t) : down(letGo) * Math.exp((-SETTLED * (t - letGo)) / release);
  const path = (t: number) => (t >= letGo ? Path.Release : t < attack ? Path.Attack : Path.Decay);
  return { seconds, letGo, level, path };
}

/** A sawtooth after four filter stages, built from its overtones; -1 to 1 without the filter. */
export function filteredSawtooth(tone: number, cutoff: number, turns: number): Float32Array {
  const overtones = Array.from({ length: 60 }, (_, i) => {
    const n = i + 1;
    const ratio = (n * tone) / cutoff;
    // Every stage divides by 1 + jw: smaller by its size, later by its angle.
    return { n, size: 2 / (Math.PI * n * (1 + ratio ** 2) ** 2), late: 4 * Math.atan(ratio) };
  });
  return sample((x) =>
    overtones.reduce(
      (sum, { n, size, late }) => sum - size * Math.sin(2 * Math.PI * n * turns * x - late),
      0,
    ),
  );
}

/** A pair of transistors divides a current; the input decides how. Input and output -1 to 1. */
export const transistorPair = (input: number, current: number) =>
  (current * Math.tanh(input)) / Math.tanh(1);
