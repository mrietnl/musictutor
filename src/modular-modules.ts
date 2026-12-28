import { tr } from './i18n';
import { WAVES, type Wave } from './patch';
import { decibels, hertz, type KnobSpec, log, milliseconds, percent, slow, spec, unit } from './scape-knobs';

/** What runs through a cable. A cable only fits between two sockets of the same kind. */
export type Kind = 'tik' | 'stuur' | 'geluid';
export const KIND_NAMES: Record<Kind, string> = {
  tik: tr('triggers'),
  stuur: tr('stuurspanning'),
  geluid: tr('geluid'),
};

export interface Port {
  id: string;
  module: ModuleId;
  kind: Kind;
  side: 'in' | 'uit';
  label: string;
}

export const MODULE_IDS = [
  'seq',
  'kick',
  'snare',
  'hihat',
  'bel',
  'osc',
  'filter',
  'vca',
  'env',
  'lfo',
  'osc2',
  'filter2',
  'vca2',
  'env2',
  'lfo2',
  'mix',
] as const;
export type ModuleId = (typeof MODULE_IDS)[number];

/** A knob, with one line about what it does. */
export interface ModuleKnob extends KnobSpec {
  help: string;
}

export interface Module {
  name: string;
  text: string;
  tip: string;
  knobs: ModuleKnob[];
  /** The wave it starts with, if you can choose one. */
  wave?: Wave;
  ports: Omit<Port, 'module'>[];
}

const input = (id: string, kind: Kind, label: string) => ({ id, kind, label, side: 'in' }) as const;
const output = (id: string, kind: Kind, label: string) =>
  ({ id, kind, label, side: 'uit' }) as const;

const semitones = (v: number) => `${v > 0 ? '+' : ''}${Math.round(v)}`;
const length = (start: number, help: string) => ({
  ...spec('lengte', tr('Lengte'), log(0.02, 1.5), milliseconds, start),
  help,
});

export const TRACKS = [1, 2, 3, 4, 5] as const;
/** Every row of notes in the sequencer, with the socket where it comes out. The second synth has its own. */
export const NOTE_ROWS = [
  { row: 'notes', port: 'seq.toon' },
  { row: 'notes2', port: 'seq.toon2' },
] as const;
export type NoteRow = (typeof NOTE_ROWS)[number]['row'];
export const givesNotes = (port: string) => NOTE_ROWS.some((r) => r.port === port);
/** Semitones above the lowest note: minor pentatonic, so that everything fits together. */
export const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24];
/** The same melody one octave up, as far as the scale goes. */
export const octaveUp = (degree: number) => Math.min(SCALE.length - 1, degree + 5);
/** The track where the second synth begins. */
export const SECOND_TRACK = 5;
/** One for every instrument: three drums, the bell and two synths. */
export const CHANNELS = [1, 2, 3, 4, 5, 6] as const;

type Part = 'osc' | 'filter' | 'vca' | 'env' | 'lfo';

