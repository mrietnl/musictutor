import { describe, expect, it } from 'vitest';
import {
  BEATS,
  type Library,
  MOST_LAYERS,
  START_LIBRARY,
  about,
  addLandscape,
  addSound,
  chooseEffect,
  emptyScape,
  freeName,
  layerOf,
  makeLayer,
  nextWait,
  onBeat,
  openLandscape,
  removeLandscape,
  removeSound,
  renameLandscape,
  resetLandscape,
  rollScape,
  sanitizeLibrary,
  sanitizeScape,
  scapeOf,
  setEffect,
  setSetting,
  setValue,
  varied,
  waitTime,
  withScape,
} from './scape';
import { SOUNDS, groupedKnobs, isSound, knobsOf, soundOf } from './scape-catalog';
import { EFFECTS, type EffectId, ROOM, isEffect } from './scape-effects';
import { type KnobSpec, startOf } from './scape-knobs';
import { type Flow, LANDSCAPES, RETIRED } from './scape-landscapes';
import { isScene } from './scape-scenes';
import { type Values, renderSound } from './scape-sounds';
import { dice } from './scape-testing';

const RATE = 44100;
const start = (id: string) => startOf(knobsOf(id));
const play = (id: string, values: Values = {}, seed = 1) => {
  const sound = soundOf(id);
  return renderSound(sound, { ...sound.base, ...values }, RATE, dice(seed));
};
const unique = (items: string[]) => new Set(items).size === items.length;

/** Middle of the spectrum, from how fast the wave changes compared to its size. */
function brightness(samples: Float32Array) {
  let change = 0;
  let size = 0;
  for (let i = 1; i < samples.length; i++) {
    change += (samples[i] - samples[i - 1]) ** 2;
    size += samples[i] ** 2;
  }
  return (Math.asin(Math.min(1, Math.sqrt(change / size) / 2)) * RATE) / Math.PI;
}

describe('de geluiden', () => {
  it('hebben elk een eigen naam, zes eigen knoppen en overal uitleg bij', () => {
    expect(SOUNDS.length).toBeGreaterThan(140);
    expect(unique(SOUNDS.map((s) => s.id))).toBe(true);
    expect(unique(SOUNDS.map((s) => s.name))).toBe(true);
    for (const { id, own, special } of SOUNDS) {
      expect(own, id).toHaveLength(3);
      // One more where the family leaves out the pitch.
      expect(special, id).toHaveLength(own.some(({ key }) => key === 'toon') ? 3 : 4);
      const { common, only } = groupedKnobs(id);
      expect(common.map(({ label }) => label).join(), id).toBe(
        'Toonhoogte,Volume,Ruimte,Om de,Toeval,Breedte',
      );
      // Everything has a place: these two groups, and the amount of effect.
      expect(common.length + only.length + 1, id).toBe(knobsOf(id).length);
      expect(unique(knobsOf(id).map(({ key }) => key)), id).toBe(true);
      expect(unique(knobsOf(id).map(({ label }) => label)), id).toBe(true);
      for (const { key, range, start: v, help } of knobsOf(id)) {
        expect(help, `${id} ${key}`).toMatch(/\.$/);
        expect(v, `${id} ${key}`).toBeGreaterThanOrEqual(range.min);
        expect(v, `${id} ${key}`).toBeLessThanOrEqual(range.max);
      }
    }
  });

  it('lopen van laag naar hoog over het hele spectrum', () => {
    const { sounds } = LANDSCAPES.find((l) => l.id === 'spectrum')!;
    const found = sounds.map((id) => brightness(play(id as string)));
    expect([...found].sort((a, b) => a - b)).toEqual(found);
    expect(found[0]).toBeLessThan(100);
    expect(found.at(-1)).toBeGreaterThan(7000);
  });

  it('stemmen snaren zuiver', () => {
    for (const toon of [110, 220, 440, 700]) {
      const sound = soundOf('harp');
      const one = { ...sound, shape: { scale: [0] } };
      const samples = renderSound(
        one,
        { ...sound.base, toon, aantal: 1, helder: 0.4 },
        RATE,
        dice(),
      );
      // The shift at which the wave looks most like itself is one cycle.
      const from = 8000;
      let best = { shift: 0, match: -Infinity };
      const middle = Math.round(RATE / toon);
      for (let shift = middle - 8; shift <= middle + 8; shift++) {
        let match = 0;
        for (let n = from; n < from + 8000; n++) match += samples[n] * samples[n + shift];
        if (match > best.match) best = { shift, match };
      }
      expect(Math.abs(best.shift - RATE / toon), `${toon}`).toBeLessThan(1);
    }
  });
});

