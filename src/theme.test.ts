import { describe, expect, it } from 'vitest';
import { THEMES, themeOr } from './theme';
import css from './themes.css?raw';

function colorsOf(id: string) {
  const block = css.split(`[data-theme='${id}'] {`)[1].split('}')[0];
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]),
  );
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string) {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

const VIEWS = ['opbouw', 'harmonie', 'synthesizer', 'elektronica', 'vrij', 'soundscaping', 'modulair'];
/** Text, and the ground it stands on. */
const PAIRS = [
  ...['ink', 'muted', 'melodie'].flatMap((c) => [
    [c, 'page'],
    [c, 'module'],
  ]),
  ...['sound', 'motion', 'bas', 'home', 'away', 'tension'].map((c) => [c, 'module']),
  ['on-sound', 'sound'],
  ['on-motion', 'motion'],
  ['on-hand', 'bas'],
  ['on-hand', 'melodie'],
  ...['home', 'away', 'tension'].map((c) => ['on-role', c]),
  ...['screen-ink', 'screen-text', 'screen-sound', 'screen-filter'].map((c) => [c, 'screen']),
  ...VIEWS.map((v) => ['on-tile', `tile-${v}`]),
];

describe('themes', () => {
  it.each(THEMES.map((t) => t.id))('%s stays readable', (id) => {
    const colors = colorsOf(id);
    const weak = PAIRS.filter(([a, b]) => !(contrast(colors[a], colors[b]) >= 4.5));
    expect(weak).toEqual([]);
  });

  it('falls back on the first theme', () => {
    expect(themeOr('nachtclub')).toBe('nachtclub');
    expect(themeOr('onbekend')).toBe('festival');
    expect(themeOr(null)).toBe('festival');
  });
});
