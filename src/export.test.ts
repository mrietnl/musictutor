import { describe, expect, it } from 'vitest';
import { FORMS, makeSection } from './arrange';
import { midiFile } from './midi-file';
import { scoreOf } from './score';
import { START_SONG } from './song';
import { wavFile } from './wav';

const all = { bas: true, akkoorden: true, melodie: true };

describe('uitgeschreven nummer', () => {
  it('heeft de lengte en delen van de opbouw', () => {
    const score = scoreOf(START_SONG);
    expect(score.length).toBe(80 * 16);
    expect(score.sections.map((s) => [s.name, s.start / 16]).slice(0, 3)).toEqual([
      ['Intro', 0],
      ['Vers 1', 8],
      ['Refrein 1', 24],
    ]);
    // The intro only has chords.
    expect(score.parts.bas[0].start).toBe(8 * 16);
  });
  it('kapt noten af waar een laag stopt', () => {
    const loops = [{ ...START_SONG.loops[0], bas: [{ start: 40, length: 24, note: 33 }] }];
    const section = makeSection('vers', { loop: 0, bars: 4, layers: all, ending: 'dun' });
    expect(scoreOf({ ...START_SONG, loops, sections: [section] }).parts.bas).toEqual([
      { start: 40, length: 8, note: 33 },
    ]);
  });
  it('laat geen noot doorlopen of twee keer tegelijk klinken', () => {
    for (const { make } of FORMS) {
      const score = scoreOf({ ...START_SONG, sections: make() });
      for (const notes of Object.values(score.parts)) {
        const until = new Map<number, number>();
        for (const n of notes) {
          expect(n.length).toBeGreaterThan(0);
          expect(n.start + n.length).toBeLessThanOrEqual(score.length);
          expect(n.start).toBeGreaterThanOrEqual(until.get(n.note) ?? 0);
          until.set(n.note, n.start + n.length);
        }
      }
    }
  });
  it('voegt twee gelijke noten op hetzelfde moment samen', () => {
    const same = { start: 0, length: 4, note: 72 };
    const loops = [{ ...START_SONG.loops[0], melodie: [same, same] }];
    const section = makeSection('vers', { loop: 0, bars: 4, layers: all, ending: 'door' });
    expect(scoreOf({ ...START_SONG, loops, sections: [section] }).parts.melodie).toEqual([same]);
  });
});

describe('bestanden', () => {
  it('schrijft een geldige MIDI-kop', () => {
    const file = midiFile(scoreOf(START_SONG), 110, 'Test');
    expect(String.fromCharCode(...file.slice(0, 4))).toBe('MThd');
    expect([...file.slice(8, 14)]).toEqual([0, 1, 0, 5, 1, 224]);
  });
  it('schrijft WAV op vol niveau', () => {
    const file = wavFile([new Float32Array([0, 0.5, -0.25]), new Float32Array(3)], 44100);
    const view = new DataView(file.buffer);
    expect(file.length).toBe(44 + 12);
    expect(view.getUint32(24, true)).toBe(44100);
    expect(view.getInt16(48, true)).toBe(Math.round(0.89 * 32767));
    expect(view.getInt16(52, true)).toBe(Math.round(-0.445 * 32767));
  });
});