describe('de landschappen', () => {
  it('bestaan uit bekende geluiden met waarden die bij een knop horen', () => {
    expect(LANDSCAPES.length).toBeGreaterThan(25);
    expect(unique(LANDSCAPES.map((l) => l.id))).toBe(true);
    expect(unique(LANDSCAPES.map((l) => l.name))).toBe(true);
    for (const { id, sounds, scene, beat = 0, effects = {}, room = {} } of LANDSCAPES) {
      expect(sounds.length, id).toBeGreaterThanOrEqual(3);
      expect(isScene(scene), id).toBe(true);
      expect(BEATS, id).toContain(beat);
      const names = sounds.map((s) => (typeof s === 'string' ? s : s[0]));
      expect(names.filter((n) => !isSound(n)), id).toEqual([]);
      expect(unique(names), id).toBe(true);
      for (const placed of sounds) {
        if (typeof placed === 'string') continue;
        for (const [key, v] of Object.entries(placed[1])) {
          const knob = knobsOf(placed[0]).find((k) => k.key === key);
          expect(knob, `${id} ${placed[0]} ${key}`).toBeDefined();
          expect(v).toBeGreaterThanOrEqual(knob!.range.min);
          expect(v).toBeLessThanOrEqual(knob!.range.max);
        }
      }
      const check = (knobs: KnobSpec[], values: Values, what: string) => {
        const ranges = new Map(knobs.map(({ key, range }) => [key, range]));
        for (const [name, v] of Object.entries(values)) {
          const range = ranges.get(name);
          expect(range, `${what} ${name}`).toBeDefined();
          expect(v, `${what} ${name}`).toBeGreaterThanOrEqual(range!.min);
          expect(v, `${what} ${name}`).toBeLessThanOrEqual(range!.max);
        }
      };
      check(ROOM.knobs, room, `${id} galm`);
      for (const [effect, values] of Object.entries(effects)) {
        if (!isEffect(effect)) throw new Error(effect);
        check(EFFECTS[effect].knobs, values, `${id} ${effect}`);
      }
    }
  });

  it('delen bijna geen geluiden en hebben elk een eigen beeld', () => {
    const named = LANDSCAPES.filter((l) => l.id !== 'spectrum').map(({ id, sounds }) => ({
      id,
      names: sounds.map((s) => (typeof s === 'string' ? s : s[0])),
    }));
    for (const a of named)
      for (const b of named) {
        const shared = a.names.filter((n) => b.names.includes(n));
        if (a !== b) expect(shared.length, `${a.id} ${b.id}`).toBeLessThan(2);
      }
    const all = named.flatMap((l) => l.names);
    for (const name of all) expect(all.filter((n) => n === name).length, name).toBeLessThan(3);
    expect(unique(LANDSCAPES.map((l) => l.scene))).toBe(true);
  });

  it('bewaren wat je verandert, tot je ze terugzet', () => {
    const first = scapeOf(START_LIBRARY);
    const changed = withScape(START_LIBRARY, setValue(first, 'merel', 'volume', 0.1));
    expect(about(changed).edited).toBe(true);
    const back = openLandscape(openLandscape(changed, 'strand'), START_LIBRARY.current);
    expect(layerOf(scapeOf(back), 'merel')!.values.volume).toBe(0.1);
    expect(scapeOf(resetLandscape(back))).toBe(first);
  });
});

describe('een eigen landschap', () => {
  it('begint leeg en vult zich één voor één', () => {
    const library = addLandscape(START_LIBRARY, 'Mijn plek');
    expect(scapeOf(library).layers).toEqual([]);
    const one = addSound(scapeOf(library), 'uil');
    expect(one.layers).toEqual([makeLayer('uil')]);
    expect(addSound(one, 'uil')).toBe(one);
    const two = addSound(one, 'wolf');
    expect(two.layers.map((l) => l.sound)).toEqual(['uil', 'wolf']);
    expect(removeSound(two, 'uil').layers.map((l) => l.sound)).toEqual(['wolf']);
    expect(scapeOf(withScape(library, two))).toBe(two);
  });

  it('heeft een grens aan het aantal geluiden', () => {
    const full = SOUNDS.reduce((scape, { id }) => addSound(scape, id), emptyScape());
    expect(full.layers).toHaveLength(MOST_LAYERS);
  });

  it('krijgt een naam die je kunt veranderen, en verdwijnt als je het verwijdert', () => {
    const library = addLandscape(START_LIBRARY, 'Nieuw landschap');
    expect(freeName(library, 'Nieuw landschap')).toBe('Nieuw landschap 2');
    expect(about(renameLandscape(library, "O'Brien & Zoë <3")).name).toBe("O'Brien & Zoë <3");
    expect(about(renameLandscape(library, '   ')).name).toBe('Mijn landschap');
    expect(about(renameLandscape(library, 'x'.repeat(500))).name).toHaveLength(40);
    expect(removeLandscape(library)).toEqual(START_LIBRARY);
  });
});

