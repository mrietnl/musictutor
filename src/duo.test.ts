import { describe, expect, it } from 'vitest';
import { DUOS, DUO_IDS, type DuoId, playDuo } from './duo';
import { COLUMNS, ROWS, START_FREE, nextBar, sanitizeFree, setDuo, setRandom, vary } from './free';

const cells = (id: DuoId) =>
  [...playDuo(id, Math.random)].map((c) => {
    const [row, column] = c.split(' ');
    return { row, column: Number(column) };
  });
const columns = (list: { row: string; column: number }[], prefix: string) => [
  ...new Set(list.filter((c) => c.row.startsWith(prefix)).map((c) => c.column)),
];
const often = (id: DuoId, check: (list: ReturnType<typeof cells>) => void) => {
  for (let i = 0; i < 300; i++) check(cells(id));
};

describe('handen samen', () => {
  it('blijft altijd binnen het raster en heeft beide handen nodig', () => {
    for (const id of DUO_IDS)
      often(id, (list) => {
        for (const c of list) {
          expect(
            ROWS.some((r) => r.id === c.row),
            c.row,
          ).toBe(true);
          expect(c.column).toBeGreaterThanOrEqual(0);
          expect(c.column).toBeLessThan(COLUMNS);
        }
        expect(columns(list, 'm').length, id).toBeGreaterThan(1);
        expect(columns(list, 'a').length, id).toBeGreaterThan(1);
        expect(columns(list, 'b')).toContain(0);
        // One finger at a time in the melody.
        expect(list.filter((c) => c.row[0] === 'm')).toHaveLength(columns(list, 'm').length);
      });
  });
  it('antwoordt in hetzelfde ritme en eindigt thuis', () =>
    often('vraag', (list) => {
      expect(columns(list, 'a')).toEqual(columns(list, 'm').map((c) => c + 4));
      expect(list.at(-1)!.row).toBe('a1');
      expect(columns(list, 'm').every((c) => c < 4)).toBe(true);
    }));
  it('echoot dezelfde lijn later', () =>
    often('echo', (list) => {
      const [m, a] = ['m', 'a'].map((h) => list.filter((c) => c.row[0] === h));
      expect(a.map((c) => c.row[1])).toEqual(m.map((c) => c.row[1]));
      expect(new Set(a.map((c, i) => c.column - m[i].column)).size).toBe(1);
      expect(a[0].column).toBeGreaterThan(0);
    }));
  it('spiegelt de richting', () =>
    often('spiegel', (list) => {
      const height = { '1': 0, '3': 1, '5': 2 } as Record<string, number>;
      const [m, a] = ['m', 'a'].map((h) => list.filter((c) => c.row[0] === h));
      expect(a.map((c) => c.column)).toEqual(m.map((c) => c.column));
      a.forEach((c, i) => expect(height[c.row[1]] + height[m[i].row[1]]).toBe(2));
    }));
  it('ritst zonder elkaar te raken, en geeft in de estafette één toon door', () => {
    often('rits', (list) => {
      const left = [...columns(list, 'a'), ...columns(list, 'b')];
      expect(columns(list, 'm').some((c) => left.includes(c))).toBe(false);
    });
    often('estafette', (list) => expect(list.map((c) => c.column)).toEqual([...Array(8).keys()]));
  });
  it('slaat accenten samen', () =>
    often('accenten', (list) => expect(columns(list, 'm')).toEqual(columns(list, 'a'))));
  it('varieert elke twee maten, tot je zelf iets kiest', () => {
    for (const id of DUO_IDS) {
      expect(DUOS[id].text.length).toBeGreaterThan(20);
      const free = vary(setDuo(START_FREE, id));
      expect(sanitizeFree(JSON.parse(JSON.stringify(free)))).toEqual(free);
      expect(nextBar(free, 1)).toBe(free);
      const seen = new Set(Array.from({ length: 30 }, () => JSON.stringify(nextBar(free, 2).grid)));
      expect(seen.size, id).toBeGreaterThan(5);
      const mine = setRandom(free, 'links', false);
      expect(mine.duo).toBeNull();
      expect(nextBar(mine, 2)).toBe(mine);
    }
  });
});
