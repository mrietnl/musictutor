import { describe, expect, it } from 'vitest';
import {
  type Circuit,
  SHOWN_SECONDS,
  TEST_TONES,
  circuitResponseDb,
  resistance,
  testWave,
  voltages,
} from './circuit';

/** The textbook answer for the analog circuit, in dB. */
function analogDb(f: number, { stages, cutoff, feedback }: Circuit) {
  const w = f / cutoff;
  if (stages === 1) return -10 * Math.log10(1 + w * w);
  // (1 + jw)^4 + k
  const re = 1 - 6 * w * w + w ** 4 + feedback;
  const im = 4 * w - 4 * w ** 3;
  return -20 * Math.log10(Math.hypot(re, im));
}

const circuits: Circuit[] = [
  { stages: 1, cutoff: 800, feedback: 0 },
  { stages: 4, cutoff: 800, feedback: 0 },
  { stages: 4, cutoff: 800, feedback: 2 },
  { stages: 4, cutoff: 800, feedback: 3.8 },
];

describe('schakeling van het filter', () => {
  it('klinkt zoals de analoge schakeling hoort te doen', () => {
    for (const circuit of circuits)
      for (const f of [50, 200, 800, 1600, 3200])
        expect(Math.abs(circuitResponseDb(f, circuit, 48000) - analogDb(f, circuit))).toBeLessThan(
          1,
        );
  });

  it('laat in het plaatje dezelfde demping zien als je hoort', () => {
    const points = 2000;
    for (const circuit of circuits)
      for (const tone of Object.values(TEST_TONES)) {
        const out = voltages(circuit, tone, points).at(-1)!;
        // Strength of the fundamental, compared with that of the square wave that goes in.
        const strength = (at: (p: number) => number) => {
          let re = 0;
          let im = 0;
          for (let p = 0; p < points; p++) {
            const angle = 2 * Math.PI * tone * SHOWN_SECONDS * ((p + 0.5) / points);
            re += at(p) * Math.cos(angle);
            im += at(p) * Math.sin(angle);
          }
          return Math.hypot(re, im);
        };
        const input = strength((p) => testWave(tone, ((p + 0.5) / points) * SHOWN_SECONDS));
        const db = 20 * Math.log10(strength((p) => out[p]) / input);
        expect(Math.abs(db - analogDb(tone, circuit))).toBeLessThan(0.3);
      }
  });

  it('blijft in het hele bereik van de knoppen rekenbaar', () => {
    for (const cutoff of [40, 16000])
      for (const feedback of [0, 3.8])
        for (const row of voltages({ stages: 4, cutoff, feedback }, 100, 600))
          expect(row.every(Number.isFinite)).toBe(true);
  });

  it('zet de cutoff om in een weerstand', () => {
    expect(resistance(1591.55)).toBeCloseTo(10000, 0);
  });
});