describe('het toeval', () => {
  it('wacht gemiddeld ongeveer zo lang als je instelt, en nooit extreem', () => {
    const random = dice();
    const waits = Array.from({ length: 20000 }, () => waitTime(10, random));
    const mean = waits.reduce((a, b) => a + b, 0) / waits.length;
    expect(mean).toBeGreaterThan(9);
    expect(mean).toBeLessThan(11);
    expect(Math.min(...waits)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...waits)).toBeLessThanOrEqual(35);
  });

  it('verzamelt gebeurtenissen bij Salvo, en laat de ondergrond doorgaan', () => {
    const random = dice();
    const times = (mean: number, flow: Flow) => {
      const result: number[] = [];
      let now = 0;
      while (now < 40000) {
        now += nextWait(mean, { flow, busy: 'normaal' }, now, random);
        result.push(now);
      }
      return result;
    };
    const events = times(12, 'salvo');
    expect(events.every((t) => t % 24 < 7.001)).toBe(true);
    expect(times(3, 'salvo').some((t) => t % 24 > 12)).toBe(true);
    // The knob keeps its meaning: the average stays close to what it says.
    for (const list of [events, times(12, 'gelijk'), times(12, 'golven')]) {
      expect(40000 / list.length).toBeGreaterThan(8);
      expect(40000 / list.length).toBeLessThan(15);
    }
  });

  it('begint op de tel als er een maat is', () => {
    expect(onBeat(1.23, 0)).toBe(1.23);
    expect(onBeat(1.23, 120)).toBeCloseTo(1.25);
    expect(onBeat(1.25, 120)).toBeCloseTo(1.25);
  });

  it('volgt je knoppen precies als Toeval op nul staat, en blijft anders binnen bereik', () => {
    const random = dice();
    for (const { id, own } of SOUNDS) {
      const still = varied(id, { ...start(id), toeval: 0 }, random);
      for (const { key } of own) expect(still[key]).toBeCloseTo(start(id)[key], 6);
      for (let i = 0; i < 20; i++) {
        const hit = varied(id, { ...start(id), toeval: 1 }, random);
        for (const { key, range } of own) {
          expect(hit[key]).toBeGreaterThanOrEqual(range.min);
          expect(hit[key]).toBeLessThanOrEqual(range.max);
        }
      }
    }
  });

  it('laat eigen knoppen met rust zolang jij er niet aan draait', () => {
    const values: Values = { ...start('regen'), toeval: 1 };
    expect(varied('regen', values, dice()).body).toBe(values.body);
    expect(varied('regen', { ...values, body: 0.5 }, dice()).body).not.toBe(0.5);
  });

  it('dobbelt alleen het karakter van de gekozen klank', () => {
    const scape = scapeOf(openLandscape(START_LIBRARY, 'spectrum'));
    const next = rollScape(scape, ['gong'], dice());
    expect(layerOf(next, 'gong')!.values.toon).not.toBe(start('gong').toon);
    expect(layerOf(next, 'gong')!.values.volume).toBe(start('gong').volume);
    expect(layerOf(next, 'wind')).toBe(layerOf(scape, 'wind'));
  });
});

