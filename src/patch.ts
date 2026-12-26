export type Wave = 'sine' | 'triangle' | 'sawtooth' | 'square';
export type LfoTarget = 'filter' | 'pitch' | 'volume';

/** Everything that defines one synthesizer sound. */
export interface Patch {
  osc1Wave: Wave;
  osc1Level: number;
  osc2Wave: Wave;
  osc2Level: number;
  /** Semitones relative to oscillator 1. */
  osc2Semitones: number;
  /** Cents relative to oscillator 1. */
  osc2Fine: number;
  /** Hz */
  cutoff: number;
  /** dB of boost at the cutoff frequency. */
  resonance: number;
  /** Octaves the filter envelope opens the filter. */
  filterEnvAmount: number;
  filterAttack: number;
  filterDecay: number;
  filterSustain: number;
  filterRelease: number;
  ampAttack: number;
  ampDecay: number;
  ampSustain: number;
  ampRelease: number;
  lfoTarget: LfoTarget;
  lfoWave: Wave;
  /** Hz */
  lfoRate: number;
  lfoDepth: number;
  volume: number;
}

export type NumericParam = {
  [K in keyof Patch]: Patch[K] extends number ? K : never;
}[keyof Patch];

export type ChoiceParam = Exclude<keyof Patch, NumericParam>;

export interface Range {
  min: number;
  max: number;
  curve?: 'linear' | 'log';
  step?: number;
}

const time: Range = { min: 0.002, max: 5, curve: 'log' };
const unit: Range = { min: 0, max: 1 };

export const RANGES: Record<NumericParam, Range> = {
  osc1Level: unit,
  osc2Level: unit,
  osc2Semitones: { min: -24, max: 24, step: 1 },
  osc2Fine: { min: -50, max: 50, step: 1 },
  cutoff: { min: 40, max: 16000, curve: 'log' },
  resonance: { min: 0, max: 24 },
  filterEnvAmount: { min: 0, max: 6 },
  filterAttack: time,
  filterDecay: time,
  filterSustain: unit,
  filterRelease: time,
  ampAttack: time,
  ampDecay: time,
  ampSustain: unit,
  ampRelease: time,
  lfoRate: { min: 0.1, max: 20, curve: 'log' },
  lfoDepth: unit,
  volume: unit,
};

export const WAVES: readonly Wave[] = ['sine', 'triangle', 'sawtooth', 'square'];
export const LFO_TARGETS: readonly LfoTarget[] = ['filter', 'pitch', 'volume'];

const CHOICES: Record<ChoiceParam, readonly string[]> = {
  osc1Wave: WAVES,
  osc2Wave: WAVES,
  lfoWave: WAVES,
  lfoTarget: LFO_TARGETS,
};

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** The same sound with its filter wide open and standing still. */
export const withoutFilter = (patch: Patch): Patch => ({
  ...patch,
  cutoff: RANGES.cutoff.max,
  resonance: 0,
  filterEnvAmount: 0,
  lfoDepth: patch.lfoTarget === 'filter' ? 0 : patch.lfoDepth,
});

/** Knob position (0 to 1) to value. */
export function toValue(range: Range, position: number): number {
  const p = clamp(position, 0, 1);
  const raw =
    range.curve === 'log'
      ? range.min * (range.max / range.min) ** p
      : range.min + (range.max - range.min) * p;
  const stepped = range.step ? Math.round(raw / range.step) * range.step : raw;
  return clamp(stepped, range.min, range.max);
}

/** Value to knob position (0 to 1). */
export function toPosition(range: Range, value: number): number {
  const v = clamp(value, range.min, range.max);
  return range.curve === 'log'
    ? Math.log(v / range.min) / Math.log(range.max / range.min)
    : (v - range.min) / (range.max - range.min);
}

/** Turns stored data into a valid patch; anything missing or wrong falls back. */
export function sanitizePatch(data: unknown, fallback: Patch): Patch {
  const source = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>;
  const result: Record<string, unknown> = { ...fallback };
  for (const [key, range] of Object.entries(RANGES)) {
    const v = source[key];
    if (typeof v === 'number' && Number.isFinite(v)) result[key] = clamp(v, range.min, range.max);
  }
  for (const [key, options] of Object.entries(CHOICES)) {
    const v = source[key];
    if (typeof v === 'string' && options.includes(v)) result[key] = v;
  }
  return result as unknown as Patch;
}
