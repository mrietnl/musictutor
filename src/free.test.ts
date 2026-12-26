import { describe as group, expect, it } from 'vitest';
import {
  BLOCK,
  COLUMNS,
  HANDS,
  type Free,
  PATTERNS,
  PIANO,
  ROWS,
  START_FREE,
  VOICINGS,
  describe,
  grid,
  nameNotes,
  layHand,
  nextBar,
  notesAt,
  ringingAt,
  sameHand,
  pitchOf,
  roll,
  sanitizeFree,
  setCell,
  setRandom,
  together,
  wanderFrom,
} from './free';
import { type Mode, chordTones, palette, plain, scaleOf } from './harmony';
import { sanitizePatch } from './patch';

const every: Free[] = (['major', 'minor'] as Mode[]).flatMap((mode) =>
  Array.from({ length: 12 }, (_, tonic) => tonic).flatMap((tonic) =>
    palette(mode).flatMap((chord) =>
      VOICINGS.map((voicing) => ({ ...START_FREE, key: { tonic, mode }, chord, voicing })),
    ),
  ),
);
const row = (id: string) => ROWS.find((r) => r.id === id)!;

group('speelveld', () => {
  it('blijft in elke toonsoort op de piano, met de bas onder het akkoord', () => {
    for (const free of every) {
      const at = (id: string) => pitchOf(free, row(id));
      for (const r of ROWS) {
        expect(pitchOf(free, r)).toBeGreaterThanOrEqual(24);
        expect(pitchOf(free, r)).toBeLessThanOrEqual(84);
      }
      expect(Math.max(at('a1'), at('a3'), at('a5'))).toBeLessThan(at('m1') + 5);
      expect(at('b5')).toBeLessThan(Math.min(at('a1'), at('a3'), at('a5')));
      const tones = chordTones(free.key, free.chord);
      expect(['a1', 'a3', 'a5'].map((id) => at(id) % 12)).toEqual(tones);
      if (!free.chord.raised)
        for (const r of ROWS) expect(scaleOf(free.key)).toContain(pitchOf(free, r) % 12);
    }
  });
  it('laat tonen doorklinken tot ze opnieuw klinken of de maat om is', () => {
    const free = { ...START_FREE, grid: grid({ a1: 'x..x....' }) };
    expect(notesAt(free, 0)[0].note.length).toBe(6);
    expect(notesAt(free, 3)[0].note.length).toBe(10);
    expect(notesAt({ ...free, pedal: false }, 0)[0].note.length).toBe(2);
    expect(notesAt(free, 1)).toEqual([]);
  });
  it('weet welke tonen nog klinken als het akkoord halverwege wisselt', () => {
    const free = { ...START_FREE, grid: grid({ a1: 'x.......', a3: '..x..x..' }) };
    expect(ringingAt(free, 0)).toEqual([]);
    expect(ringingAt(free, 5).map((r) => r.note.length)).toEqual([5, 11]);
    // What starts at this very moment is not ringing yet.
    expect(ringingAt(free, 4).map((r) => r.note.length)).toEqual([12]);
    expect(ringingAt({ ...free, pedal: false }, 5)).toEqual([]);
  });
  it('dobbelt altijd iets met alle drie de handen', () => {
    for (let i = 0; i < 300; i++) {
      const free = roll(roll(START_FREE, 'links'), 'rechts');
      expect(sanitizeFree(JSON.parse(JSON.stringify(free)))).toEqual(free);
      expect(free.grid.b1[0]).toBe('x');
      for (const part of ['akkoorden', 'melodie'] as const)
        expect(Math.max(...together(free, part))).toBeGreaterThan(0);
      expect(Math.max(...together(free, 'melodie'))).toBe(1);
    }
  });
  it('verandert steeds maar één hand', () => {
    for (const hand of HANDS) {
      const other = hand === 'links' ? 'rechts' : 'links';
      const { grid: before } = START_FREE;
      expect(sameHand(roll(START_FREE, hand).grid, before, other)).toBe(true);
      expect(PATTERNS[hand]).toHaveLength(6);
      for (const p of PATTERNS[hand]) {
        expect(sameHand(p.grid, grid(), other), p.name).toBe(true);
        const next = layHand(before, hand, p.grid);
        expect(sameHand(next, p.grid, hand)).toBe(true);
        expect(sameHand(next, before, other)).toBe(true);
        expect(sanitizeFree({ ...START_FREE, grid: next }).grid).toEqual(next);
      }
    }
    // One finger at a time in the right hand.
    for (const p of PATTERNS.rechts)
      expect(Math.max(...together({ ...START_FREE, grid: p.grid }))).toBe(1);
  });
  it('geeft met random elke maat een nieuw patroon, alleen aan die hand', () => {
    const seen = new Set<string>();
    let current = setRandom(START_FREE, 'rechts', true);
    for (let i = 0; i < 40; i++) {
      current = nextBar(current);
      expect(sameHand(current.grid, START_FREE.grid, 'links')).toBe(true);
      expect(sanitizeFree(JSON.parse(JSON.stringify(current)))).toEqual(current);
      seen.add(JSON.stringify(current.grid));
    }
    expect(seen.size).toBeGreaterThan(20);
    expect(nextBar(START_FREE)).toBe(START_FREE);
    expect(nextBar(setRandom(current, 'rechts', false)).grid).toEqual(current.grid);
  });
  it('dwaalt vanaf elk akkoord verder', () => {
    for (const free of every) {
      const next = wanderFrom(free, () => 0.99);
      expect(next).toBeDefined();
      expect(next).not.toEqual(free.chord);
    }
  });
  it('zet en wist een toon', () => {
    const on = setCell(START_FREE, 'm4', COLUMNS - 1, true);
    expect(on.grid.m4).toBe('.......x');
    expect(setCell(on, 'm4', COLUMNS - 1, true)).toBe(on);
    expect(setCell(on, 'm4', COLUMNS - 1, false).grid).toEqual(START_FREE.grid);
  });
  it('vertelt wat je hoort', () => {
    const say = (g: Free['grid'], chord = plain(0)) => describe({ ...START_FREE, grid: g, chord });
    expect(say(BLOCK).title).toBe('C');
    expect(say(BLOCK).lines[0]).toContain('tegelijk');
    expect(say(grid({ a1: 'x...', a3: 'x' }), plain(4)).title).toBe('G');
    expect(say(grid({ b3: 'x.......', a3: 'x.......', a7: 'x.......' }), plain(4)).title).toBe(
      'G7 met B onderin',
    );
    expect(say(grid({ a1: 'x.......', a5: 'x.......' })).title).toBe('C zonder terts');
    expect(say(grid()).title).toBe('Stilte');
  });
  it('geeft zelf gespeelde tonen een naam', () => {
    const name = (...notes: number[]) => nameNotes(START_FREE.key, notes)?.name;
    expect(name(60)).toBeUndefined();
    expect(name(60, 64, 67)).toBe('C');
    expect(name(64, 67, 72)).toBe('C met E onderin');
    expect(name(69, 60 + 12, 76)).toBe('Am');
    expect(name(55, 59, 62, 65)).toBe('G7');
    expect(name(60, 67)).toBe('C en G: kwint');
    expect(name(60, 72)).toBe('C en C: octaaf');
    expect(name(60, 61, 62)).toContain(' ');
  });
  it('herstelt kapotte gegevens', () => {
    expect(sanitizeFree(null)).toEqual(START_FREE);
    expect(sanitizeFree({ key: 3, chord: 'x', grid: { a1: 'zz' }, bpm: 'snel' }).bpm).toBe(90);
    expect(sanitizePatch(PIANO, PIANO)).toEqual(PIANO);
  });
});
