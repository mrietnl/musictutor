import { afterEach, expect, it, vi } from 'vitest';
import { LANGUAGES } from './i18n';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

it.each(LANGUAGES.map(({ id }) => id))('geeft in %s elke knop van een geluid een eigen naam', async (id) => {
  vi.resetModules();
  vi.stubGlobal('document', { documentElement: {} });
  vi.stubGlobal('localStorage', { getItem: () => id, setItem: () => {} });
  const { language } = await import('./i18n');
  const { SOUNDS, knobsOf } = await import('./scape-catalog');
  expect(language).toBe(id);
  const double = SOUNDS.flatMap((sound) => {
    const labels = knobsOf(sound.id).map(({ label }) => label);
    return labels.filter((l, i) => labels.indexOf(l) < i).map((l) => `${sound.id}: ${l}`);
  });
  expect(double).toEqual([]);
});
