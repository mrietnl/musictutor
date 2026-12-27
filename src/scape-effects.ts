import {
  type KnobSpec,
  hertz,
  log,
  milliseconds,
  percent,
  seconds,
  slow,
  spec,
  unit,
} from './scape-knobs';
import { tr } from './i18n';

/** In the order in which the sound passes through them. */
export const EFFECT_IDS = [
  'filter',
  'vervorming',
  'lofi',
  'robot',
  'chorus',
  'phaser',
  'tremolo',
  'echo',
] as const;
export type EffectId = (typeof EFFECT_IDS)[number];

export interface Effect {
  name: string;
  text: string;
  knobs: KnobSpec[];
}

const amount = (start: number) => spec('mix', tr('Hoeveel'), unit, percent, start);

/** The same effects work on one sound and on the whole landscape. */
export const EFFECTS: Record<EffectId, Effect> = {
  filter: {
    name: tr('Filter'),
    text: tr('Haalt lage en hoge tonen weg, zoals een muur of een telefoon.'),
    knobs: [
      spec('onder', tr('Vanaf'), log(20, 3000), hertz, 250),
      spec('boven', tr('Tot'), log(200, 18000), hertz, 2600),
      amount(1),
    ],
  },
  vervorming: {
    name: tr('Vervorming'),
    text: tr('Overstuurt de klank, van warm tot kapot.'),
    knobs: [
      spec('drive', tr('Oversturen'), log(2, 80), (v) => `× ${Math.round(v)}`, 14),
      spec('toon', tr('Helderheid'), log(500, 14000), hertz, 4500),
      amount(0.6),
    ],
  },
  lofi: {
    name: 'Lo-fi',
    text: tr('Grove trapjes in de golf, zoals een oude spelcomputer.'),
    knobs: [
      spec('trappen', tr('Trappen'), log(2, 40), (v) => String(Math.round(v)), 7),
      spec('toon', tr('Helderheid'), log(500, 14000), hertz, 6000),
      amount(0.7),
    ],
  },
  robot: {
    name: 'Robot',
    text: tr('Vermenigvuldigt de klank met een toon. Dat maakt hem metalig en vreemd.'),
    knobs: [
      spec('toon', tr('Toon'), log(8, 2000), hertz, 140),
      spec('zwerven', tr('Zwerven'), unit, percent, 0.2),
      amount(0.7),
    ],
  },
  chorus: {
    name: 'Chorus',
    text: tr('Verdubbelt de klank met een licht zwevende kopie. Breed en dromerig.'),
    knobs: [
      spec('snelheid', tr('Snelheid'), log(0.05, 6), slow, 0.8),
      spec('diepte', tr('Diepte'), unit, percent, 0.6),
      amount(0.5),
    ],
  },
  phaser: {
    name: 'Phaser',
    text: tr('Laat gaten door het spectrum schuiven. Klinkt als draaien of golven.'),
    knobs: [
      spec('snelheid', tr('Snelheid'), log(0.03, 5), slow, 0.25),
      spec('diepte', tr('Diepte'), unit, percent, 0.7),
      amount(0.5),
    ],
  },
  tremolo: {
    name: tr('Tremolo'),
    text: tr('Een LFO op het volume. Met Zwaaien beweegt de klank ook van links naar rechts.'),
    knobs: [
      spec('snelheid', tr('Snelheid'), log(0.1, 20), slow, 4),
      spec('zwaaien', tr('Zwaaien'), unit, percent, 0.5),
      amount(0.7),
    ],
  },
  echo: {
    name: tr('Echo'),
    text: tr('Herhaalt de klank, elke keer zachter en donkerder.'),
    knobs: [
      spec('tijd', tr('Tijd'), log(0.05, 1.8), milliseconds, 0.42),
      spec('herhaling', tr('Herhaling'), { min: 0, max: 0.9 }, percent, 0.5),
      amount(0.45),
    ],
  },
};

/** The knobs of an effect on one sound. How much of it there is, is a knob of the sound. */
export const settingsOf = (id: EffectId | null) =>
  id ? EFFECTS[id].knobs.filter(({ key }) => key !== 'mix') : [];

/** The room is always there; every sound chooses how much of it it uses. */
export const ROOM: Effect = {
  name: tr('Galm'),
  text: tr('De ruimte waarin alles klinkt. Met de knop Ruimte kiest elk geluid hoeveel galm het krijgt.'),
  knobs: [
    spec('lengte', tr('Lengte'), log(0.3, 14), seconds, 5),
    spec('helder', tr('Helderheid'), log(400, 14000), hertz, 6000),
    spec('sterkte', tr('Sterkte'), { min: 0, max: 2 }, percent, 1),
  ],
};

export const isEffect = (id: unknown): id is EffectId => EFFECT_IDS.some((e) => e === id);
