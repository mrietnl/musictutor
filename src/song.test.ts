import { describe, expect, it } from 'vitest';
import { makeSection } from './arrange';
import {
  type Key,
  PROGRESSIONS,
  canSuspend,
  chordName,
  chordTones,
  noteNameIn,
  numeral,
  oftenFollows,
  palette,
  plain,
  scaleOf,
  voiceChords,
} from './harmony';
import {
  ROLL_RANGE,
  START_SONG,
  type Song,
  changeChord,
  changeChords,
  changeKey,
  contrast,
  loopInUse,
  notesOf,
  removeLoop,
  sanitizeSong,
} from './song';
import { suggestBass, suggestMelody } from './phrases';

const Am: Key = { tonic: 9, mode: 'minor' };
const C: Key = { tonic: 0, mode: 'major' };
const names = (key: Key) =>
  palette(key.mode)
    .map((c) => chordName(key, c))
    .join(' ');
const allKeys = (['major', 'minor'] as const).flatMap((mode) =>
  Array.from({ length: 12 }, (_, tonic) => ({ tonic, mode })),
);

describe('akkoorden', () => {
  it('kent de akkoorden van een toonsoort', () => {
    expect(names(C)).toBe('C Dm Em F G Am B°');
    expect(names(Am)).toBe('Am B° C Dm Em F G E');
    expect(names({ tonic: 5, mode: 'major' })).toBe('F Gm Am B♭ C Dm E°');
    expect(names({ tonic: 6, mode: 'major' })).toBe('F♯ G♯m A♯m B C♯ D♯m E♯°');
    expect(names({ tonic: 3, mode: 'minor' })).toBe('E♭m F° G♭ A♭m B♭m C♭ D♭ B♭');
  });
  it('schrijft elke toonladder met zeven verschillende letters', () => {
    for (const key of allKeys)
      expect(new Set(scaleOf(key).map((n) => noteNameIn(key, n)[0])).size).toBe(7);
  });
  it('kent trappen en varianten', () => {
    expect(
      palette('minor')
        .map((c) => numeral(Am, c))
        .join(' '),
    ).toBe('i ii° III iv v VI VII V');
    expect(chordName(C, { ...plain(4), kind: 'seventh' })).toBe('G7');
    expect(chordName(C, { ...plain(0), kind: 'seventh' })).toBe('Cmaj7');
    expect(chordName(C, { ...plain(6), kind: 'seventh' })).toBe('Bm7♭5');
    expect(chordName(Am, { ...plain(4, true), kind: 'seventh' })).toBe('E7');
    expect(chordName(C, { ...plain(4), kind: 'sus4' })).toBe('Gsus4');
    expect(noteNameIn(Am, 68)).toBe('G♯');
  });
  it('biedt sus4 alleen aan waar die rein klinkt', () => {
    expect(canSuspend(C, plain(3))).toBe(false);
    expect(canSuspend(C, plain(4))).toBe(true);
  });
  it('kiest liggingen die weinig bewegen', () => {
    for (const key of allKeys)
      for (const { chords } of PROGRESSIONS[key.mode]) {
        const voiced = voiceChords(key, chords);
        voiced.forEach((notes, i) => {
          expect(new Set(notes.map((n) => n % 12))).toEqual(new Set(chordTones(key, chords[i])));
          expect(Math.min(...notes)).toBeGreaterThanOrEqual(ROLL_RANGE.akkoorden[0]);
          expect(Math.max(...notes)).toBeLessThanOrEqual(ROLL_RANGE.akkoorden[1]);
          if (i) {
            const steps = notes.map((n, v) => Math.abs(n - voiced[i - 1][v]));
            expect(Math.max(...steps)).toBeLessThanOrEqual(6);
          }
        });
      }
  });
  it('houdt elke ligging binnen de pianorol', () => {
    for (const key of allKeys)
      for (const chord of palette(key.mode))
        for (const kind of ['triad', 'seventh', 'sus4'] as const)
          for (const inversion of [0, 1, 2] as const)
            for (const n of voiceChords(key, [{ ...chord, kind, inversion }])[0]) {
              expect(n).toBeGreaterThanOrEqual(ROLL_RANGE.akkoorden[0]);
              expect(n).toBeLessThanOrEqual(ROLL_RANGE.akkoorden[1]);
            }
  });
  it('kent gebruikelijke vervolgen', () => {
    expect(oftenFollows('major', plain(4), plain(0))).toBe(true);
    expect(oftenFollows('minor', plain(4, true), plain(0))).toBe(true);
    expect(oftenFollows('major', plain(4), plain(1))).toBe(false);
  });
});

