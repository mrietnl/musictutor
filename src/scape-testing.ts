import { expect } from 'vitest';
import { SOUNDS, soundOf } from './scape-catalog';
import { differences } from './scape-hearing';
import { type Values, loudnessOf, renderSound } from './scape-sounds';

/** Chance that repeats itself (mulberry32). */
export function dice(seed = 1) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

const RATE = 32000;

/** Renders a sound and checks that it is whole: no holes, no clicks, not too loud. */
function whole(id: string, values: Values, what: string) {
  const sound = soundOf(id);
  const samples = renderSound(sound, { ...sound.base, ...values }, RATE, dice());
  let peak = 0;
  for (const v of samples) peak = Number.isFinite(v) ? Math.max(peak, Math.abs(v)) : Infinity;
  expect(peak, what).toBeGreaterThan(0.01);
  expect(peak, what).toBeLessThanOrEqual(0.801);
  expect(Math.abs(samples.at(-1)!), what).toBeLessThan(0.001);
  return samples;
}

/** Checks one part of the catalog, so that the parts can run side by side. */
export function checkSounds(part: number, parts: number) {
  for (const { id, own, special, level } of SOUNDS.filter((_, i) => i % parts === part)) {
    const plain = whole(id, {}, id);
    const loud = loudnessOf(plain, RATE) / level;
    expect(loud, id).toBeLessThan(0.1);
    // Single ticks stay softer, because their peaks may not go any higher.
    expect(loud, id).toBeGreaterThan(0.02);
    for (const { key, range } of own) {
      const what = `${id} ${key}`;
      const low = whole(id, { [key]: range.min }, what);
      const high = whole(id, { [key]: range.max }, what);
      const same = low.length === high.length && low.every((v, i) => v === high[i]);
      expect(same, what).toBe(false);
    }
    for (const { key, range, start } of special) {
      const what = `${id} ${key}`;
      expect(whole(id, { [key]: start }, what), `${what} op zijn begin`).toEqual(plain);
      const changes = [range.min, range.max].map((v) =>
        Math.max(...Object.values(differences(whole(id, { [key]: v }, what), plain, RATE))),
      );
      // A shifted beat is as loud and as bright as before, so there the samples decide.
      if (key === 'swing') expect(Math.max(...changes), what).toBeGreaterThan(0);
      else expect(Math.max(...changes), what).toBeGreaterThan(0.35);
    }
  }
}