/** The parts of a synth. Those of the second one are the same, with a 2 behind the name. */
const synthParts = (n: '' | '2'): Record<string, Module> => ({
  [`osc${n}`]: {
    name: tr('Oscillator'),
    text: tr('Geeft altijd een toon, zonder ophouden. De spanning in Toon bepaalt de hoogte. Pas de VCA maakt er losse noten van.'),
    tip: tr('Verbind de LFO met Beweging en draai de knop Beweging een klein stukje open voor vibrato.'),
    knobs: [
      {
        ...spec('stem', tr('Stemming|toonhoogte'), { min: -24, max: 24, step: 1 }, semitones, 0),
        help: tr('Schuift alle noten op, in halve tonen. Twaalf is een octaaf.'),
      },
      {
        ...spec('beweging', tr('Beweging'), unit, percent, 0),
        help: tr('Hoe sterk de spanning in Beweging de toonhoogte verandert. Zonder kabel doet deze knop niets.'),
      },
    ],
    wave: 'sawtooth',
    ports: [
      input(`osc${n}.toon`, 'stuur', tr('Toon')),
      input(`osc${n}.stuur`, 'stuur', tr('Beweging')),
      output(`osc${n}.uit`, 'geluid', tr('Uit|aansluiting')),
    ],
  },
  [`filter${n}`]: {
    name: tr('Filter'),
    text: tr('Haalt de tonen boven de cutoff weg. Een spanning in Sturing schuift de cutoff op, zo ver als de knop Sturing toelaat.'),
    tip: tr('Stuur het filter eerst met de envelope en daarna met de LFO, en hoor het verschil.'),
    knobs: [
      {
        ...spec('cutoff', 'Cutoff', log(60, 12000), hertz, 400),
        help: tr('Tonen boven deze grens worden zachter. Lager klinkt doffer.'),
      },
      {
        ...spec('resonantie', tr('Resonantie'), { min: 0, max: 20 }, decibels, 6),
        help: tr('Maakt de tonen vlak bij de cutoff harder. Veel geeft een fluitend randje.'),
      },
      {
        ...spec('sturing', tr('Sturing'), unit, percent, 0.5),
        help: tr('Hoe ver de spanning in Sturing de cutoff verschuift. Zonder kabel doet deze knop niets.'),
      },
    ],
    ports: [
      input(`filter${n}.in`, 'geluid', tr('In|aansluiting')),
      input(`filter${n}.stuur`, 'stuur', tr('Sturing')),
      output(`filter${n}.uit`, 'geluid', tr('Uit|aansluiting')),
    ],
  },
  [`vca${n}`]: {
    name: 'VCA',
    text: tr('Een volumeknop die door een spanning wordt bediend. Geen spanning is stilte. Met de envelope op Sturing wordt van een doorlopende toon een noot.'),
    tip: tr('Draai Open omhoog. Nu hoor je dat de oscillator nooit stopt.'),
    knobs: [
      {
        ...spec('open', tr('Open'), unit, percent, 0),
        help: tr('Hoeveel geluid er altijd door mag, ook zonder spanning.'),
      },
    ],
    ports: [
      input(`vca${n}.in`, 'geluid', tr('In|aansluiting')),
      input(`vca${n}.stuur`, 'stuur', tr('Sturing')),
      output(`vca${n}.uit`, 'geluid', tr('Uit|aansluiting')),
    ],
  },
  [`env${n}`]: {
    name: tr('Envelope'),
    text: tr('Maakt van een trigger een spanning die omhoog en weer omlaag gaat. Je hoort hem zelf niet, alleen wat hij bestuurt.'),
    tip: tr('Zet sustain halverwege en draai aan release. Elke noot sterft dan korter of langer uit.'),
    knobs: [
      {
        ...spec('attack', 'Attack', log(0.002, 1), milliseconds, 0.004),
        help: tr('Hoe lang de spanning erover doet om boven te komen.'),
      },
      {
        ...spec('decay', 'Decay', log(0.03, 3), milliseconds, 0.3),
        help: tr('Hoe lang de spanning erover doet om naar sustain te zakken.'),
      },
      {
        ...spec('sustain', 'Sustain', unit, percent, n ? 0.6 : 0),
        help: tr('De hoogte waarop de spanning blijft hangen. Een trigger houdt hem één stap vast, en minstens tot attack en decay klaar zijn.'),
      },
      {
        ...spec('release', 'Release', log(0.01, 3), milliseconds, 0.3),
        help: tr('Hoe lang de spanning daarna nog zakt tot nul. Staat sustain op nul, dan is hij daar al en doet deze knop niets.'),
      },
    ],
    ports: [input(`env${n}.tik`, 'tik', tr('Trigger|aansluiting')), output(`env${n}.uit`, 'stuur', tr('Uit|aansluiting'))],
  },
  [`lfo${n}`]: {
    name: 'LFO',
    text: tr('Een heel trage golf, te laag om te horen. Je gebruikt hem om iets anders te laten bewegen.'),
    tip: tr('Stuur het filter met een blokgolf. De klank springt dan heen en weer.'),
    knobs: [
      {
        ...spec('snelheid', tr('Snelheid'), log(0.05, 20), slow, 0.4),
        help: tr('Hoe vaak de golf per seconde op en neer gaat.'),
      },
    ],
    wave: 'sine',
    ports: [output(`lfo${n}.uit`, 'stuur', tr('Uit|aansluiting'))],
  },
});

