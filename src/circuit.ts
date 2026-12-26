import { lowpassDb } from './filter-curve';

/**
 * An idealised analog lowpass: one resistor and capacitor, or four of them in a row
 * with buffers in between and feedback from the last to the first, as in a ladder filter.
 */
export interface Circuit {
  stages: 1 | 4;
  /** Hz, where one stage starts to work. */
  cutoff: number;
  /** How much of the output goes back to the input. At 4 the filter whistles by itself. */
  feedback: number;
}

export const SELF_OSCILLATION = 4;
/** Farads. Every stage has the same capacitor, so the resistor alone sets the cutoff. */
export const CAPACITOR = 10e-9;
/** The tones in the picture, in Hz, and how much time the picture shows. */
export const TEST_TONES = { laag: 100, hoog: 800 } as const;
export const SHOWN_SECONDS = 0.02;

export const resistance = (cutoff: number) => 1 / (2 * Math.PI * CAPACITOR * cutoff);

/** Above hearing and within what a browser filter can do. */
const TOP = 20000;

interface LowpassSetting {
  frequency: number;
  /** dB, as the browser's lowpass wants it. */
  q: number;
}

/**
 * The same circuit as two of the browser's own lowpass filters and a volume.
 * With four stages: (s + 1)^4 + k = 0 has two pairs of poles, one pair per lowpass.
 */
export function asLowpasses({ stages, cutoff, feedback }: Circuit): {
  filters: [LowpassSetting, LowpassSetting];
  gain: number;
} {
  const decibel = (q: number) => 20 * Math.log10(q);
  if (stages === 1) {
    // A single stage has one pole; the second one of this lowpass sits above hearing.
    const frequency = Math.sqrt(cutoff * TOP);
    return {
      filters: [
        { frequency, q: decibel(frequency / (cutoff + TOP)) },
        { frequency: TOP, q: decibel(Math.SQRT1_2) },
      ],
      gain: 1,
    };
  }
  const shift = (feedback / SELF_OSCILLATION) ** 0.25;
  const pair = (real: number): LowpassSetting => {
    const size = Math.hypot(real, shift);
    return { frequency: Math.min(TOP, cutoff * size), q: decibel(size / (2 * real)) };
  };
  return { filters: [pair(1 - shift), pair(1 + shift)], gain: 1 / (1 + feedback) };
}

/** What you hear of the circuit at frequency f, in dB. */
export function circuitResponseDb(f: number, circuit: Circuit, sampleRate: number): number {
  const { filters, gain } = asLowpasses(circuit);
  return filters.reduce(
    (sum, { frequency, q }) => sum + lowpassDb(f, frequency, q, sampleRate),
    20 * Math.log10(gain),
  );
}

/** A square wave between -1 and 1. */
export const testWave = (tone: number, time: number) => ((time * tone) % 1 < 0.5 ? 1 : -1);

/**
 * The voltage on every capacitor while a square wave goes in, after it has settled.
 * Returns one row per stage, spread evenly over SHOWN_SECONDS.
 */
export function voltages(circuit: Circuit, tone: number, points: number): Float32Array[] {
  const { stages, feedback } = circuit;
  const speed = 2 * Math.PI * circuit.cutoff;
  const k = stages === 4 ? feedback : 0;
  const perPoint = Math.ceil((SHOWN_SECONDS / points) * speed * 8);
  const dt = SHOWN_SECONDS / points / perPoint;

  // Long enough for the slowest pole to die out.
  const slowest = speed * (1 - (k / SELF_OSCILLATION) ** 0.25);
  const warmUp = Math.ceil(5 / slowest / SHOWN_SECONDS);

  let v = new Array<number>(stages).fill(0);
  const slope = (state: number[], input: number) =>
    state.map((x, i) => speed * ((i === 0 ? input - k * state[stages - 1] : state[i - 1]) - x));
  const step = (input: number) => {
    const at = (d: number[], h: number) => v.map((x, i) => x + d[i] * h);
    const a = slope(v, input);
    const b = slope(at(a, dt / 2), input);
    const c = slope(at(b, dt / 2), input);
    const d = slope(at(c, dt), input);
    v = v.map((x, i) => x + (dt / 6) * (a[i] + 2 * b[i] + 2 * c[i] + d[i]));
  };

  // Time 0 is the start of the picture, a whole number of turns after the wave began.
  const turns = Math.ceil(warmUp * SHOWN_SECONDS * tone) + 1;
  const time = (window: number, p: number) =>
    turns / tone + (window - warmUp + p / points) * SHOWN_SECONDS;

  const rows = Array.from({ length: stages }, () => new Float32Array(points));
  for (let window = 0; window <= warmUp; window++) {
    for (let p = 0; p < points; p++) {
      if (window === warmUp) rows.forEach((row, i) => (row[p] = v[i]));
      for (let n = 0; n < perPoint; n++) {
        step(testWave(tone, time(window, p + (n + 0.5) / perPoint)));
      }
    }
  }
  return rows;
}