describe('wat bewaard is', () => {
  it('komt terug zoals het was', () => {
    let library = addLandscape(START_LIBRARY, 'Zoë 🌲');
    library = withScape(library, setEffect(addSound(scapeOf(library), 'uil'), 'echo', { on: true }));
    library = openLandscape(library, 'strand');
    library = withScape(library, removeSound(scapeOf(library), 'meeuw'));
    expect(sanitizeLibrary(JSON.parse(JSON.stringify(library)))).toEqual(library);
  });

  it('bewaart de knoppen van het na-effect op een geluid', () => {
    let scape = chooseEffect(addSound(emptyScape(), 'uil'), 'uil', 'echo');
    expect(layerOf(scape, 'uil')!.settings).toEqual({ tijd: 0.42, herhaling: 0.5 });
    scape = setSetting(scape, 'uil', 'tijd', 1);
    expect(sanitizeScape(JSON.parse(JSON.stringify(scape)))).toEqual(scape);
    // Another effect starts fresh, and none has nothing to set.
    const settings = (effect: EffectId | null) =>
      layerOf(chooseEffect(scape, 'uil', effect), 'uil')!.settings;
    expect(settings('lofi')).toEqual({ trappen: 7, toon: 6000 });
    expect(settings(null)).toEqual({});
    // What was stored before these knobs existed, and what is wrong, falls back.
    const read = (stored: unknown) =>
      sanitizeScape({ layers: [{ sound: 'uil', effect: 'echo', settings: stored }] }).layers[0].settings;
    expect(read(undefined)).toEqual({ tijd: 0.42, herhaling: 0.5 });
    expect(read({ tijd: '<b>', herhaling: 9, onbekend: 1 })).toEqual({ tijd: 0.42, herhaling: 0.9 });
  });

  it('neemt de acht klanken van de eerste versie mee', () => {
    const library = sanitizeLibrary({
      busy: 'druk',
      sounds: {
        gong: { on: false, values: { toon: 300, volume: 0.2 } },
        geknisper: { on: true, values: { kleur: 4000 } },
      },
    });
    const scape = scapeOf(library);
    expect(library.current).toBe('spectrum');
    expect(scape.busy).toBe('druk');
    expect(scape.layers).toHaveLength(8);
    expect(layerOf(scape, 'gong')).toEqual({
      ...makeLayer('gong', { toon: 300, volume: 0.2 }),
      on: false,
    });
    expect(layerOf(scape, 'geknisper')!.values.toon).toBe(4000);
  });

  it('houdt je versie van landschappen die er niet meer zijn', () => {
    const scape = addSound(emptyScape(), 'uil');
    const [old, name] = Object.entries(RETIRED)[0];
    const stored = JSON.parse(
      JSON.stringify({
        current: old,
        edited: { [old]: scape, strand: { ...scape, scene: undefined } },
        own: [{ id: 'eigen-1', name: 'Mijn plek', scape }],
      }),
    );
    const library = sanitizeLibrary(stored);
    expect(library.own.map((o) => o.name)).toEqual(['Mijn plek', name]);
    expect(about(library)).toMatchObject({ name, own: true });
    expect(scapeOf(library)).toEqual(scape);
    // A changed landscape from before the pictures gets the picture that belongs to it.
    expect(scapeOf(openLandscape(library, 'strand')).scene).toBe('strand');
    expect(sanitizeLibrary(JSON.parse(JSON.stringify(library)))).toEqual(library);
    // Without changes of your own there is nothing to keep.
    expect(sanitizeLibrary({ current: old })).toEqual(START_LIBRARY);
  });

  it('herstelt alleen wat niet klopt', () => {
    for (const wrong of [null, 'x', 3, [], { edited: null, own: 'nee', current: 7 }])
      expect(sanitizeLibrary(wrong)).toEqual(START_LIBRARY);
    const name = '<img src=x onerror=alert(1)>';
    const mixed: Library = sanitizeLibrary({
      current: 'eigen-1',
      edited: { bestaatniet: {}, constructor: {} },
      own: [
        {
          id: 'eigen-1',
          name,
          scape: {
            busy: name,
            flow: name,
            beat: 1e9,
            scene: 'constructor',
            layers: [
              { sound: 'gong', on: 'ja', values: { toon: 1e9, metaal: 'hoog' }, effect: 'x' },
              { sound: 'gong' },
              { sound: '__proto__' },
              null,
            ],
          },
        },
        { id: 'eigen-1', name: 'dubbel' },
        { id: '"><script>', name: 'fout' },
      ],
    });
    expect(mixed.edited).toEqual({});
    expect(mixed.own.map((o) => o.name)).toEqual([name]);
    const scape = scapeOf(mixed);
    expect(scape).toMatchObject({ busy: 'normaal', flow: 'gelijk', beat: 0, scene: 'bergen' });
    const highest = knobsOf('gong').find((k) => k.label === 'Toonhoogte')!.range.max;
    expect(scape.layers).toEqual([makeLayer('gong', { toon: highest })]);
  });
});
