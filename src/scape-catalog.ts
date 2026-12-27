import {
  type KnobSpec,
  count,
  log,
  milliseconds,
  octaves,
  percent,
  hertz,
  ratio,
  seconds,
  slow,
  spec,
  times,
  unit,
} from './scape-knobs';
import type { Family, Recipe, Shape, Values } from './scape-sounds';

export const SOUND_GROUPS = [
  'Diep en laag',
  'Weer',
  'Water',
  'Vuur en aarde',
  'Vogels',
  'Dieren',
  'Insecten',
  'Metaal en glas',
  'Instrumenten',
  'Stemmen',
  'Mensen en huis',
  'Stad en reizen',
  'Machines',
  'Ruimte en elektronisch',
] as const;
export type SoundGroup = (typeof SOUND_GROUPS)[number];

export interface ScapeSound extends Recipe {
  id: string;
  name: string;
  text: string;
  group: SoundGroup;
  /** All numbers of the sound, also those without a knob. */
  base: Values;
  /** Three knobs that fit this sound. Chance varies these from hit to hit. */
  own: KnobSpec[];
  /** Seconds between two hits at first, on average. */
  every: number;
}

/** What a sound has when it does not say otherwise, and which three knobs it shows. */
const DEFAULTS: Record<Family, { base: Values; knobs: string[]; labels?: Record<string, string> }> = {
  drone: {
    base: { toon: 60, zweving: 0.7, helder: 0.35, duur: 9 },
    knobs: ['toon', 'zweving', 'duur'],
  },
  noise: {
    base: { toon: 600, smal: 0.2, rollen: 0.3, duur: 7 },
    knobs: ['toon', 'smal', 'duur'],
    labels: { toon: 'Helderheid' },
  },
  strike: {
    base: { toon: 440, metaal: 1, helder: 0.7, duur: 3, aantal: 1, tempo: 4 },
    knobs: ['toon', 'metaal', 'duur'],
    labels: { duur: 'Uitklinken' },
  },
  drop: {
    base: { toon: 1000, sprong: 0.8, aantal: 3, tempo: 4, duur: 0.32 },
    knobs: ['toon', 'sprong', 'aantal'],
  },
  call: { base: { toon: 2000, zwaai: 0.5, aantal: 4, vlot: 1 }, knobs: ['toon', 'zwaai', 'aantal'] },
  buzz: {
    base: { toon: 400, tempo: 10, diepte: 0.5, duur: 5 },
    knobs: ['toon', 'tempo', 'duur'],
    labels: { tempo: 'Trilling' },
  },
  ticks: {
    base: { toon: 4000, dichtheid: 20, duur: 4 },
    knobs: ['toon', 'dichtheid', 'duur'],
    labels: { toon: 'Helderheid' },
  },
  thump: {
    base: { toon: 90, helder: 0.4, duur: 0.4, aantal: 1, tempo: 2 },
    knobs: ['toon', 'helder', 'duur'],
  },
  string: {
    base: { toon: 220, helder: 0.5, duur: 3, aantal: 4, tempo: 4 },
    knobs: ['toon', 'helder', 'aantal'],
    labels: { duur: 'Uitklinken' },
  },
  voice: {
    base: { toon: 150, klinker: 0.5, duur: 7 },
    knobs: ['toon', 'klinker', 'duur'],
  },
  signal: {
    base: { toon: 300, modulatie: 0.3, verhouding: 1.5, sprong: 0, duur: 2, aantal: 1, tempo: 3 },
    knobs: ['toon', 'modulatie', 'verhouding'],
  },
};

const within = (start: number, factor: number, min: number, max: number) =>
  log(Math.max(min, start / factor), Math.min(max, start * factor));

/** A knob around the value a sound starts with. */
const KNOB: Record<string, (start: number) => KnobSpec> = {
  toon: (v) => spec('toon', 'Toonhoogte', within(v, 2.4, 25, 12000), hertz, v),
  duur: (v) => spec('duur', 'Duur', within(v, v > 6 ? 2.5 : 4, 0.04, 18), milliseconds, v),
  zweving: (v) => spec('zweving', 'Zweving', { min: 0, max: 6 }, slow, v),
  helder: (v) => spec('helder', 'Helder', unit, percent, v),
  smal: (v) => spec('smal', 'Smal', unit, percent, v),
  rollen: (v) => spec('rollen', 'Vlagen', unit, percent, v),
  metaal: (v) => spec('metaal', 'Metaal', unit, percent, v),
  zwaai: (v) => spec('zwaai', 'Zwaai', unit, percent, v),
  diepte: (v) => spec('diepte', 'Diepte', unit, percent, v),
  modulatie: (v) => spec('modulatie', 'Modulatie', unit, percent, v),
  klinker: (v) =>
    spec('klinker', 'Klinker', unit, (x) => ['oe', 'o', 'a', 'ie'][Math.round(x * 3)], v),
  verhouding: (v) => spec('verhouding', 'Verhouding', log(0.1, 8), ratio, v),
  sprong: (v) => spec('sprong', 'Sprong', { min: -2, max: 2 }, octaves, v),
  vlot: (v) => spec('vlot', 'Tempo', log(0.3, 3), ratio, v),
  aantal: (v) =>
    spec('aantal', 'Aantal', { min: 1, max: Math.min(30, Math.max(8, v * 3)), step: 1 }, count, v),
  tempo: (v) => spec('tempo', 'Snelheid', within(v, 4, 0.1, 80), times, v),
  dichtheid: (v) => spec('dichtheid', 'Dichtheid', within(v, 6, 0.3, 200), times, v),
};

type Extra = { shape?: Shape; knobs?: string[]; level?: number };
type Row = [
  id: string,
  name: string,
  text: string,
  every: number,
  family: Family,
  values: Values,
  extra?: Extra,
];

const FIVE = [0, 2, 4, 7, 9, 12];
const MINOR = [0, 3, 5, 7, 10, 12];
const DREAM = [0, 2, 4, 6, 8, 10, 12];
const HUMMING = [1, 0.6, 0.45, 0.3, 0.22, 0.15, 0.1, 0.08];
const ROUGH = [1, 0.8, 0.7, 0.6, 0.5, 0.42, 0.35, 0.3, 0.25, 0.2];
const HOLLOW = [1, 0, 0.35, 0, 0.18, 0, 0.1];
const BELL = [1, 2, 2.4, 3, 4, 5.3, 6.6];
const BAR = [1, 2.76, 5.4, 8.93];
const GLASS = [1, 2.32, 4.25, 6.63];
const WOOD = [1, 2.57, 4.9];
const GONG = [1, 1.52, 2.21, 2.93, 3.68, 4.57, 5.83];