export const MODULES: Record<ModuleId, Module> = {
  seq: {
    name: tr('Sequencer'),
    text: tr('De sequencer maakt zelf geen geluid. Hij loopt steeds langs zestien stappen en zegt wanneer een instrument begint. Staat een vakje aan, dan gaat er een trigger door de kabel. De onderste rijen kiezen de noten.'),
    tip: tr('Haal de kabel van spoor 1 uit Kick en steek hem in Bel. Het ritme blijft, het instrument verandert.'),
    knobs: [],
    ports: [
      ...TRACKS.map((n) => output(`seq.${n}`, 'tik', tr('Spoor {0}', n))),
      output('seq.toon', 'stuur', tr('Toonhoogte')),
      output('seq.toon2', 'stuur', tr('Toonhoogte {0}', 2)),
    ],
  },
  kick: {
    name: 'Kick',
    text: tr('Een sinus die bij elke trigger heel snel in toonhoogte zakt. Dat hoor je als een klap met een lage dreun.'),
    tip: tr('Maak de lengte groot en de toon laag voor een lange, zware dreun.'),
    knobs: [
      { ...spec('toon', tr('Toon'), log(30, 140), hertz, 48), help: tr('Hoe laag de dreun na de klap is.') },
      length(0.35, tr('Hoe lang de dreun naklinkt.')),
    ],
    ports: [input('kick.tik', 'tik', tr('Trigger|aansluiting')), output('kick.uit', 'geluid', tr('Uit|aansluiting'))],
  },
  snare: {
    name: 'Snare',
    text: tr('Ruis met een kort toontje eronder. De ruis is het ratelen van de snaren, het toontje is het vel.'),
    tip: tr('Leid de snare eens door het filter in plaats van direct naar de mixer.'),
    knobs: [
      {
        ...spec('toon', tr('Toon'), log(100, 500), hertz, 190),
        help: tr('Hoe strak het vel staat. De ruis wordt mee hoger.'),
      },
      length(0.16, tr('Hoe lang de snaren naratelen.')),
    ],
    ports: [input('snare.tik', 'tik', tr('Trigger|aansluiting')), output('snare.uit', 'geluid', tr('Uit|aansluiting'))],
  },
  hihat: {
    name: tr('Hihat'),
    text: tr('Alleen de hoogste tonen van ruis, heel kort. Met een langere lengte klinkt hij als een open hihat.'),
    tip: tr('Zet elke stap van dit spoor aan en haal er daarna een paar weg.'),
    knobs: [
      {
        ...spec('toon', tr('Toon'), log(3000, 12000), hertz, 7500),
        help: tr('Alles onder deze toon valt weg. Hoger klinkt dunner.'),
      },
      length(0.06, tr('Kort is een gesloten hihat, lang een open hihat.')),
    ],
    ports: [input('hihat.tik', 'tik', tr('Trigger|aansluiting')), output('hihat.uit', 'geluid', tr('Uit|aansluiting'))],
  },
  bel: {
    name: tr('Bel'),
    text: tr('Een kant-en-klaar instrument dat ook een toonhoogte aanneemt. Zonder kabel in Toon speelt het steeds dezelfde noot.'),
    tip: tr('Verbind Toonhoogte van de sequencer met de bel en met de oscillator. Ze spelen dan dezelfde melodie.'),
    knobs: [
      {
        ...spec('helder', tr('Helder'), unit, percent, 0.35),
        help: tr('Hoeveel metaal je hoort. Op nul blijft een zachte sinus over.'),
      },
      length(0.6, tr('Hoe lang de bel naklinkt.')),
    ],
    ports: [
      input('bel.tik', 'tik', tr('Trigger|aansluiting')),
      input('bel.toon', 'stuur', tr('Toon')),
      output('bel.uit', 'geluid', tr('Uit|aansluiting')),
    ],
  },
  ...(synthParts('') as Record<Part, Module>),
  ...(synthParts('2') as Record<`${Part}2`, Module>),
  mix: {
    name: tr('Mixer'),
    text: tr('Voegt alles samen en stuurt het naar je speakers. Wat hier niet aankomt, hoor je niet.'),
    tip: tr('Zet één voor één Solo aan en hoor wat elk instrument bijdraagt. Met Mute hoor je wat je mist zonder.'),
    knobs: CHANNELS.map((n) => ({
      ...spec(`kanaal${n}`, tr('Volume'), unit, percent, 0.7),
      help: tr('Hoe hard je hoort wat in kanaal {0} binnenkomt.', n),
    })),
    ports: CHANNELS.map((n) => input(`mix.${n}`, 'geluid', String(n))),
  },
};

/** These modules are together one instrument. Every drum and the bell is one by itself. */
export const SYNTH: readonly ModuleId[] = ['env', 'lfo', 'osc', 'filter', 'vca'];
/** The same parts once more. */
export const SYNTH_2: readonly ModuleId[] = ['env2', 'lfo2', 'osc2', 'filter2', 'vca2'];
/** The name of the instrument that a module belongs to. */
export function ownerName(module: ModuleId): string {
  if (SYNTH.includes(module)) return 'Synth 1';
  return SYNTH_2.includes(module) ? 'Synth 2' : MODULES[module].name;
}
/** A module or socket of the second synth as if it were the first: both work the same. */
export const asFirst = (id: string) => id.replace(/^(osc|filter|vca|env|lfo)2/, '$1');
/** The other way around. */
export const asSecond = (id: string) =>
  id === 'seq.toon' ? 'seq.toon2' : id.replace(/^(osc|filter|vca|env|lfo)\./, '$12.');

export const PORTS: Port[] = MODULE_IDS.flatMap((module) =>
  MODULES[module].ports.map((port) => ({ ...port, module })),
);
const byId = new Map(PORTS.map((p) => [p.id, p]));
export const portOf = (id: string) => byId.get(id);
export const isWave = (data: unknown): data is Wave => WAVES.includes(data as Wave);
