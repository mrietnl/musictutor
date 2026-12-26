import { describe, expect, it } from 'vitest';
import {
  ENVELOPE_CAPACITOR,
  Path,
  attackResistance,
  envelope,
  fallResistance,
  filteredSawtooth,
  lfoCurrent,
  oscillatorCurrent,
  sample,
  sawtooth,
  transistorPair,
  triangle,
} from './signals';

describe('signalen van de schakelingen', () => {
  it('houdt de spanning op de condensator tussen leeg en vol', () => {
    for (const wave of [sawtooth, triangle]) {
      const v = sample((x) => wave(x * 3));
      expect(Math.min(...v)).toBeLessThan(0.05);
      expect(Math.max(...v)).toBeGreaterThan(0.95);
      expect(v.every((x) => x >= 0 && x <= 1)).toBe(true);
    }
  });

  it('vraagt voor een octaaf hoger twee keer zoveel stroom', () => {
    expect(oscillatorCurrent(220)).toBeCloseTo(11e-6);
    expect(oscillatorCurrent(440) / oscillatorCurrent(220)).toBeCloseTo(2);
    expect(lfoCurrent(1)).toBeCloseTo(10e-6);
  });

  it('volgt attack, decay, sustain en release', () => {
    const times = { attack: 0.1, decay: 0.2, sustain: 0.4, release: 0.5 };
    const { level, path, letGo, seconds } = envelope(times);
    expect(level(0)).toBe(0);
    expect(level(0.0999)).toBeCloseTo(1, 2);
    expect(level(0.1)).toBeCloseTo(1);
    expect(level(letGo - 1e-6)).toBeCloseTo(0.4, 2);
    expect(level(letGo)).toBeCloseTo(level(letGo - 1e-6), 3);
    expect(level(letGo + 0.5)).toBeLessThan(0.01);
    expect([0.05, 0.2, letGo].map(path)).toEqual([Path.Attack, Path.Decay, Path.Release]);
    expect(seconds).toBeGreaterThan(letGo + 0.5);
  });

  it('kiest weerstanden die bij die tijden horen', () => {
    // Attack: 1.5 (1 - e^(-t/RC)) reaches 1 after RC ln 3.
    expect(attackResistance(0.1) * ENVELOPE_CAPACITOR * Math.log(3)).toBeCloseTo(0.1);
    expect(fallResistance(0.5) * ENVELOPE_CAPACITOR * 5).toBeCloseTo(0.5);
  });

  it('filtert de zaagtand zoals het filter dat doet', () => {
    const size = (v: Float32Array) => Math.max(...v);
    // Wide open it is still the sawtooth, halfway up its rise after a quarter turn.
    expect(filteredSawtooth(220, 1e6, 1)[200]).toBeCloseTo(-0.5, 1);
    // At the cutoff four stages leave a quarter of the fundamental.
    expect(size(filteredSawtooth(220, 220, 1))).toBeCloseTo(2 / Math.PI / 4, 1);
    expect(size(filteredSawtooth(220, 40, 1))).toBeLessThan(0.01);
  });

  it('regelt het volume met de stroom door de transistors', () => {
    expect(transistorPair(1, 1)).toBeCloseTo(1);
    expect(transistorPair(0.5, 0.25)).toBeCloseTo(transistorPair(0.5, 1) / 4);
    expect(transistorPair(0.5, 0)).toBe(0);
  });
});