const ROWS: Record<SoundGroup, Row[]> = {
  'Diep en laag': [
    ['dreun', 'Dreun', 'Een heel lage toon die langzaam opkomt.', 14, 'drone', { toon: 45 }],
    ['kelder', 'Kelderbrom', 'Een donkere kwint uit de diepte.', 16, 'drone', { toon: 55, zweving: 0.3, duur: 11 }, { shape: { chord: [1, 1.5] } }],
    ['schemer', 'Schemerakkoord', 'Een mineurakkoord dat traag aanzwelt.', 15, 'drone', { toon: 110, zweving: 0.8, helder: 0.45, duur: 11 }, { shape: { chord: [1, 1.2, 1.5, 2] } }],
    ['dageraad', 'Dageraad', 'Een open, warm akkoord dat opkomt.', 15, 'drone', { toon: 131, zweving: 0.6, helder: 0.5, duur: 11 }, { shape: { chord: [1, 1.5, 2, 2.5] } }],
    ['onrust', 'Onrust', 'Twee tonen die net niet bij elkaar passen.', 17, 'drone', { toon: 82, zweving: 2.5, helder: 0.55, duur: 9 }, { shape: { chord: [1, 1.06] } }],
    ['hartslag', 'Hartslag', 'Twee doffe slagen, steeds opnieuw.', 6, 'thump', { toon: 48, helder: 0.05, duur: 0.35, aantal: 8, tempo: 1 }, { shape: { beat: [[0, 1], [0.32, 0.7]], spread: 0 }, knobs: ['toon', 'tempo', 'aantal'] }],
    ['diepedreun', 'Verre inslag', 'Een zware klap ver onder je.', 20, 'thump', { toon: 38, helder: 0.12, duur: 2.8 }],
    ['aardbeving', 'Beving', 'De grond gromt en schudt.', 24, 'noise', { toon: 55, rollen: 0.8, duur: 8 }, { shape: { filter: 'low', gusts: 12, rise: 0.3, fall: 0.6 }, knobs: ['toon', 'rollen', 'duur'] }],
  ],
  Weer: [
    ['gerommel', 'Gerommel', 'Onweer in de verte.', 18, 'noise', { toon: 130, rollen: 0.7, duur: 5 }, { shape: { filter: 'low', gusts: 7, rise: 0.06, fall: 1, darken: 0.5, drift: 0 }, knobs: ['toon', 'rollen', 'duur'] }],
    ['donderslag', 'Donderslag', 'Een krakende klap die uitrolt.', 26, 'noise', { toon: 420, rollen: 0.85, duur: 6 }, { shape: { filter: 'low', gusts: 14, rise: 0.008, fall: 1, darken: 0.9, drift: 0.1 }, knobs: ['toon', 'rollen', 'duur'] }],
    ['wind', 'Wind', 'Ruis die aanzwelt en verschuift.', 9, 'noise', { toon: 620, smal: 0.45, rollen: 0, duur: 6 }],
    ['bries', 'Bries', 'Een zachte zucht door de bladeren.', 8, 'noise', { toon: 2600, smal: 0.05, rollen: 0.5, duur: 6 }, { level: 0.6 }],
    ['storm', 'Stormvlaag', 'Een brede, woeste windstoot.', 8, 'noise', { toon: 340, smal: 0.2, rollen: 0.7, duur: 7 }, { shape: { drift: 0.6, gusts: 4 }, knobs: ['toon', 'rollen', 'duur'] }],
    ['fluitwind', 'Gierende wind', 'Wind die fluit langs een kier.', 11, 'noise', { toon: 1100, smal: 0.85, rollen: 0.2, duur: 7 }, { shape: { drift: 0.5 } }],
    ['regen', 'Regen', 'Een gestage bui van losse druppels.', 6, 'ticks', { toon: 5200, dichtheid: 130, duur: 9 }, { shape: { noisy: true, spread: 2.4, length: [0.002, 0.012], rise: 0.3, fall: 0.35 } }],
    ['motregen', 'Motregen', 'Dunne regen, bijna alleen ruis.', 7, 'noise', { toon: 5500, smal: 0, rollen: 0.15, duur: 10 }, { shape: { drift: 0.1 }, level: 0.5 }],
    ['tentregen', 'Regen op een tent', 'Doffe druppels op strak doek.', 6, 'ticks', { toon: 950, dichtheid: 45, duur: 8 }, { shape: { spread: 1.4, length: [0.02, 0.05], rise: 0.25, fall: 0.3 } }],
    ['hagel', 'Hagel', 'Harde korrels op een dak.', 12, 'ticks', { toon: 3400, dichtheid: 70, duur: 5 }, { shape: { noisy: true, spread: 1.6, length: [0.008, 0.03], rise: 0.3, fall: 0.4 } }],
    ['ijs', 'Krakend ijs', 'Een meer dat zingt onder de vorst.', 14, 'drop', { toon: 1900, sprong: -1.7, aantal: 2, tempo: 2.5, duur: 0.9 }, { shape: { shoot: 0.12 } }],
  ],
  Water: [
    ['druppels', 'Druppels', 'Water dat valt in een grot.', 5, 'drop', { toon: 1200 }],
    ['beek', 'Beekje', 'Kabbelend water over stenen.', 5, 'drop', { toon: 750, sprong: 0.6, aantal: 60, tempo: 11, duur: 0.16 }, { shape: { spread: 1.8 }, knobs: ['toon', 'sprong', 'tempo'] }],
    ['bubbels', 'Bubbels', 'Luchtbellen die opstijgen.', 6, 'drop', { toon: 380, sprong: 1.2, aantal: 8, tempo: 9, duur: 0.2 }, { shape: { spread: 1.2, shoot: 0.08 } }],
    ['branding', 'Branding', 'Een golf die breekt en terugloopt.', 8, 'noise', { toon: 1500, rollen: 0.15, duur: 9 }, { shape: { filter: 'low', rise: 0.35, fall: 0.65, darken: 0.6, drift: 0.2 }, knobs: ['toon', 'rollen', 'duur'] }],
    ['deining', 'Deining', 'De zee, ver weg en laag.', 10, 'noise', { toon: 320, rollen: 0.3, duur: 11 }, { shape: { filter: 'low', rise: 0.5, fall: 0.5, gusts: 1 }, knobs: ['toon', 'rollen', 'duur'] }],
    ['waterval', 'Waterval', 'Een brede muur van vallend water.', 7, 'noise', { toon: 2300, rollen: 0.1, duur: 12 }, { shape: { filter: 'low', gusts: 9, rise: 0.3, fall: 0.3, drift: 0.05 }, knobs: ['toon', 'rollen', 'duur'] }],
    ['plons', 'Plons', 'Iets valt in het water.', 14, 'thump', { toon: 170, helder: 0.55, duur: 0.9 }, { shape: { drift: -1.2 } }],
    ['klotsen', 'Klotsen', 'Water slaat zacht tegen de boot.', 5, 'drop', { toon: 260, sprong: 0.9, aantal: 4, tempo: 3, duur: 0.35 }, { shape: { spread: 0.9, shoot: 0.09 } }],
    ['stroomversnelling', 'Stroomversnelling', 'Snel, wit en onrustig water.', 6, 'noise', { toon: 1300, smal: 0.05, rollen: 0.6, duur: 9 }, { shape: { gusts: 11, drift: 0.25, rise: 0.3, fall: 0.35 }, knobs: ['toon', 'rollen', 'duur'] }],
    ['onderwater', 'Onder water', 'Gedempt gesuis om je hoofd.', 10, 'noise', { toon: 210, rollen: 0.4, duur: 10 }, { shape: { filter: 'low', gusts: 2, drift: 0.5 }, knobs: ['toon', 'rollen', 'duur'] }],
  ],
  'Vuur en aarde': [
    ['geknisper', 'Geknisper', 'Losse tikjes, zoals van een vuurtje.', 7, 'ticks', { toon: 5600, dichtheid: 24, duur: 3 }],
    ['vlammen', 'Vlammen', 'Het lage geblaas van een groot vuur.', 7, 'noise', { toon: 260, rollen: 0.7, duur: 7 }, { shape: { filter: 'low', gusts: 13 }, knobs: ['toon', 'rollen', 'duur'] }],
    ['knap', 'Knappend hout', 'Een blok hout springt open.', 8, 'thump', { toon: 520, helder: 0.75, duur: 0.12, aantal: 2, tempo: 5 }, { knobs: ['toon', 'helder', 'aantal'] }],
    ['stenen', 'Rollende stenen', 'Kiezels die van een helling komen.', 14, 'ticks', { toon: 900, dichtheid: 16, duur: 3 }, { shape: { spread: 1.8, length: [0.02, 0.07], rise: 0.1, fall: 0.7 } }],
    ['zand', 'Stuivend zand', 'Fijne korrels over de duinen.', 8, 'noise', { toon: 7000, smal: 0.1, rollen: 0.7, duur: 6 }, { shape: { gusts: 5 }, knobs: ['toon', 'rollen', 'duur'], level: 0.5 }],
    ['bladeren', 'Ritselende bladeren', 'Dorre bladeren die bewegen.', 6, 'ticks', { toon: 4300, dichtheid: 80, duur: 2.5 }, { shape: { noisy: true, spread: 1.4, length: [0.004, 0.02], rise: 0.4, fall: 0.5 }, level: 0.6 }],
    ['lava', 'Borrelende lava', 'Dikke, trage bellen.', 6, 'drop', { toon: 85, sprong: 1.1, aantal: 5, tempo: 3, duur: 0.5 }, { shape: { spread: 1, shoot: 0.1 } }],
    ['takkraak', 'Krakende tak', 'Een tak breekt onder een voet.', 16, 'ticks', { toon: 1900, dichtheid: 35, duur: 0.5 }, { shape: { noisy: true, length: [0.005, 0.03], rise: 0.02, fall: 0.7 } }],
  ],
  Vogels: [
    ['vogel', 'Fluitende vogel', 'Tonen die snel op en neer glijden.', 8, 'call', { toon: 3200, aantal: 5 }],
    ['mus', 'Mussen', 'Kort en druk getjilp.', 6, 'call', { toon: 4300, zwaai: 0.45, aantal: 7 }, { shape: { contour: 'down', length: [0.03, 0.07], pause: [0.06, 0.2], spread: 0.5, tone: [1, 0.3] } }],
    ['merel', 'Merel', 'Een rijke, rustige zanger.', 9, 'call', { toon: 2200, zwaai: 0.35, aantal: 7 }, { shape: { length: [0.12, 0.3], pause: [0.03, 0.12], scale: FIVE } }],
    ['nachtegaal', 'Nachtegaal', 'Lange reeksen en trillers.', 11, 'call', { toon: 2700, zwaai: 0.5, aantal: 16 }, { shape: { length: [0.05, 0.11], pause: [0.015, 0.05] } }],
    ['koekoek', 'Koekoek', 'Twee tonen die iedereen kent.', 12, 'call', { toon: 660, zwaai: 0.03, aantal: 4 }, { shape: { contour: 'down', length: [0.22, 0.26], pause: [0.12, 0.5], tune: [0, -4], tone: [1, 0.12] } }],
    ['uil', 'Uil', 'Hol geroep in het donker.', 14, 'call', { toon: 390, zwaai: 0.12, aantal: 3 }, { shape: { contour: 'arch', length: [0.25, 0.7], pause: [0.2, 0.5], vibrato: [7, 0.02], breath: 0.15 } }],
    ['duif', 'Duif', 'Rond gekoer op een dak.', 11, 'call', { toon: 460, zwaai: 0.18, aantal: 5 }, { shape: { contour: 'arch', length: [0.2, 0.45], pause: [0.08, 0.2], rattle: 13, tone: [1, 0.15] } }],
    ['meeuw', 'Meeuwen', 'Schel gelach boven de haven.', 9, 'call', { toon: 1350, zwaai: 0.6, aantal: 5 }, { shape: { contour: 'arch', length: [0.18, 0.4], pause: [0.05, 0.12], tone: [1, 0.8, 0.5, 0.3, 0.15] } }],
    ['kraai', 'Kraai', 'Rauw gekras.', 13, 'call', { toon: 620, zwaai: 0.25, aantal: 3 }, { shape: { contour: 'arch', length: [0.22, 0.35], pause: [0.15, 0.3], tone: ROUGH, breath: 0.4, rattle: 45 } }],
    ['specht', 'Specht', 'Een snelle roffel op een stam.', 13, 'ticks', { toon: 1150, dichtheid: 17, duur: 0.9 }, { shape: { beat: [[0, 1]], spread: 0.1, length: [0.03, 0.04], fall: 0.6 } }],
    ['tropisch', 'Tropische vogel', 'Een lange uithaal omhoog.', 10, 'call', { toon: 1500, zwaai: 0.95, aantal: 3 }, { shape: { contour: 'up', length: [0.25, 0.6], pause: [0.1, 0.3], tone: [1, 0.25] } }],
    ['haan', 'Haan', 'De wekker van de boerderij.', 22, 'call', { toon: 760, zwaai: 0.3, aantal: 4 }, { shape: { contour: 'arch', length: [0.25, 0.6], pause: [0.02, 0.06], tune: [0, 3, 7, 4], tone: [1, 0.8, 0.6, 0.5, 0.3, 0.2] } }],
    ['ganzen', 'Ganzen', 'Een vlucht die overtrekt.', 15, 'call', { toon: 480, zwaai: 0.3, aantal: 9 }, { shape: { contour: 'arch', length: [0.12, 0.25], pause: [0.05, 0.25], spread: 0.5, tone: ROUGH } }],
  ],
  Dieren: [
    ['wolf', 'Wolf', 'Een lange huil naar de maan.', 22, 'call', { toon: 420, zwaai: 0.5, aantal: 1 }, { shape: { contour: 'arch', length: [2.2, 4], vibrato: [5, 0.015], tone: [1, 0.35, 0.15, 0.06], rise: 0.2, fall: 0.4 } }],
    ['hond', 'Blaffende hond', 'Ergens slaat een hond aan.', 16, 'call', { toon: 340, zwaai: 0.5, aantal: 3 }, { shape: { contour: 'down', length: [0.1, 0.17], pause: [0.15, 0.4], tone: ROUGH, breath: 0.35, rise: 0.08 } }],
    ['kat', 'Miauw', 'Een kat die aandacht wil.', 20, 'call', { toon: 620, zwaai: 0.45, aantal: 1 }, { shape: { contour: 'arch', length: [0.5, 1], tone: [1, 0.9, 0.6, 0.35, 0.2] } }],
    ['spinnen', 'Spinnende kat', 'Laag, warm geronk.', 9, 'buzz', { toon: 75, tempo: 24, diepte: 0.9, duur: 6 }, { shape: { tone: HUMMING, breath: 0.35, breathAt: 5, groups: [1.3, 0.25] } }],
    ['koe', 'Koe', 'Geloei over het weiland.', 24, 'call', { toon: 135, zwaai: 0.3, aantal: 1 }, { shape: { contour: 'arch', length: [1.2, 2.2], tone: ROUGH, breath: 0.08 } }],
    ['schaap', 'Schaap', 'Trillend gemekker.', 17, 'call', { toon: 330, zwaai: 0.12, aantal: 2 }, { shape: { contour: 'down', length: [0.5, 0.9], pause: [0.2, 0.6], tone: ROUGH, vibrato: [9, 0.06], rattle: 9 } }],
    ['kikker', 'Kikker', 'Kort, ratelend gekwaak.', 6, 'call', { toon: 540, zwaai: 0.2, aantal: 5 }, { shape: { contour: 'up', length: [0.12, 0.25], pause: [0.1, 0.3], tone: ROUGH, rattle: 38 } }],
    ['boomkikker', 'Boomkikkers', 'Heldere piepjes in de nacht.', 6, 'call', { toon: 2500, zwaai: 0.15, aantal: 8 }, { shape: { contour: 'up', length: [0.05, 0.08], pause: [0.15, 0.35], spread: 0.3 } }],
    ['walvis', 'Walvis', 'Traag gezang uit de diepte.', 16, 'call', { toon: 230, zwaai: 0.9, aantal: 2 }, { shape: { length: [1.5, 3.2], pause: [0.4, 1], vibrato: [3, 0.03], tone: [1, 0.4, 0.2, 0.1] } }],
    ['dolfijn', 'Dolfijn', 'Hoge fluitjes onder water.', 11, 'call', { toon: 6500, zwaai: 0.8, aantal: 3 }, { shape: { length: [0.2, 0.5], pause: [0.05, 0.2] } }],
    ['olifant', 'Olifant', 'Een schetterende roep.', 26, 'call', { toon: 400, zwaai: 0.55, aantal: 1 }, { shape: { contour: 'arch', length: [0.9, 1.6], tone: ROUGH, vibrato: [22, 0.05], breath: 0.2 } }],
    ['aap', 'Apen', 'Opgewonden geroep in de bomen.', 14, 'call', { toon: 520, zwaai: 0.7, aantal: 8 }, { shape: { contour: 'up', length: [0.1, 0.22], pause: [0.05, 0.12], spread: 0.6, tone: [1, 0.5, 0.25, 0.1], breath: 0.15 } }],
    ['grom', 'Grommend beest', 'Je bent hier niet alleen.', 20, 'buzz', { toon: 58, tempo: 21, diepte: 0.8, duur: 3 }, { shape: { tone: ROUGH, breath: 0.4, breathAt: 6, drift: 0.15 } }],
    ['vleermuis', 'Vleermuizen', 'Heel hoge tikjes langs je oor.', 8, 'ticks', { toon: 10500, dichtheid: 14, duur: 1.6 }, { shape: { spread: 0.4, length: [0.01, 0.025] }, level: 0.5 }],
  ],
  Insecten: [
    ['krekel', 'Krekel', 'Het geluid van een zomeravond.', 5, 'buzz', { toon: 4500, tempo: 32, diepte: 1, duur: 5 }, { shape: { sharp: 2, groups: [0.35, 0.4], drift: 0.004 }, level: 0.6 }],
    ['sprinkhaan', 'Sprinkhaan', 'Droog geraspt gras.', 7, 'buzz', { toon: 7200, tempo: 24, diepte: 1, duur: 3 }, { shape: { sharp: 3, breath: 0.9, breathAt: 1, drift: 0 }, level: 0.5 }],
    ['cicade', 'Cicaden', 'Zinderende hitte in de bomen.', 9, 'buzz', { toon: 5200, tempo: 70, diepte: 0.8, duur: 8 }, { shape: { tone: [1, 0.3], breath: 0.4, breathAt: 1.2, drift: 0.02 }, level: 0.5 }],
    ['bij', 'Bij', 'Gezoem dat langs je heen vliegt.', 9, 'buzz', { toon: 210, tempo: 13, diepte: 0.25, duur: 4 }, { shape: { tone: ROUGH, drift: 0.09, passing: 0.35 } }],
    ['mug', 'Mug', 'Precies als je bijna slaapt.', 12, 'buzz', { toon: 620, tempo: 9, diepte: 0.2, duur: 5 }, { shape: { tone: [1, 0.7, 0.5, 0.3, 0.2], drift: 0.12, driftRate: 1.6, passing: 0.2 }, level: 0.6 }],
    ['bijenkorf', 'Bijenkorf', 'Honderden vleugels tegelijk.', 9, 'buzz', { toon: 180, tempo: 6, diepte: 0.2, duur: 9 }, { shape: { tone: ROUGH, breath: 0.45, breathAt: 3, drift: 0.05, driftRate: 3 } }],
    ['kever', 'Kever', 'Zwaar gebrom, vlak langs.', 14, 'buzz', { toon: 95, tempo: 17, diepte: 0.4, duur: 3 }, { shape: { tone: ROUGH, drift: 0.1, passing: 0.5 } }],
  ],
  'Metaal en glas': [
    ['gong', 'Gong', 'Een slag op metaal met valse boventonen.', 11, 'strike', { toon: 220, metaal: 0.6, duur: 6 }, { shape: { ratios: GONG } }],
    ['kerkklok', 'Kerkklok', 'Een zware klok in een toren.', 13, 'strike', { toon: 165, metaal: 1, duur: 8 }, { shape: { ratios: BELL } }],
    ['klokjes', 'Belletjes', 'Een handvol kleine belletjes.', 9, 'strike', { toon: 1900, aantal: 5, tempo: 7, duur: 1.6 }, { shape: { ratios: BAR, scale: FIVE }, knobs: ['toon', 'aantal', 'duur'] }],
    ['windgong', 'Windgong', 'Buizen die elkaar in de wind raken.', 8, 'strike', { toon: 700, helder: 0.4, aantal: 7, tempo: 2.6, duur: 4 }, { shape: { ratios: BAR, scale: FIVE }, knobs: ['toon', 'aantal', 'duur'] }],
    ['klankschaal', 'Klankschaal', 'Een lange, zoemende toon.', 13, 'strike', { toon: 290, helder: 0.45, duur: 11 }, { shape: { ratios: [1, 2.71, 5.15, 8.2] } }],
    ['glas', 'Glas', 'Een tik tegen een glas.', 9, 'strike', { toon: 1500, helder: 0.6, duur: 1.8 }, { shape: { ratios: GLASS, spread: 0.3 } }],
    ['scherven', 'Scherven', 'Glas dat in stukken valt.', 18, 'strike', { toon: 3000, helder: 0.9, aantal: 14, tempo: 22, duur: 0.45 }, { shape: { ratios: GLASS, spread: 2 }, knobs: ['toon', 'aantal', 'duur'] }],
    ['glinster', 'Glinster', 'Kleine belletjes, bovenaan je gehoor.', 9, 'strike', { toon: 8500, aantal: 8, tempo: 12, duur: 0.8 }, { shape: { spread: 0.7 }, knobs: ['toon', 'aantal', 'duur'], level: 0.6 }],
    ['ketting', 'Kettingen', 'Rammelend ijzer.', 13, 'strike', { toon: 2100, helder: 0.8, aantal: 12, tempo: 15, duur: 0.2 }, { shape: { ratios: GONG, spread: 1.2 }, knobs: ['toon', 'aantal', 'tempo'] }],
    ['aambeeld', 'Aambeeld', 'Hamerslagen in een smidse.', 12, 'strike', { toon: 900, helder: 0.8, aantal: 4, tempo: 1.6, duur: 1 }, { shape: { ratios: GONG, beat: [[0, 1], [0.7, 0.35]] }, knobs: ['toon', 'aantal', 'duur'] }],
    ['koebel', 'Koebellen', 'Een kudde op de alm.', 8, 'strike', { toon: 560, helder: 0.65, aantal: 6, tempo: 3, duur: 0.5 }, { shape: { ratios: [1, 1.48, 2.5, 3.3], spread: 0.8 }, knobs: ['toon', 'aantal', 'duur'] }],
    ['pijp', 'Slag op een buis', 'Hol metaal in een lege hal.', 15, 'strike', { toon: 130, helder: 0.75, duur: 3.5 }, { shape: { ratios: BAR } }],
  ],
  Instrumenten: [
    ['harp', 'Harp', 'Losse, zachte snaren.', 9, 'string', { toon: 262, helder: 0.4, aantal: 6, tempo: 5, duur: 4 }, { shape: { scale: FIVE } }],
    ['gitaar', 'Gitaar', 'Een getokkeld mineurakkoord.', 11, 'string', { toon: 110, helder: 0.55, aantal: 6, tempo: 7, duur: 4 }, { shape: { tune: [0, 7, 12, 15, 19, 24] } }],
    ['luit', 'Oosterse luit', 'Snaren met een spannende toonladder.', 11, 'string', { toon: 147, helder: 0.75, aantal: 7, tempo: 4, duur: 1.8 }, { shape: { scale: [0, 1, 4, 5, 7, 8, 11, 12] } }],
    ['koto', 'Koto', 'Een paar tonen, veel stilte.', 12, 'string', { toon: 294, helder: 0.8, aantal: 4, tempo: 1.8, duur: 3 }, { shape: { scale: [0, 1, 5, 7, 8, 12] } }],
    ['contrabas', 'Contrabas', 'Diepe, geplukte tonen.', 9, 'string', { toon: 55, helder: 0.3, aantal: 4, tempo: 2, duur: 2.5 }, { shape: { scale: MINOR } }],
    ['kalimba', 'Kalimba', 'Tongetjes van metaal onder je duim.', 8, 'strike', { toon: 440, helder: 0.35, aantal: 6, tempo: 3.5, duur: 1.3 }, { shape: { ratios: [1, 5.4], scale: FIVE }, knobs: ['toon', 'aantal', 'tempo'] }],
    ['marimba', 'Marimba', 'Warm, houten geklop.', 8, 'strike', { toon: 262, helder: 0.3, aantal: 8, tempo: 5, duur: 0.8 }, { shape: { ratios: [1, 3.98, 9.2], scale: FIVE }, knobs: ['toon', 'aantal', 'tempo'] }],
    ['speeldoos', 'Speeldoos', 'Een wijsje dat steeds verandert.', 10, 'strike', { toon: 1050, helder: 0.45, aantal: 9, tempo: 3.5, duur: 1.8 }, { shape: { ratios: BAR, scale: [0, 4, 7, 11, 12, 16] }, knobs: ['toon', 'aantal', 'tempo'] }],
    ['bamboefluit', 'Bamboefluit', 'Een ademende melodie.', 11, 'call', { toon: 520, zwaai: 0.06, aantal: 5 }, { shape: { length: [0.35, 1], pause: [0.02, 0.2], scale: MINOR, vibrato: [5, 0.012], breath: 0.2, tone: [1, 0.2, 0.08], rise: 0.15, fall: 0.3 } }],
    ['panfluit', 'Panfluit', 'Hoge, luchtige tonen.', 11, 'call', { toon: 880, zwaai: 0.03, aantal: 6 }, { shape: { contour: 'up', length: [0.2, 0.6], pause: [0.02, 0.1], scale: FIVE, breath: 0.35, tone: [1, 0, 0.15], rise: 0.1, fall: 0.35 } }],
    ['hoorn', 'Hoorn', 'Een signaal over het dal.', 18, 'call', { toon: 175, zwaai: 0.02, aantal: 2 }, { shape: { contour: 'up', length: [1, 1.9], pause: [0.05, 0.2], tune: [0, 7], tone: HUMMING, rise: 0.12, fall: 0.25 } }],
    ['orgel', 'Orgel', 'Een plechtig akkoord.', 14, 'drone', { toon: 131, zweving: 0.4, helder: 0.7, duur: 8 }, { shape: { chord: [1, 1.5, 2, 2.52], rise: 0.08, fall: 0.15 }, knobs: ['toon', 'helder', 'duur'] }],
    ['handtrom', 'Handtrom', 'Een los ritme op een vel.', 8, 'thump', { toon: 115, helder: 0.25, duur: 0.45, aantal: 8, tempo: 1.6 }, { shape: { beat: [[0, 1], [0.375, 0.5], [0.5, 0.7], [0.75, 0.55]], spread: 0.2, drift: 0.6 }, knobs: ['toon', 'helder', 'tempo'] }],
    ['pauk', 'Pauk', 'Een grote trom, ver weg.', 15, 'thump', { toon: 70, helder: 0.15, duur: 1.8, aantal: 2, tempo: 1.5 }, { shape: { drift: 0.35 }, knobs: ['toon', 'aantal', 'duur'] }],
    ['houtblok', 'Houtblok', 'Droge tikken op hout.', 9, 'strike', { toon: 780, helder: 0.4, aantal: 4, tempo: 4, duur: 0.13 }, { shape: { ratios: WOOD, spread: 0.6 }, knobs: ['toon', 'aantal', 'tempo'] }],
    ['regenstok', 'Regenstok', 'Zaadjes die door een buis vallen.', 11, 'ticks', { toon: 3600, dichtheid: 60, duur: 5 }, { shape: { spread: 1, length: [0.006, 0.02], rise: 0.2, fall: 0.6 } }],
  ],
  Stemmen: [
    ['koor', 'Koor', 'Stemmen die samen een akkoord zingen.', 13, 'voice', { toon: 147, klinker: 0.6, duur: 9 }, { shape: { chord: [1, 1.5, 2, 2.52] } }],
    ['engelen', 'Engelen', 'Hoge, ijle stemmen onder het dak.', 15, 'voice', { toon: 587, klinker: 0.6, duur: 9 }, { shape: { chord: [1, 1, 1.26, 1.5, 1.5, 2], breath: 0.12, rise: 0.4, fall: 0.5 } }],
    ['monniken', 'Monniken', 'Laag gezang in een klooster.', 14, 'voice', { toon: 82, klinker: 0.3, duur: 10 }, { shape: { chord: [1, 1.5] } }],
    ['sirene', 'Sirene van zee', 'Een verre, hoge vrouwenstem.', 13, 'voice', { toon: 440, klinker: 0.15, duur: 6 }],
    ['geroezemoes', 'Geroezemoes', 'Een zaal vol mensen, onverstaanbaar.', 8, 'voice', { toon: 135, klinker: 0.5, duur: 10 }, { shape: { talking: true, chord: [0.8, 1, 1.3, 1.7, 1.9], breath: 0.1, rise: 0.2, fall: 0.25 } }],
    ['mompelaar', 'Mompelaar', 'Iemand praat in zichzelf.', 12, 'voice', { toon: 105, klinker: 0.4, duur: 3.5 }, { shape: { talking: true, rise: 0.05, fall: 0.1 } }],
    ['gefluister', 'Gefluister', 'Adem zonder toon.', 11, 'noise', { toon: 3100, smal: 0.25, rollen: 1, duur: 3 }, { shape: { gusts: 9, drift: 0.7, driftRate: 5, rise: 0.1, fall: 0.2 }, knobs: ['toon', 'smal', 'duur'], level: 0.6 }],
    ['spoken', 'Geesten', 'Zuchtende stemmen in de verte.', 13, 'voice', { toon: 260, klinker: 0.1, duur: 6 }, { shape: { chord: [1, 1.06, 1.41], breath: 0.5 } }],
    ['neurien', 'Neuriën', 'Een zacht wijsje zonder woorden.', 14, 'call', { toon: 230, zwaai: 0.03, aantal: 6 }, { shape: { contour: 'arch', length: [0.4, 0.9], pause: [0.02, 0.1], scale: FIVE, tone: [1, 0.45, 0.12, 0.05], vibrato: [5, 0.01], rise: 0.2, fall: 0.3 } }],
  ],
  'Mensen en huis': [
    ['voetstappen', 'Voetstappen', 'Iemand loopt voorbij.', 11, 'thump', { toon: 110, helder: 0.45, duur: 0.18, aantal: 8, tempo: 0.95 }, { shape: { beat: [[0, 1], [0.5, 0.8]] }, knobs: ['helder', 'tempo', 'aantal'] }],
    ['sneeuwstappen', 'Stappen in sneeuw', 'Knerpende passen.', 12, 'ticks', { toon: 2600, dichtheid: 1.7, duur: 5 }, { shape: { noisy: true, length: [0.14, 0.2], spread: 0.3, beat: [[0, 1], [0.06, 0.6]], rise: 0.1, fall: 0.2 } }],
    ['klok', 'Tikkende klok', 'Tik, tak, tik, tak.', 8, 'ticks', { toon: 2300, dichtheid: 1, duur: 8 }, { shape: { beat: [[0, 1], [0.5, 0.6]], length: [0.02, 0.03], spread: 0.15, rise: 0.05, fall: 0.05 } }],
    ['klop', 'Kloppen op de deur', 'Drie keer, en dan stilte.', 20, 'thump', { toon: 190, helder: 0.35, duur: 0.2, aantal: 3, tempo: 3.5 }, { shape: { beat: [[0, 1]] }, knobs: ['toon', 'tempo', 'aantal'] }],
    ['deur', 'Krakende deur', 'Een scharnier zonder olie.', 18, 'buzz', { toon: 340, tempo: 19, diepte: 0.95, duur: 2 }, { shape: { tone: ROUGH, sharp: 4, drift: 0.4, driftRate: 1.4 } }],
    ['dichtslaan', 'Deur slaat dicht', 'Een klap in een ander vertrek.', 24, 'thump', { toon: 75, helder: 0.35, duur: 0.7 }],
    ['vloer', 'Krakende vloer', 'Oud hout onder een voet.', 14, 'buzz', { toon: 150, tempo: 27, diepte: 1, duur: 0.9 }, { shape: { tone: ROUGH, sharp: 6, drift: 0.35, driftRate: 2.5 } }],
    ['kopjes', 'Kopjes en bestek', 'Servies op een tafel.', 7, 'strike', { toon: 2400, helder: 0.55, aantal: 4, tempo: 4, duur: 0.35 }, { shape: { ratios: GLASS, spread: 1.4 }, knobs: ['toon', 'aantal', 'duur'] }],
    ['toetsenbord', 'Toetsenbord', 'Iemand typt een brief.', 8, 'ticks', { toon: 2100, dichtheid: 7, duur: 3.5 }, { shape: { noisy: true, spread: 0.7, length: [0.012, 0.025] } }],
    ['ketel', 'Fluitketel', 'De thee is bijna klaar.', 26, 'buzz', { toon: 2300, tempo: 11, diepte: 0.25, duur: 5 }, { shape: { breath: 0.35, breathAt: 1, rise: 0.6, fall: 0.12, drift: 0.02 } }],
    ['plaat', 'Oude plaat', 'Tikken en ruis uit de groef.', 5, 'ticks', { toon: 3000, dichtheid: 14, duur: 7 }, { shape: { spread: 2.2, length: [0.001, 0.004], rise: 0.1, fall: 0.1 }, level: 0.5 }],
    ['ademen', 'Ademhaling', 'Rustig in en uit.', 7, 'noise', { toon: 900, smal: 0.15, rollen: 0, duur: 3 }, { shape: { drift: 0.4, driftRate: 0.8 } }],
    ['bladzijde', 'Bladzijde', 'Papier dat omslaat.', 13, 'noise', { toon: 4200, smal: 0.05, rollen: 0.8, duur: 0.7 }, { shape: { gusts: 26, rise: 0.4, fall: 0.4 }, knobs: ['toon', 'rollen', 'duur'], level: 0.7 }],
  ],
  'Stad en reizen': [
    ['verkeer', 'Verkeer', 'De stad op afstand.', 8, 'noise', { toon: 240, rollen: 0.5, duur: 11 }, { shape: { filter: 'low', gusts: 0.8, drift: 0.2 }, knobs: ['toon', 'rollen', 'duur'] }],
    ['auto', 'Auto', 'Een auto rijdt voorbij.', 10, 'buzz', { toon: 85, tempo: 26, diepte: 0.2, duur: 6 }, { shape: { tone: HUMMING, breath: 0.65, breathAt: 9, passing: 0.5, drift: 0 } }],
    ['brommer', 'Brommer', 'Veel lawaai voor zo weinig wielen.', 19, 'buzz', { toon: 135, tempo: 45, diepte: 0.6, duur: 5 }, { shape: { tone: ROUGH, passing: 0.6, drift: 0.03 } }],
    ['claxon', 'Claxon', 'Iemand heeft haast.', 20, 'call', { toon: 390, aantal: 2 }, { shape: { contour: 'flat', length: [0.15, 0.5], pause: [0.08, 0.2], tone: ROUGH, rise: 0.05, fall: 0.06 } }],
    ['ambulance', 'Sirene', 'Twee tonen in de verte.', 28, 'call', { toon: 440, aantal: 8 }, { shape: { contour: 'flat', length: [0.5, 0.501], pause: [0.005, 0.006], tune: [0, 5], tone: HOLLOW, rise: 0.04, fall: 0.04 }, level: 0.7 }],
    ['fietsbel', 'Fietsbel', 'Pas op, achter je!', 13, 'strike', { toon: 2100, helder: 0.7, aantal: 5, tempo: 13, duur: 0.8 }, { shape: { ratios: GONG, beat: [[0, 1]] }, knobs: ['toon', 'aantal', 'duur'] }],
    ['tram', 'Trambel', 'Ting ting, daar komt hij.', 18, 'strike', { toon: 1250, helder: 0.6, aantal: 2, tempo: 3, duur: 1.4 }, { shape: { ratios: BELL, beat: [[0, 1]] }, knobs: ['toon', 'aantal', 'duur'] }],
    ['trein', 'Trein over de rails', 'Ta-dam, ta-dam.', 9, 'thump', { toon: 95, helder: 0.5, duur: 0.16, aantal: 24, tempo: 1.4 }, { shape: { beat: [[0, 1], [0.14, 0.8], [0.42, 0.6], [0.56, 0.5]], spread: 0.05 }, knobs: ['toon', 'helder', 'tempo'] }],
    ['stoomfluit', 'Stoomfluit', 'Een lange groet van de locomotief.', 24, 'drone', { toon: 440, zweving: 3, helder: 0.5, duur: 3 }, { shape: { chord: [1, 1.19, 1.41, 1.68], rise: 0.06, fall: 0.2 } }],
    ['scheepshoorn', 'Scheepshoorn', 'Een zware stoot uit de mist.', 24, 'buzz', { toon: 92, tempo: 1, diepte: 0, duur: 4 }, { shape: { tone: ROUGH, drift: 0.004, rise: 0.08, fall: 0.15 }, knobs: ['toon', 'diepte', 'duur'] }],
    ['vliegtuig', 'Vliegtuig', 'Hoog en langzaam over.', 25, 'noise', { toon: 420, smal: 0.1, rollen: 0.25, duur: 14 }, { shape: { gusts: 1.5, darken: 0.6, drift: 0.15 } }],
    ['helikopter', 'Helikopter', 'Wieken die de lucht hakken.', 26, 'buzz', { toon: 62, tempo: 11, diepte: 0.95, duur: 9 }, { shape: { tone: HUMMING, breath: 0.6, breathAt: 7, sharp: 2, passing: 0.15 } }],
    ['hoeven', 'Paardenhoeven', 'Een koets op de keien.', 14, 'strike', { toon: 900, helder: 0.4, aantal: 16, tempo: 1.7, duur: 0.09 }, { shape: { ratios: WOOD, spread: 0.4, beat: [[0, 1], [0.22, 0.6], [0.5, 0.9], [0.72, 0.6]] }, knobs: ['toon', 'aantal', 'tempo'] }],
    ['vuurwerk', 'Vuurwerk', 'Een knal, en nog een.', 13, 'thump', { toon: 65, helder: 0.55, duur: 1.6, aantal: 3, tempo: 1.4 }, { shape: { spread: 0.8 }, knobs: ['helder', 'aantal', 'duur'] }],
    ['spoorbel', 'Overweg', 'De bomen gaan dicht.', 20, 'strike', { toon: 980, helder: 0.55, aantal: 10, tempo: 2, duur: 0.6 }, { shape: { ratios: BELL, beat: [[0, 1], [0.5, 0.85]] }, knobs: ['toon', 'aantal', 'tempo'] }],
  ],
  Machines: [
    ['trafo', 'Transformator', 'De brom van het lichtnet.', 9, 'buzz', { toon: 100, tempo: 2, diepte: 0.1, duur: 9 }, { shape: { tone: [0.6, 1, 0.3, 0.7, 0.2, 0.4, 0.1, 0.25], drift: 0 } }],
    ['ventilator', 'Ventilator', 'Een draaiend blad in een schacht.', 8, 'buzz', { toon: 120, tempo: 7, diepte: 0.45, duur: 9 }, { shape: { tone: HUMMING, breath: 0.75, breathAt: 5, drift: 0.005 } }],
    ['motor', 'Scheepsmotor', 'Diep gestamp onder je voeten.', 8, 'buzz', { toon: 48, tempo: 5, diepte: 0.75, duur: 9 }, { shape: { tone: ROUGH, breath: 0.35, breathAt: 6, sharp: 2, drift: 0.01 } }],
    ['stoom', 'Stoom', 'Druk die ontsnapt.', 12, 'noise', { toon: 5000, smal: 0, rollen: 0.1, duur: 2 }, { shape: { filter: 'high', rise: 0.05, fall: 0.8, drift: 0.1 }, knobs: ['toon', 'rollen', 'duur'], level: 0.6 }],
    ['zuiger', 'Zuigers', 'Een oude machine die puft.', 9, 'ticks', { toon: 700, dichtheid: 2, duur: 7 }, { shape: { noisy: true, length: [0.12, 0.18], spread: 0.1, beat: [[0, 1], [0.5, 0.5]], rise: 0.1, fall: 0.15 } }],
    ['tandwielen', 'Tandwielen', 'Radertjes die in elkaar grijpen.', 8, 'ticks', { toon: 3300, dichtheid: 3, duur: 6 }, { shape: { beat: [[0, 1], [0.25, 0.4], [0.5, 0.7], [0.75, 0.4], [0.875, 0.3]], length: [0.012, 0.03], spread: 0.5, rise: 0.1, fall: 0.15 } }],
    ['boor', 'Boormachine', 'De buren zijn bezig.', 24, 'buzz', { toon: 260, tempo: 38, diepte: 0.45, duur: 4 }, { shape: { tone: ROUGH, breath: 0.35, breathAt: 8, drift: 0.05, rise: 0.08, fall: 0.15 }, level: 0.7 }],
    ['pers', 'Metaalpers', 'Zware dreunen in een fabriek.', 7, 'strike', { toon: 75, helder: 0.75, aantal: 4, tempo: 0.8, duur: 1.4 }, { shape: { ratios: GONG, beat: [[0, 1], [0.15, 0.4]] }, knobs: ['toon', 'aantal', 'tempo'] }],
    ['vonken', 'Vonken', 'Stroom die overspringt.', 9, 'ticks', { toon: 4600, dichtheid: 90, duur: 0.8 }, { shape: { noisy: true, spread: 2, length: [0.001, 0.01], fall: 0.6 } }],
    ['koelkast', 'Koelkast', 'Zacht gezoem in de keuken.', 10, 'buzz', { toon: 50, tempo: 3, diepte: 0.15, duur: 10 }, { shape: { tone: [0.5, 1, 0.3, 0.5, 0.2, 0.25], breath: 0.15, drift: 0 }, level: 0.6 }],
  ],
  'Ruimte en elektronisch': [
    ['sonar', 'Sonar', 'Een ping door het donkere water.', 9, 'signal', { toon: 950, modulatie: 0.02, verhouding: 1, duur: 2.6 }],
    ['laser', 'Laser', 'Pieuw, pieuw.', 12, 'signal', { toon: 2600, modulatie: 0.2, verhouding: 0.5, sprong: -2, duur: 0.3, aantal: 3, tempo: 4 }, { knobs: ['toon', 'sprong', 'aantal'] }],
    ['computer', 'Oude computer', 'Rekent hardop.', 8, 'call', { toon: 900, aantal: 14 }, { shape: { contour: 'flat', length: [0.04, 0.09], pause: [0.005, 0.04], scale: [0, 5, 7, 12, 14, 19, 24], tone: HOLLOW, rise: 0.05, fall: 0.1 } }],
    ['morse', 'Morsecode', 'Een bericht van ver weg.', 13, 'call', { toon: 750, aantal: 12 }, { shape: { contour: 'flat', length: [0.06, 0.2], pause: [0.05, 0.1], rise: 0.05, fall: 0.05 } }],
    ['robot', 'Robot', 'Praat in piepjes en draaien.', 11, 'call', { toon: 1100, zwaai: 0.9, aantal: 9 }, { shape: { length: [0.05, 0.2], pause: [0.01, 0.08], spread: 1, tone: HOLLOW } }],
    ['warp', 'Warpsprong', 'Een schip dat verdwijnt.', 22, 'signal', { toon: 70, modulatie: 0.45, verhouding: 1.01, sprong: 2, duur: 5 }, { shape: { swelling: true }, knobs: ['toon', 'sprong', 'duur'] }],
    ['ufo', 'Ufo', 'Een zwevend, trillend ding.', 14, 'buzz', { toon: 520, tempo: 6, diepte: 0.4, duur: 7 }, { shape: { drift: 0.35, driftRate: 2.4, tone: [1, 0.1, 0.2] } }],
    ['kristal', 'Kristal', 'IJle tonen zonder zwaartekracht.', 10, 'signal', { toon: 1300, modulatie: 0.15, verhouding: 3.5, duur: 3, aantal: 4, tempo: 2 }, { shape: { scale: DREAM } }],
    ['wezen', 'Vreemd wezen', 'Dit komt niet van hier.', 14, 'signal', { toon: 240, modulatie: 0.6, verhouding: 0.27, sprong: 0.8, duur: 1.8, aantal: 2, tempo: 0.8 }, { shape: { swelling: true, spread: 0.6 } }],
    ['radio', 'Radioruis', 'Zoeken tussen twee zenders.', 11, 'noise', { toon: 1900, smal: 0.35, rollen: 0.8, duur: 4 }, { shape: { gusts: 16, drift: 0.9, driftRate: 3 }, level: 0.7 }],
    ['alarm', 'Alarm', 'Er is iets mis met het schip.', 20, 'call', { toon: 620, zwaai: 0.6, aantal: 5 }, { shape: { contour: 'up', length: [0.5, 0.6], pause: [0.15, 0.16], tone: HOLLOW, rise: 0.05, fall: 0.08 }, level: 0.7 }],
    ['leegte', 'Leegte', 'Het zingen van een lege ruimte.', 14, 'signal', { toon: 105, modulatie: 0.25, verhouding: 2.01, duur: 11 }, { shape: { swelling: true }, knobs: ['toon', 'modulatie', 'duur'] }],
    ['data', 'Datastroom', 'Bits die voorbij schieten.', 9, 'ticks', { toon: 5200, dichtheid: 28, duur: 2.5 }, { shape: { spread: 2, length: [0.015, 0.04] }, level: 0.7 }],
    ['theremin', 'Theremin', 'Een spookachtige glijtoon.', 14, 'call', { toon: 620, zwaai: 0.8, aantal: 3 }, { shape: { length: [0.9, 1.8], pause: [0.005, 0.02], vibrato: [6, 0.03], tone: [1, 0.25, 0.08], rise: 0.12, fall: 0.15 } }],
    ['arcade', 'Speelhal', 'Muntje erin, extra leven.', 12, 'call', { toon: 660, aantal: 6 }, { shape: { contour: 'flat', length: [0.07, 0.071], pause: [0.002, 0.003], tune: [0, 4, 7, 12, 16, 19], tone: HOLLOW, rise: 0.03, fall: 0.2 } }],
  ],
};

