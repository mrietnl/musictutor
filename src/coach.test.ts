import { describe, expect, it } from 'vitest';
import type { Sound, State } from './app';
import { START_FREE } from './free';
import { FORMS, energy, makeSection, update } from './arrange';
import { type Mode, PROGRESSIONS } from './harmony';
import { LESSONS, type Progress, firstChorus } from './lessons';
import { sanitizePatch } from './patch';
import { PRESETS } from './presets';
import { START_SONG, changeKey, sanitizeSong } from './song';
import { TROUBLES } from './trouble';

const sound = (id: string): Sound => {
  const preset = PRESETS.find((p) => p.id === id)!;
  return { preset, patch: { ...preset.patch } };
};
const start: State = {
  song: START_SONG,
  sounds: { bas: sound('bas'), akkoorden: sound('pad'), melodie: sound('lead') },
  free: START_FREE,
};
const lesson = (id: string) => LESSONS.find((l) => l.id === id)!;
const progress = (now: State, extra: Partial<Progress> = {}): Progress => ({
  now,
  before: start,
  loop: now.song.loops[0],
  part: 'melodie',
  heard: 0,
  held: [],
  heldBefore: [],
  sections: [],
  ...extra,
});

describe('lessen', () => {
  it('zijn er drie per onderdeel en zeven voor vrij spelen, elk met een eigen naam', () => {
    for (const view of ['opbouw', 'harmonie', 'synthesizer'])
      expect(LESSONS.filter((l) => l.view === view)).toHaveLength(3);
    expect(LESSONS.filter((l) => l.view === 'vrij')).toHaveLength(7);
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(16);
  });
  it('herkennen dat je de overgang hebt gehoord', () => {
    const { done } = lesson('sparen').steps[0];
    const [, vers, refrein] = START_SONG.sections;
    const heard = (...sections: Progress['sections']) => done(progress(start, { sections }));
    expect(heard({ id: vers.id, steps: 32 }, { id: refrein.id, steps: 32 })).toBe(true);
    expect(heard({ id: vers.id, steps: 32 }, { id: refrein.id, steps: 5 })).toBe(false);
    expect(heard({ id: refrein.id, steps: 99 })).toBe(false);
  });
  it('herkennen een kleiner vers', () => {
    const { done } = lesson('sparen').steps[1];
    expect(done(progress(start))).toBe(false);
    const sections = update(START_SONG.sections, START_SONG.sections[1].id, { rhythm: 'uit' });
    expect(done(progress({ ...start, song: { ...START_SONG, sections } }))).toBe(true);
  });
  it('vragen om een refrein als dat er niet is', () => {
    const song = { ...START_SONG, sections: [makeSection('vers')] };
    expect(lesson('sparen').missing!(song)).toContain('refrein');
    expect(lesson('sparen').missing!(START_SONG)).toBeNull();
  });
});

describe('vastlopen', () => {
  const songs = (['major', 'minor'] as Mode[]).flatMap((mode) =>
    FORMS.map(({ make }) => ({
      ...changeKey(START_SONG, { tonic: 2, mode }),
      sections: make(),
    })),
  );
  it('biedt vijf vragen met een idee uit elk onderdeel', () => {
    expect(TROUBLES).toHaveLength(5);
    for (const t of TROUBLES)
      expect(t.remedies.map((r) => r.view)).toEqual(['opbouw', 'harmonie', 'synthesizer']);
  });
  it('geeft altijd een geldig nummer, in elke combinatie', () => {
    for (const song of songs)
      for (const t of TROUBLES)
        for (let mask = 1; mask < 8; mask++) {
          const state = t.remedies.reduce<State>(
            (s, r, i) => (mask & (1 << i) ? (r.apply(s) ?? s) : s),
            { ...start, song },
          );
          const strip = (s: typeof song) => ({
            ...s,
            sections: s.sections.map((x) => ({ ...x, id: '' })),
          });
          expect(strip(sanitizeSong(JSON.parse(JSON.stringify(state.song))))).toEqual(
            strip(state.song),
          );
          for (const s of Object.values(state.sounds))
            expect(sanitizePatch(s.patch, s.preset.patch)).toEqual(s.patch);
          expect(state.song.sections.every((s) => energy(s) > 0)).toBe(true);
        }
  });
  it('heeft voor het startnummer bij elke vraag minstens één idee', () => {
    for (const t of TROUBLES)
      expect(
        t.remedies.some((r) => r.apply(start) !== null),
        t.id,
      ).toBe(true);
  });
  it('geeft een refrein met geleende akkoorden een eigen loop', () => {
    const sections = START_SONG.sections.map((s) => ({ ...s, loop: 0 }));
    const song = { ...START_SONG, loops: [START_SONG.loops[0]], sections };
    const next = TROUBLES[0].remedies[1].apply({ ...start, song })!.song;
    expect(next.loops).toHaveLength(2);
    expect(next.loops[0]).toBe(song.loops[0]);
    expect(next.loops[1].chords).toEqual(PROGRESSIONS.minor[1].chords);
    expect(next.sections[firstChorus(next.sections)].loop).toBe(1);
  });
  it('schuift alleen wringende zware noten', () => {
    const loop = {
      ...START_SONG.loops[0],
      melodie: [
        { start: 0, length: 4, note: 74 },
        { start: 4, length: 2, note: 74 },
      ],
    };
    const song = { ...START_SONG, loops: [loop] };
    const next = TROUBLES[3].remedies[1].apply({ ...start, song })!.song;
    expect(next.loops[0].melodie.map((n) => n.note % 12)).toEqual([0, 2]);
  });
});
