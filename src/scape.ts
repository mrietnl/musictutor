import { toPosition, toValue } from './patch';
import { isSound, knobsOf, soundOf } from './scape-catalog';
import { EFFECTS, EFFECT_IDS, type EffectId, ROOM, isEffect, settingsOf } from './scape-effects';
import { readValues, record, startOf } from './scape-knobs';
import { type Flow, LANDSCAPES, type Landscape, RETIRED } from './scape-landscapes';
import { type SceneId, isScene } from './scape-scenes';
import type { Values } from './scape-sounds';
import { tr } from './i18n';

/** How much longer or shorter all waiting times get. */
export const BUSY = { rustig: 2.5, normaal: 1, druk: 0.4 };
export type Busy = keyof typeof BUSY;

export const FLOWS: Record<Flow, string> = {
  gelijk: tr('Gelijkmatig'),
  golven: tr('In golven'),
  salvo: tr('Salvo en stilte'),
};
/** Beats per minute to choose from; 0 is without a beat. */
export const BEATS = [0, 60, 72, 84, 96, 104, 116, 120, 132, 144, 150];

/** One sound in a landscape. A landscape holds each sound at most once. */
export interface Layer {
  sound: string;
  on: boolean;
  values: Values;
  effect: EffectId | null;
  /** The knobs of that effect; how much of it you hear is in `values`. */
  settings: Values;
}

/** Everything you hear in one landscape. */
export interface Scape {
  busy: Busy;
  flow: Flow;
  beat: number;
  /** The picture that goes with it. */
  scene: SceneId;
  layers: Layer[];
  effects: Record<EffectId, { on: boolean; values: Values }>;
  room: Values;
}

export interface OwnLandscape {
  id: string;
  name: string;
  scape: Scape;
}

/** All landscapes, with what you changed. */
export interface Library {
  current: string;
  /** Ready-made landscapes that you changed. */
  edited: Record<string, Scape>;
  own: OwnLandscape[];
}

/** More would be mud, and too much work for a slow computer. */
export const MOST_LAYERS = 24;
export const MOST_OWN = 60;
const NAME_LENGTH = 40;
/** Room to read back more, for landscapes that turned into your own. */
const READ_OWN = 200;
const FIRST = 'bosochtend';
const OWN_SCENE: SceneId = 'bergen';

/* Building */

export const makeLayer = (sound: string, values: Values = {}, effect?: EffectId): Layer => ({
  sound,
  on: true,
  values: { ...startOf(knobsOf(sound)), ...values },
  effect: effect ?? null,
  settings: startOf(settingsOf(effect ?? null)),
});

const makeEffects = (on: Partial<Record<EffectId, Values>> = {}) =>
  Object.fromEntries(
    EFFECT_IDS.map((id) => [
      id,
      { on: id in on, values: { ...startOf(EFFECTS[id].knobs), ...on[id] } },
    ]),
  ) as Scape['effects'];

export const emptyScape = (): Scape => ({
  busy: 'normaal',
  flow: 'gelijk',
  beat: 0,
  scene: OWN_SCENE,
  layers: [],
  effects: makeEffects(),
  room: startOf(ROOM.knobs),
});

function build({ sounds, room, effects, flow, beat, scene }: Landscape): Scape {
  return {
    busy: 'normaal',
    flow: flow ?? 'gelijk',
    beat: beat ?? 0,
    scene,
    layers: sounds.map((s) => (typeof s === 'string' ? makeLayer(s) : makeLayer(...s))),
    effects: makeEffects(effects),
    room: { ...startOf(ROOM.knobs), ...room },
  };
}

const READY = new Map(LANDSCAPES.map((l) => [l.id, build(l)]));
export const START_LIBRARY: Library = { current: FIRST, edited: {}, own: [] };

/* The library */

const ownOf = (library: Library) => library.own.find((o) => o.id === library.current);

export const scapeOf = (library: Library): Scape =>
  ownOf(library)?.scape ?? library.edited[library.current] ?? READY.get(library.current)!;

/** What the page shows about the landscape you are in. */
export function about(library: Library) {
  const own = ownOf(library);
  if (own) return { name: own.name, text: tr('Je eigen landschap.'), own: true, edited: false };
  const { id, name, text } = LANDSCAPES.find((l) => l.id === library.current)!;
  return { name, text, own: false, edited: id in library.edited };
}

/** Puts a changed version of the current landscape in place. */
export function withScape(library: Library, scape: Scape): Library {
  if (ownOf(library))
    return {
      ...library,
      own: library.own.map((o) => (o.id === library.current ? { ...o, scape } : o)),
    };
  return { ...library, edited: { ...library.edited, [library.current]: scape } };
}

export const openLandscape = (library: Library, id: string): Library => ({
  ...library,
  current: id,
});

/** A ready-made landscape as it was. */
export function resetLandscape(library: Library): Library {
  const { [library.current]: _, ...edited } = library.edited;
  return { ...library, edited };
}

