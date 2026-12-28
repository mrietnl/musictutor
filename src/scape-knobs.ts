import type { Range } from './patch';
import { decimal } from './i18n';

export interface KnobSpec {
  key: string;
  label: string;
  range: Range;
  format: (value: number) => string;
  start: number;
  /** What it does, in a sentence or two. */
  help?: string;
}

export const percent = (v: number) => `${Math.round(v * 100)}%`;
export const hertz = (v: number) =>
  v < 1000 ? `${Math.round(v)} Hz` : `${decimal(v / 1000, 1)} kHz`;
export const decibels = (v: number) => `${Math.round(v)} dB`;
export const slow = (v: number) => `${decimal(v, 1)} Hz`;
export const seconds = (v: number) => (v < 10 ? `${decimal(v, 1)} s` : `${Math.round(v)} s`);
export const milliseconds = (v: number) => (v < 1 ? `${Math.round(v * 1000)} ms` : seconds(v));
export const times = (v: number) => `${decimal(v, v < 10 ? 1 : 0)}/s`;
export const count = (v: number) => String(Math.round(v));
export const octaves = (v: number) => `${decimal(v, 1)} oct`;
export const ratio = (v: number) => `× ${decimal(v, 1)}`;

export const unit: Range = { min: 0, max: 1 };
export const log = (min: number, max: number): Range => ({ min, max, curve: 'log' });

export const spec = (
  key: string,
  label: string,
  range: Range,
  format: KnobSpec['format'],
  start: number,
  help?: string,
): KnobSpec => ({ key, label, range, format, start, help });

export const startOf = (knobs: KnobSpec[]) =>
  Object.fromEntries(knobs.map(({ key, start }) => [key, start]));

/** Anything as an object, so that reading a field never fails. */
export const record = (data: unknown) =>
  (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>;

/** Stored numbers within the range of their knob; anything missing or wrong falls back. */
export function readValues(data: unknown, knobs: KnobSpec[], fallback = startOf(knobs)) {
  const stored = record(data);
  return Object.fromEntries(
    knobs.map(({ key, range }) => {
      const v = stored[key];
      const valid = typeof v === 'number' && Number.isFinite(v);
      return [key, valid ? Math.min(range.max, Math.max(range.min, v)) : fallback[key]];
    }),
  );
}