export const SOUNDS: ScapeSound[] = SOUND_GROUPS.flatMap((group) =>
  ROWS[group].map(([id, name, text, every, family, values, { shape = {}, knobs, level = 1 } = {}]) => {
    const defaults = DEFAULTS[family];
    const base = { ...defaults.base, ...values };
    // A voice that keeps its pitch has nothing to swing.
    const fitting = shape.contour === 'flat' ? ['toon', 'vlot', 'aantal'] : defaults.knobs;
    const own = (knobs ?? fitting).map((k) => {
      const knob = KNOB[k](base[k]);
      return { ...knob, label: defaults.labels?.[k] ?? knob.label };
    });
    return { id, name, text, group, family, shape, level, base, own, every };
  }),
);

const byId = new Map(SOUNDS.map((s) => [s.id, s]));
export const isSound = (id: unknown): id is string => typeof id === 'string' && byId.has(id);
export function soundOf(id: string): ScapeSound {
  const sound = byId.get(id);
  if (!sound) throw new Error(`Onbekend geluid: ${id}`);
  return sound;
}

/** Where a sound sits in the spectrum. Not every sound has a knob for that. */
export const pitchOf = (id: string, values: Values) => values.toon ?? soundOf(id).base.toon;

/** The knobs that every sound has. */
const shared = (every: number): KnobSpec[] => [
  spec('elke', 'Om de', log(0.5, 60), (v) => `± ${seconds(v)}`, every),
  spec('toeval', 'Toeval', unit, percent, 0.4),
  spec('breedte', 'Breedte', unit, percent, 0.7),
  spec('ruimte', 'Ruimte', unit, percent, 0.4),
  spec('effect', 'Effect', unit, percent, 0.5),
  spec('volume', 'Volume', unit, percent, 0.7),
];

const knobs = new Map(SOUNDS.map((s) => [s.id, [...s.own, ...shared(s.every)]]));
/** Three knobs of its own, then the shared ones. */
export const knobsOf = (id: string): KnobSpec[] => knobs.get(id) ?? [];