const cleanName = (name: string) => name.trim().slice(0, NAME_LENGTH).trim() || tr('Mijn landschap');

function freeId(own: OwnLandscape[]) {
  let number = 1;
  while (own.some((o) => o.id === `eigen-${number}`)) number++;
  return `eigen-${number}`;
}

/** Adds a landscape of your own and opens it. */
export function addLandscape(library: Library, name: string, scape = emptyScape()): Library {
  if (library.own.length >= MOST_OWN) return library;
  const id = freeId(library.own);
  return { ...library, current: id, own: [...library.own, { id, name: cleanName(name), scape }] };
}

export const renameLandscape = (library: Library, name: string): Library => ({
  ...library,
  own: library.own.map((o) => (o.id === library.current ? { ...o, name: cleanName(name) } : o)),
});

export const removeLandscape = (library: Library): Library => ({
  ...library,
  current: FIRST,
  own: library.own.filter((o) => o.id !== library.current),
});

/** A name that is not taken yet: "Nieuw landschap", "Nieuw landschap 2" and so on. */
export function freeName(library: Library, name: string) {
  const taken = new Set(library.own.map((o) => o.name));
  let result = cleanName(name);
  for (let i = 2; taken.has(result); i++) result = `${name.slice(0, NAME_LENGTH - 4)} ${i}`;
  return result;
}

/* Changing a landscape */

export const layerOf = (scape: Scape, sound: string) =>
  scape.layers.find((l) => l.sound === sound);

export function addSound(scape: Scape, sound: string): Scape {
  if (layerOf(scape, sound) || scape.layers.length >= MOST_LAYERS) return scape;
  return { ...scape, layers: [...scape.layers, makeLayer(sound)] };
}

export const removeSound = (scape: Scape, sound: string): Scape => ({
  ...scape,
  layers: scape.layers.filter((l) => l.sound !== sound),
});

export const changeLayer = (scape: Scape, sound: string, change: Partial<Layer>): Scape => ({
  ...scape,
  layers: scape.layers.map((l) => (l.sound === sound ? { ...l, ...change } : l)),
});

export function setValue(scape: Scape, sound: string, key: string, value: number): Scape {
  const layer = layerOf(scape, sound);
  if (!layer) return scape;
  return changeLayer(scape, sound, { values: { ...layer.values, [key]: value } });
}

/** Puts an effect on one sound, with its knobs at their start. */
export const chooseEffect = (scape: Scape, sound: string, effect: EffectId | null) =>
  changeLayer(scape, sound, { effect, settings: startOf(settingsOf(effect)) });

export function setSetting(scape: Scape, sound: string, key: string, value: number): Scape {
  const layer = layerOf(scape, sound);
  if (!layer) return scape;
  return changeLayer(scape, sound, { settings: { ...layer.settings, [key]: value } });
}

export function setEffect(scape: Scape, id: EffectId, change: { on?: boolean; values?: Values }) {
  const { on, values } = scape.effects[id];
  const next = { on: change.on ?? on, values: { ...values, ...change.values } };
  return { ...scape, effects: { ...scape.effects, [id]: next } };
}

/** Throws new values for the character of these sounds. How often and how loud stay yours. */
export function rollScape(scape: Scape, sounds: string[], random = Math.random): Scape {
  let next = scape;
  for (const sound of sounds) {
    const { own, special } = soundOf(sound);
    for (const { key, range } of own)
      next = setValue(next, sound, key, toValue(range, random()));
    // All of these at once would drown the sound, so about half of them join in.
    for (const { key, range, start } of special)
      next = setValue(next, sound, key, random() < 0.5 ? start : toValue(range, random()));
  }
  return next;
}

/* Chance */

/** How far chance can move a knob, as a part of its whole range. */
const REACH = 0.4;

/** The values of one hit: near your knobs, and further away with more chance. */
export function varied(sound: string, values: Values, random = Math.random): Values {
  const result = { ...values };
  const { own, special } = soundOf(sound);
  // Chance leaves alone what you never touched.
  const moved = special.filter(({ key, start }) => values[key] !== start);
  for (const { key, range } of [...own, ...moved]) {
    const shift = (random() * 2 - 1) * values.toeval * REACH;
    result[key] = toValue(range, toPosition(range, values[key]) + shift);
  }
  return result;
}

/**
 * Seconds until the next hit. Short waits are common and long ones rare, as with
 * raindrops, so no beat appears. The limits keep hits from falling together and
 * silences from lasting forever; the average stays close to `mean`.
 */
export function waitTime(mean: number, random = Math.random): number {
  return mean * Math.min(3.5, Math.max(0.1, -Math.log(1 - random())));
}

