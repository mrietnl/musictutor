import { describe, expect, it } from 'vitest';
import { makeSection, sectionStep } from './arrange';
import { midiFile } from './midi-file';
import { STYLES, STYLE_IDS, drumsAt, swingAt } from './rhythms';
import { scoreOf } from './score';
import { START_SONG, sanitizeSong } from './song';

describe('ritmes', () => {
  it('hebben per stijl een licht en een vol ritme van precies één maat', () => {
    const seen = new Set<string>();
    for (const id of STYLE_IDS)
      for (const rhythm of ['licht', 'vol'] as const) {
        const beat = STYLES[id][rhythm];
        for (const marks of Object.values(beat)) expect(marks, id).toMatch(/^[1-9X.]{16}$/);
        seen.add(JSON.stringify(beat));
        expect(drumsAt(id, 'uit', 0)).toEqual([]);
      }
    expect(seen.size).toBe(STYLE_IDS.length * 2);
  });
  it('klinken vol sterker dan licht', () => {
    const total = (id: (typeof STYLE_IDS)[number], rhythm: 'licht' | 'vol') =>
      Array.from({ length: 16 }, (_, s) => drumsAt(id, rhythm, s))
        .flat()
        .reduce((sum, [, l]) => sum + l, 0);
    for (const id of STYLE_IDS) expect(total(id, 'vol'), id).toBeGreaterThan(total(id, 'licht'));
  });
  it('swingen zonder dat noten van plaats wisselen', () => {
    expect(swingAt('jazz', 2)).toBeCloseTo(2 / 3);
    expect(swingAt('jazz', 4)).toBe(0);
    expect(swingAt('hiphop', 1)).toBeGreaterThan(0);
    expect(swingAt('hiphop', 2)).toBe(0);
    for (const id of STYLE_IDS)
      for (let s = 0; s < 16; s++)
        expect(s + 1 + swingAt(id, s + 1)).toBeGreaterThan(s + swingAt(id, s));
  });
  it('laten de roffel op de eigen trom van de stijl klinken', () => {
    const roll = makeSection('aanloop', { ending: 'roffel', bars: 4 });
    const last = (style: 'house' | 'rock') => sectionStep(roll, 63, style).drums.at(-1)![0];
    expect(last('house')).toBe('clap');
    expect(last('rock')).toBe('snare');
  });
  it('komen met swing in de export', () => {
    for (const style of STYLE_IDS) {
      const song = { ...START_SONG, style };
      expect(sanitizeSong(JSON.parse(JSON.stringify(song))).style).toBe(style);
      const score = scoreOf(song);
      for (const list of Object.values(score.parts))
        for (const n of list) expect(n.length).toBeGreaterThan(0);
      expect(midiFile(score, 120, 'x').length).toBeGreaterThan(1000);
    }
    const late = scoreOf({ ...START_SONG, style: 'jazz' }).parts.melodie;
    expect(late.some((n) => n.start % 1 > 0.6)).toBe(true);
    expect(sanitizeSong({ ...START_SONG, style: 'polka' }).style).toBe('house');
  });
});
