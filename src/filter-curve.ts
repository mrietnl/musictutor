/** Gain in dB of one Web Audio lowpass (Q in dB) at frequency f. */
export function lowpassDb(f: number, cutoff: number, qDb: number, sampleRate: number): number {
  const w0 = (2 * Math.PI * Math.min(cutoff, sampleRate * 0.499)) / sampleRate;
  const alpha = Math.sin(w0) / (2 * 10 ** (qDb / 20));
  const c = Math.cos(w0);
  const b0 = (1 - c) / 2;
  const w = (2 * Math.PI * f) / sampleRate;
  // b = [b0, 2*b0, b0], a = [1 + alpha, -2c, 1 - alpha]
  const numerator = b0 * (2 + 2 * Math.cos(w));
  const re = 1 + alpha - 2 * c * Math.cos(w) + (1 - alpha) * Math.cos(2 * w);
  const im = 2 * c * Math.sin(w) - (1 - alpha) * Math.sin(2 * w);
  return 20 * Math.log10(Math.max(1e-9, numerator / Math.hypot(re, im)));
}

/** The synth uses two lowpass filters in series; only the second one resonates. */
export const filterResponseDb = (
  f: number,
  cutoff: number,
  resonance: number,
  sampleRate: number,
) => lowpassDb(f, cutoff, 0, sampleRate) + lowpassDb(f, cutoff, resonance, sampleRate);