/** Sounds that come more often than this form the ground, and never fall silent. */
const GROUND = 6;
/** In waves, chance is at its busiest once in this many seconds. */
const WAVE = 45;
/** Bursts start this many seconds apart, and last this long. */
const BURST = { every: 24, lasts: 7 };

/** Seconds until the next hit, `now` seconds into the landscape. */
export function nextWait(
  mean: number,
  { flow, busy }: Pick<Scape, 'flow' | 'busy'>,
  now: number,
  random = Math.random,
): number {
  const wait = waitTime(mean * BUSY[busy], random);
  if (flow === 'golven') return wait * 2.6 ** -Math.sin((2 * Math.PI * now) / WAVE);
  if (flow === 'gelijk' || mean < GROUND) return wait;
  // Only time inside bursts counts, so all events gather there.
  const { every, lasts } = BURST;
  const open = Math.floor(now / every) * lasts + Math.min(now % every, lasts);
  const goal = open + (wait * lasts) / every;
  return Math.floor(goal / lasts) * every + (goal % lasts) - now;
}

/** The first moment on the beat from `time` on, in steps of half a beat. */
export function onBeat(time: number, beat: number) {
  if (!beat) return time;
  const step = 30 / beat;
  return Math.ceil(time / step - 1e-6) * step;
}

/* Reading what was stored */

const isBusy = (data: unknown): data is Busy => Object.keys(BUSY).some((b) => b === data);

export const isFlow = (data: unknown): data is Flow => Object.keys(FLOWS).some((f) => f === data);

/** Turns stored data into a valid landscape; anything missing or wrong falls back. */
export function sanitizeScape(data: unknown, scene = OWN_SCENE): Scape {
  const source = record(data);
  const effects = record(source.effects);
  const layers = new Map<string, Layer>();
  for (const item of Array.isArray(source.layers) ? source.layers : []) {
    const { sound, on, values, effect: stored, settings } = record(item);
    if (!isSound(sound) || layers.has(sound) || layers.size >= MOST_LAYERS) continue;
    const effect = isEffect(stored) ? stored : null;
    layers.set(sound, {
      sound,
      on: typeof on === 'boolean' ? on : true,
      values: readValues(values, knobsOf(sound)),
      effect,
      settings: readValues(settings, settingsOf(effect)),
    });
  }
  return {
    busy: isBusy(source.busy) ? source.busy : 'normaal',
    flow: isFlow(source.flow) ? source.flow : 'gelijk',
    beat: BEATS.find((b) => b === source.beat) ?? 0,
    scene: isScene(source.scene) ? source.scene : scene,
    layers: [...layers.values()],
    effects: Object.fromEntries(
      EFFECT_IDS.map((id) => {
        const { on, values } = record(effects[id]);
        return [id, { on: on === true, values: readValues(values, EFFECTS[id].knobs) }];
      }),
    ) as Scape['effects'],
    room: readValues(source.room, ROOM.knobs),
  };
}

/** The first version had eight fixed sounds. They live on in "Van laag naar hoog". */
function fromFirstVersion(sounds: unknown, busy: unknown): Library {
  const stored = record(sounds);
  const layers = READY.get('spectrum')!.layers.map(({ sound }) => {
    const old = record(stored[sound]);
    const values = record(old.values);
    // What is now "toon" was called "kleur" for some of them.
    return { sound, on: old.on, values: { ...values, toon: values.toon ?? values.kleur } };
  });
  const scape = sanitizeScape({ busy, layers }, 'spectrum');
  return { current: 'spectrum', edited: { spectrum: scape }, own: [] };
}

export function sanitizeLibrary(data: unknown): Library {
  const source = record(data);
  if (source.sounds) return fromFirstVersion(source.sounds, source.busy);
  const stored = record(source.edited);
  const own: OwnLandscape[] = [];
  for (const item of Array.isArray(source.own) ? source.own.slice(0, READ_OWN) : []) {
    const { id, name, scape } = record(item);
    if (typeof id !== 'string' || !/^eigen-\d{1,6}$/.test(id) || own.some((o) => o.id === id))
      continue;
    own.push({
      id,
      name: cleanName(typeof name === 'string' ? name : ''),
      scape: sanitizeScape(scape),
    });
  }
  let { current } = source;
  // What you made of a landscape that is gone stays, as a landscape of your own.
  for (const [old, name] of Object.entries(RETIRED)) {
    if (!Object.hasOwn(stored, old)) continue;
    const id = freeId(own);
    own.push({ id, name, scape: sanitizeScape(stored[old]) });
    if (current === old) current = id;
  }
  const known = (id: unknown): id is string =>
    typeof id === 'string' && (READY.has(id) || own.some((o) => o.id === id));
  return {
    current: known(current) ? current : FIRST,
    edited: Object.fromEntries(
      [...READY.keys()]
        .filter((id) => Object.hasOwn(stored, id))
        .map((id) => [id, sanitizeScape(stored[id], READY.get(id)!.scene)]),
    ),
    own,
  };
}
