import { describe, expect, it } from 'vitest';
import {
  FORMS,
  KINDS,
  type Section,
  advise,
  copyOf,
  energy,
  insertAfter,
  makeSection,
  move,
  sectionName,
  sectionStep,
  seconds,
  totalBars,
  update,
} from './arrange';

const kinds = (sections: Section[]) => sections.map((s) => s.kind);

describe('delen', () => {
  const song = FORMS[0].make();

  it('rekent lengte en tijd uit', () => {
    expect(totalBars(song)).toBe(80);
    expect(seconds(80, 110)).toBeCloseTo(174.5, 1);
  });
  it('nummert delen die vaker voorkomen', () => {
    expect(song.map((_, i) => sectionName(song, i))).toEqual([
      'Intro',
      'Vers 1',
      'Refrein 1',
      'Vers 2',
      'Refrein 2',
      'Outro',
    ]);
  });
  it('verplaatst, kopieert en voegt in zonder het origineel te veranderen', () => {
    expect(kinds(move(song, 0, 2))).toEqual([
      'vers',
      'refrein',
      'intro',
      'vers',
      'refrein',
      'outro',
    ]);
    expect(move(song, 0, -1)).toBe(song);
    const more = insertAfter(song, 1, copyOf(song[1]));
    expect(more[2]).toMatchObject({ kind: 'vers' });
    expect(new Set(more.map((s) => s.id)).size).toBe(7);
    expect(song).toHaveLength(6);
  });
});

describe('wat er klinkt', () => {
  const s = makeSection('refrein', { bars: 4 });
  const drums = (section: Section, step: number) =>
    sectionStep(section, step).drums.map(([d]) => d);

  it('speelt kick, klap en hihat op hun plek', () => {
    expect(drums(s, 0)).toEqual(['kick']);
    expect(drums(s, 2)).toEqual(['hat']);
    expect(drums(s, 4)).toEqual(['kick', 'clap']);
    expect(drums({ ...s, rhythm: 'uit' }, 0)).toEqual([]);
  });
  it('laat bas en ritme weg in de laatste maat', () => {
    const thin = { ...s, ending: 'dun' as const };
    expect(sectionStep(thin, 47).audible('bas')).toBe(true);
    expect(sectionStep(thin, 48).audible('bas')).toBe(false);
    expect(sectionStep(thin, 48).audible('melodie')).toBe(true);
    expect(drums(thin, 48)).toEqual([]);
  });
  it('kent stilte en een groeiende roffel', () => {
    const silent = { ...s, ending: 'stilte' as const };
    expect(sectionStep(silent, 55).audible('melodie')).toBe(true);
    expect(sectionStep(silent, 56).audible('melodie')).toBe(false);
    const roll = { ...s, ending: 'roffel' as const };
    const loudness = (step: number) =>
      sectionStep(roll, step).drums.find(([d]) => d === 'clap')?.[1];
    expect(loudness(63)!).toBeGreaterThan(loudness(48)!);
    expect(loudness(49)).toBeUndefined();
  });
});

describe('advies', () => {
  const at = (sections: Section[], kind: string) => sections.findIndex((s) => s.kind === kind);

  it('blijft binnen de schaal en maakt refreinen het grootst', () => {
    for (const { make } of FORMS) {
      const all = make();
      const top = Math.max(...all.map(energy));
      expect(top).toBeLessThanOrEqual(10);
      for (const s of all) if (s.kind === 'refrein') expect(energy(s)).toBe(top);
    }
  });
  it('heeft niets te verbeteren aan het standaardnummer', () => {
    const song = FORMS[0].make();
    song.forEach((_, i) => expect(advise(song, i, 2).fix).toBeUndefined());
  });
  it('maakt een te klein refrein groter', () => {
    let song = FORMS[0].make();
    const i = at(song, 'refrein');
    song = update(song, song[i].id, {
      layers: { bas: false, akkoorden: true, melodie: false },
      rhythm: 'uit',
    });
    expect(advise(song, i, 2).text).toContain('niet groter dan vers 1');
    for (let n = 0; n < 5 && advise(song, i, 2).fix; n++)
      song = advise(song, i, 2).fix!.apply(song);
    expect(advise(song, i, 2).fix).toBeUndefined();
    expect(energy(song[i])).toBeGreaterThan(energy(song[i - 1]));
  });
  it('komt na elke oplossing verder, in elke combinatie van twee delen', () => {
    for (const first of KINDS)
      for (const second of KINDS)
        for (const bright of ['donker', 'normaal', 'helder', 'oplopend'] as const)
          for (const rhythm of ['uit', 'licht', 'vol'] as const)
            for (const mask of [0, 1, 2, 3, 4, 5, 6, 7]) {
              const layers = { bas: !!(mask & 1), akkoorden: !!(mask & 2), melodie: !!(mask & 4) };
              const look = { layers, rhythm, brightness: bright };
              let song = [makeSection(first, look), makeSection(second, look)];
              for (const i of [0, 1]) {
                let turns = 0;
                for (let a = advise(song, i, 2); a.fix; a = advise(song, i, 2)) {
                  song = a.fix.apply(song);
                  expect(++turns).toBeLessThan(8);
                }
              }
            }
  });
});