describe('nummer', () => {
  const loop = START_SONG.loops[0];
  const pcs = (bar: number, l = loop) =>
    l.bas.filter((n) => Math.floor(n.start / 16) === bar).map((n) => n.note % 12);

  it('laat de bas het akkoord volgen en de melodie staan', () => {
    const next = changeChord(Am, loop, 1, plain(3));
    expect(new Set(pcs(1, next))).toEqual(new Set([2]));
    expect(pcs(0, next)).toEqual(pcs(0));
    expect(next.melodie).toEqual(loop.melodie);
  });
  it('transponeert alle loops heen en terug', () => {
    const up = changeKey(START_SONG, { tonic: 11, mode: 'minor' });
    expect(up.loops[0].melodie[0].note).toBe(loop.melodie[0].note + 2);
    expect(up.loops[1].bas[0].note % 12).toBe((START_SONG.loops[1].bas[0].note + 2) % 12);
    expect(changeKey(up, Am).loops[0].melodie).toEqual(loop.melodie);
  });
  it('blijft binnen de toonsoort in alle toonsoorten', () => {
    for (const key of allKeys)
      for (const l of changeKey(START_SONG, key).loops)
        for (const part of ['bas', 'melodie'] as const)
          for (const n of l[part]) {
            expect(scaleOf(key)).toContain(n.note % 12);
            expect(n.note).toBeGreaterThanOrEqual(ROLL_RANGE[part][0]);
            expect(n.note).toBeLessThanOrEqual(ROLL_RANGE[part][1]);
          }
  });
  it('laat de verhoogde V vallen in majeur', () => {
    const minor = changeChords(Am, loop, PROGRESSIONS.minor[2].chords);
    expect(chordName(Am, minor.chords[3])).toBe('E');
    const major = changeKey({ ...START_SONG, loops: [minor] }, C);
    expect(major.loops[0].chords[3].raised).toBe(false);
  });
  it('stelt bas en melodie voor die bij de akkoorden passen', () => {
    let seed = 1;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const key of allKeys) {
      const { chords } = changeKey(START_SONG, key).loops[0];
      for (const pattern of ['lang', 'puls', 'sprong'] as const)
        for (const n of suggestBass(key, chords, pattern)) {
          expect(n.note % 12).toBe(chordTones(key, chords[Math.floor(n.start / 16)])[0]);
          expect(n.note).toBeGreaterThanOrEqual(ROLL_RANGE.bas[0]);
        }
      for (let i = 0; i < 60; i++)
        for (const n of suggestMelody(key, chords, random, i % 2 ? 72 : 76)) {
          expect(scaleOf(key)).toContain(n.note % 12);
          expect(n.note).toBeGreaterThanOrEqual(ROLL_RANGE.melodie[0]);
          expect(n.note).toBeLessThanOrEqual(ROLL_RANGE.melodie[1]);
          if (n.start % 8 === 0)
            expect(chordTones(key, chords[Math.floor(n.start / 16)])).toContain(n.note % 12);
        }
    }
  });
  it('maakt een tweede loop die ergens anders begint', () => {
    for (const mode of ['major', 'minor'] as const)
      for (const { chords } of PROGRESSIONS[mode])
        expect(contrast({ tonic: 0, mode }, { ...loop, chords }).chords[0]).not.toEqual(chords[0]);
  });
  const withoutIds = (song: Song) => ({
    ...song,
    sections: song.sections.map((s) => ({ ...s, id: '' })),
  });
  it('bewaart en herstelt', () => {
    const copy = sanitizeSong(JSON.parse(JSON.stringify(START_SONG)));
    expect(withoutIds(copy)).toEqual(withoutIds(START_SONG));
    expect(sanitizeSong('kapot')).toEqual(START_SONG);
    const broken = sanitizeSong({
      ...START_SONG,
      bpm: 9000,
      loops: [{ ...loop, melodie: [{ start: 60, length: 20, note: 70 }, null] }],
      sections: [{ kind: 'vers', loop: 3, bars: 7 }, { kind: 'raar' }, null],
    });
    expect(broken.bpm).toBe(110);
    expect(broken.loops).toEqual([{ ...loop, melodie: [] }]);
    expect(broken.sections).toMatchObject([{ kind: 'vers', loop: 0, bars: 16 }]);
  });
  it('neemt een nummer uit de vorige versie over', () => {
    const old = { key: Am, bpm: 95, ...loop };
    const song = sanitizeSong(old);
    expect(song.bpm).toBe(95);
    expect(song.loops).toHaveLength(2);
    expect(song.loops[0]).toEqual(loop);
  });
  it('schuift de delen mee als een loop verdwijnt', () => {
    const song = {
      ...START_SONG,
      loops: [loop, loop, loop],
      sections: [makeSection('vers', { loop: 2 })],
    };
    expect(loopInUse(song, 1)).toBe(false);
    expect(removeLoop(song, 1).sections[0].loop).toBe(1);
  });
  it('geeft de akkoordpartij noten voor elke maat', () => {
    expect(notesOf(Am, loop, 'akkoorden')).toHaveLength(12);
  });
});
