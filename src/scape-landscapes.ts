import type { EffectId } from './scape-effects';
import type { SceneId } from './scape-scenes';
import type { Values } from './scape-sounds';
import { tr } from './i18n';

export const LANDSCAPE_GROUPS = [
  'Natuur',
  'Water en weer',
  'Stad en binnen',
  'Muziek en rust',
  'Spannend',
  'Ruimte en fantasie',
] as const;

/** A sound, or a sound with other values, and possibly an effect on it. */
export type Placed = string | [id: string, values: Values, effect?: EffectId];

/** How chance spreads the sounds: evenly, in waves, or in bursts with silence between. */
export type Flow = 'gelijk' | 'golven' | 'salvo';

export interface Landscape {
  id: string;
  name: string;
  text: string;
  group: (typeof LANDSCAPE_GROUPS)[number];
  sounds: Placed[];
  scene: SceneId;
  flow?: Flow;
  /** Beats per minute that the sounds keep to; without it they come at loose moments. */
  beat?: number;
  /** The reverb, where it differs from usual. */
  room?: Values;
  /** Effects over everything that are on, with the values that differ. */
  effects?: Partial<Record<EffectId, Values>>;
}

type Row = Omit<Landscape, 'group' | 'scene'>;

/**
 * Every landscape has its own sounds, and differs from the others in at least a few of
 * these: how busy, how loud, how high, how dry, how regular. Sounds that come more often
 * than every six seconds form the ground; the rest are events on top of it.
 */
const ROWS: Record<Landscape['group'], Row[]> = {
  Natuur: [
    {
      id: 'bosochtend',
      name: tr('Bos in de ochtend'),
      text: tr('Hoog, helder en licht. Vogels antwoorden elkaar.'),
      flow: 'golven',
      room: { lengte: 1.6, helder: 9000 },
      sounds: [
        ['merel', { elke: 5, volume: 0.8, breedte: 1 }],
        ['nachtegaal', { elke: 7, volume: 0.55, breedte: 1 }],
        ['mus', { elke: 5, volume: 0.45, breedte: 1 }],
        ['vogel', { elke: 7, toon: 3900, volume: 0.6, breedte: 1 }],
        ['koekoek', { elke: 16, volume: 0.45, ruimte: 0.8 }],
        ['specht', { elke: 15, volume: 0.5, ruimte: 0.6 }],
      ],
    },
    {
      id: 'jungle',
      name: tr('Jungle'),
      text: tr('Een muur van insecten en beesten. Nooit stil.'),
      room: { lengte: 2.6, helder: 3500 },
      sounds: [
        ['cicade', { elke: 4, duur: 12, volume: 0.8 }],
        ['sprinkhaan', { elke: 2, duur: 5, volume: 0.6, breedte: 1 }],
        ['boomkikker', { elke: 1.6, volume: 0.6, breedte: 1 }],
        ['tropisch', { elke: 3.5, volume: 0.9, breedte: 1 }],
        ['aap', { elke: 6, volume: 0.9 }],
        ['kikker', { elke: 2.5, volume: 0.7, breedte: 1 }],
        ['grom', { elke: 17, volume: 0.9 }],
      ],
    },
    {
      id: 'poolvlakte',
      name: tr('Poolvlakte'),
      text: tr('Bijna niets. IJle wind, zingend ijs en een wolf ver weg.'),
      flow: 'salvo',
      room: { lengte: 11, helder: 8000 },
      sounds: [
        ['ijs', { elke: 22, volume: 0.6, ruimte: 0.9 }],
        ['wolf', { elke: 40, volume: 0.5, ruimte: 1 }],
        ['fluitwind', { elke: 9, toon: 1700, duur: 14, volume: 0.35, smal: 0.95 }],
        ['sneeuwstappen', { elke: 38, volume: 0.6, ruimte: 0 }],
      ],
    },
    {
      id: 'woestijn',
      name: tr('Karavaan in de woestijn'),
      text: tr('Een trage trom en een luit, met zand dat langs je heen waait.'),
      beat: 72,
      room: { lengte: 1.2, helder: 4000 },
      sounds: [
        ['luit', { elke: 6, volume: 0.9, ruimte: 0.25 }],
        ['handtrom', { elke: 5.5, tempo: 0.6, volume: 0.8, toeval: 0, ruimte: 0.2 }],
        ['zand', { elke: 5, duur: 12, volume: 0.6 }],
        ['koebel', { elke: 5, toon: 420, aantal: 2, volume: 0.35, breedte: 1 }],
      ],
    },
    {
      id: 'vulkaan',
      name: tr('Vulkaan'),
      text: tr('Zwaar, laag en overstuurd. De grond kookt.'),
      flow: 'golven',
      room: { lengte: 7, helder: 900 },
      effects: { vervorming: { drive: 9, toon: 2600, mix: 0.45 } },
      sounds: [
        ['lava', { elke: 1.5, volume: 1, breedte: 0.9 }],
        ['aardbeving', { elke: 5, duur: 14, volume: 1 }],
        ['diepedreun', { elke: 9, volume: 1 }],
        ['vlammen', { elke: 4, duur: 12, volume: 0.8 }],
        ['stenen', { elke: 9, toon: 500, volume: 0.8 }],
      ],
    },
  ],
  'Water en weer': [
    {
      id: 'strand',
      name: tr('Strand'),
      text: tr('Lange golven die komen en gaan. Verder is er alleen lucht.'),
      room: { lengte: 0.6 },
      sounds: [
        ['branding', { elke: 5.5, duur: 13, volume: 1, breedte: 0.6, ruimte: 0.05 }],
        ['meeuw', { elke: 13, volume: 0.5, ruimte: 0.3, breedte: 1 }],
        ['zand', { elke: 9, toon: 9500, volume: 0.35 }],
      ],
    },
    {
      id: 'diepzee',
      name: tr('Diepzee'),
      text: tr('Donker en gedempt, met walvissen die van ver zingen.'),
      room: { lengte: 13, helder: 1100 },
      effects: { filter: { onder: 20, boven: 1100 }, chorus: { snelheid: 0.15, diepte: 1, mix: 0.6 } },
      sounds: [
        ['walvis', { elke: 11, volume: 1, ruimte: 0.9 }],
        ['onderwater', { elke: 5, duur: 16, volume: 0.8 }],
        ['sonar', { elke: 12, toon: 620, volume: 0.7, ruimte: 0.9 }],
        ['bubbels', { elke: 8, volume: 0.5 }],
      ],
    },
    {
      id: 'druipgrot',
      name: tr('Druipgrot'),
      text: tr('Losse druppels in een enorme, natte echo.'),
      flow: 'salvo',
      room: { lengte: 9, helder: 7000, sterkte: 1.5 },
      effects: { echo: { tijd: 0.7, herhaling: 0.6, mix: 0.6 } },
      sounds: [
        ['druppels', { elke: 5, aantal: 1, volume: 0.9, breedte: 1, toeval: 0.9, ruimte: 0.8 }],
        ['vleermuis', { elke: 24, volume: 0.45 }],
        ['stenen', { elke: 30, volume: 0.5, duur: 1.5, ruimte: 0.8 }],
      ],
    },
    {
      id: 'onweer',
      name: tr('Storm op zee'),
      text: tr('Het hardste landschap. Slagregen, wind en donder recht boven je.'),
      flow: 'golven',
      room: { lengte: 4, helder: 3000 },
      sounds: [
        ['donderslag', { elke: 8, volume: 1, breedte: 1 }],
        ['storm', { elke: 3.5, duur: 12, volume: 1, breedte: 1 }],
        ['regen', { elke: 3, duur: 12, dichtheid: 200, volume: 0.9 }],
        ['stroomversnelling', { elke: 5, toon: 800, volume: 0.9 }],
        ['gerommel', { elke: 9, volume: 1 }],
      ],
    },
    {
      id: 'regenraam',
      name: tr('Regen op het raam'),
      text: tr('Klein en dichtbij: tikken op het glas en een kat op schoot.'),
      room: { lengte: 0.4, helder: 2500 },
      sounds: [
        ['tentregen', { elke: 3, toon: 1700, dichtheid: 22, volume: 0.6, ruimte: 0.05 }],
        ['spinnen', { elke: 5.5, volume: 0.75, breedte: 0, ruimte: 0 }],
        ['bladzijde', { elke: 14, volume: 0.6, ruimte: 0.1 }],
        ['ketel', { elke: 45, volume: 0.35 }],
      ],
    },
    {
      id: 'kampvuur',
      name: tr('Kampvuur'),
      text: tr('Warm geknisper vlak voor je, met een gitaar ernaast.'),
      room: { lengte: 0.8, helder: 3000 },
      sounds: [
        ['geknisper', { elke: 2.2, duur: 6, volume: 0.8, ruimte: 0 }],
        ['gitaar', { elke: 7, volume: 0.9, breedte: 0.2, ruimte: 0.3 }],
        ['knap', { elke: 5, volume: 0.8, ruimte: 0 }],
        ['krekel', { elke: 4, duur: 8, volume: 0.3, breedte: 1 }],
        ['neurien', { elke: 24, volume: 0.5 }],
      ],
    },
  ],
  'Stad en binnen': [
    {
      id: 'stad',
      name: tr('Drukke stad'),
      text: tr('Alles tegelijk: claxons, trams, sirenes en haast.'),
      room: { lengte: 1, helder: 5000 },
      sounds: [
        ['claxon', { elke: 5, volume: 0.8, breedte: 1 }],
        ['verkeer', { elke: 4, duur: 14, volume: 1 }],
        ['auto', { elke: 3.5, duur: 4, volume: 0.9, breedte: 1 }],
        ['brommer', { elke: 9, volume: 0.8, breedte: 1 }],
        ['tram', { elke: 9, volume: 0.7 }],
        ['ambulance', { elke: 20, volume: 0.7 }],
        ['fietsbel', { elke: 7, volume: 0.6, breedte: 1 }],
      ],
    },
    {
      id: 'nachttrein',
      name: tr('Nachttrein'),
      text: tr('De vaste cadans van de rails, uur na uur.'),
      beat: 84,
      room: { lengte: 0.7, helder: 1500 },
      sounds: [
        ['trein', { elke: 3, tempo: 1.4, volume: 1, toeval: 0, breedte: 0, ruimte: 0.1 }],
        ['stoomfluit', { elke: 26, volume: 0.5, ruimte: 1 }],
        ['spoorbel', { elke: 28, volume: 0.45, breedte: 1 }],
        ['vloer', { elke: 11, volume: 0.5 }],
      ],
    },
    {
      id: 'cafe',
      name: tr('Koffiehuis'),
      text: tr('Een zaal vol stemmen, met een lopende bas.'),
      beat: 104,
      room: { lengte: 0.7, helder: 4500 },
      sounds: [
        ['geroezemoes', { elke: 4, duur: 14, volume: 0.85, breedte: 0.9 }],
        ['contrabas', { elke: 1.15, aantal: 1, volume: 0.85, breedte: 0, ruimte: 0.1 }],
        ['kopjes', { elke: 3.5, volume: 0.55, breedte: 1 }],
        ['stoom', { elke: 15, volume: 0.45 }],
      ],
    },
    {
      id: 'fabriek',
      name: tr('Fabriek'),
      text: tr('Een harde, metalen machine die in de maat stampt.'),
      beat: 120,
      room: { lengte: 2.2, helder: 6000 },
      effects: { vervorming: { drive: 16, toon: 6000, mix: 0.45 } },
      sounds: [
        ['pers', { elke: 2, aantal: 1, volume: 1, toeval: 0, breedte: 0 }],
        ['tandwielen', { elke: 4, dichtheid: 4, duur: 6, volume: 0.7, toeval: 0 }],
        ['zuiger', { elke: 5, dichtheid: 2, volume: 0.8, toeval: 0 }],
        ['ketting', { elke: 4, tempo: 16, volume: 0.6, breedte: 1 }],
        ['pijp', { elke: 3, volume: 0.7, breedte: 1 }],
        ['boor', { elke: 15, volume: 0.6 }],
      ],
    },
  ],
  'Muziek en rust': [
    {
      id: 'zen',
      name: tr('Zentuin'),
      text: tr('Eén toon, en dan een lange stilte.'),
      flow: 'salvo',
      room: { lengte: 4.5, helder: 5000 },
      sounds: [
        ['koto', { elke: 13, aantal: 2, volume: 0.8 }],
        ['bamboefluit', { elke: 26, aantal: 3, volume: 0.6, ruimte: 0.7 }],
        ['houtblok', { elke: 20, aantal: 2, toon: 520, volume: 0.6 }],
      ],
    },
    {
      id: 'slaap',
      name: tr('Boven de wolken'),
      text: tr('Alleen lange, warme akkoorden. Niets begint of stopt hoorbaar.'),
      room: { lengte: 14, helder: 2500 },
      sounds: [
        ['dageraad', { elke: 5.5, duur: 18, volume: 0.9, toeval: 0, ruimte: 0.8 }],
        ['klankschaal', { elke: 14, toon: 262, volume: 0.4, toeval: 0, ruimte: 1 }],
        ['ademen', { elke: 5.8, duur: 5, volume: 0.35, toeval: 0.1 }],
      ],
    },
    {
      id: 'kathedraal',
      name: tr('Kathedraal'),
      text: tr('Koor en orgel onder een gewelf, met engelenstemmen er hoog boven.'),
      room: { lengte: 13, helder: 5000, sterkte: 1.5 },
      sounds: [
        ['koor', { elke: 8, duur: 12, volume: 0.9, toeval: 0, ruimte: 0.9 }],
        ['engelen', { elke: 11, volume: 0.65, toeval: 0, breedte: 1, ruimte: 1 }],
        ['orgel', { elke: 12, volume: 0.8, toeval: 0, ruimte: 0.8 }],
        ['monniken', { elke: 12, toon: 73.5, volume: 0.8, toeval: 0, ruimte: 0.9 }],
        ['kerkklok', { elke: 24, toon: 147, volume: 0.7, toeval: 0, ruimte: 1 }],
      ],
    },
    {
      id: 'tropenritme',
      name: tr('Tropisch ritme'),
      text: tr('Marimba, trom en hout spelen samen, elke keer anders.'),
      beat: 116,
      room: { lengte: 0.9, helder: 7000 },
      sounds: [
        ['marimba', { elke: 0.5, aantal: 1, volume: 0.9, toeval: 0, breedte: 0.4, ruimte: 0.2 }],
        ['kalimba', { elke: 0.8, toon: 523, aantal: 1, volume: 0.7, toeval: 0, breedte: 0.8 }],
        ['handtrom', { elke: 4, tempo: 0.97, volume: 1, toeval: 0, breedte: 0.1, ruimte: 0.1 }],
        ['houtblok', { elke: 0.9, aantal: 1, volume: 0.6, breedte: 1, ruimte: 0.1 }],
        ['panfluit', { elke: 9, toon: 523, volume: 0.6, toeval: 0 }],
      ],
    },
    {
      id: 'lofi',
      name: tr('Lo-fi avond'),
      text: tr('Een versleten plaat met trage tonen.'),
      beat: 72,
      room: { lengte: 1.8, helder: 2200 },
      effects: {
        lofi: { trappen: 14, toon: 2600, mix: 0.7 },
        tremolo: { snelheid: 0.5, zwaaien: 0.2, mix: 0.3 },
      },
      sounds: [
        ['plaat', { elke: 3, duur: 12, volume: 0.8, breedte: 0.2, ruimte: 0 }],
        ['speeldoos', { elke: 1.7, aantal: 1, toon: 524, volume: 0.8, toeval: 0, breedte: 0.4 }],
        ['schemer', { elke: 5.5, toon: 131, duur: 9, volume: 0.7, toeval: 0 }],
        ['hartslag', { elke: 5, tempo: 1.2, volume: 0.7, toeval: 0, breedte: 0, ruimte: 0 }],
      ],
    },
  ],
  Spannend: [
    {
      id: 'spookhuis',
      name: tr('Spookhuis'),
      text: tr('Lang niets. En dan alles tegelijk.'),
      flow: 'salvo',
      room: { lengte: 5, helder: 3500 },
      sounds: [
        ['deur', { elke: 15, volume: 0.9, breedte: 1 }],
        ['dichtslaan', { elke: 19, volume: 1, breedte: 1, ruimte: 0.7 }],
        ['spoken', { elke: 15, volume: 0.8, ruimte: 0.9 }],
        ['gefluister', { elke: 13, volume: 0.7, breedte: 1, ruimte: 0.1 }],
        ['scherven', { elke: 34, volume: 0.7 }],
        ['speeldoos', { elke: 26, toon: 880, volume: 0.45, ruimte: 0.8 }, 'tremolo'],
      ],
    },
    {
      id: 'achtervolging',
      name: tr('Achtervolging'),
      text: tr('Je hart bonst, je rent, en iets komt dichterbij.'),
      beat: 144,
      room: { lengte: 0.5, helder: 2000 },
      sounds: [
        ['hartslag', { elke: 2.6, tempo: 2.4, volume: 1, toeval: 0, breedte: 0, ruimte: 0 }],
        ['voetstappen', { elke: 2.4, tempo: 2.4, volume: 0.8, toeval: 0.1, breedte: 0.2, ruimte: 0.1 }],
        ['onrust', { elke: 5, volume: 0.9, zweving: 5 }],
        ['takkraak', { elke: 4, volume: 0.7, breedte: 1 }],
        ['hond', { elke: 8, toon: 220, volume: 0.9, breedte: 1 }],
      ],
    },
  ],
  'Ruimte en fantasie': [
    {
      id: 'ruimteschip',
      name: tr('Ruimteschip'),
      text: tr('Droog gezoem, piepjes en rekenwerk op de brug.'),
      room: { lengte: 0.4, helder: 9000 },
      sounds: [
        ['computer', { elke: 2.2, volume: 0.6, breedte: 1, ruimte: 0.1 }],
        ['trafo', { elke: 5, duur: 14, volume: 0.9, breedte: 0, ruimte: 0 }],
        ['data', { elke: 3, volume: 0.5, breedte: 1, ruimte: 0.1 }],
        ['robot', { elke: 8, volume: 0.6 }],
        ['alarm', { elke: 28, volume: 0.6 }],
      ],
    },
    {
      id: 'heelal',
      name: tr('Leeg heelal'),
      text: tr('Een eindeloze leegte met heel af en toe een kristal.'),
      room: { lengte: 14, helder: 12000, sterkte: 1.8 },
      sounds: [
        ['leegte', { elke: 9, duur: 18, toon: 62, volume: 0.7, ruimte: 0.6 }],
        ['kristal', { elke: 14, volume: 0.5, ruimte: 1, breedte: 1 }, 'echo'],
        ['warp', { elke: 40, volume: 0.5, ruimte: 1 }],
      ],
    },
    {
      id: 'planeet',
      name: tr('Vreemde planeet'),
      text: tr('Glibberige, glijdende wezens. Niets klinkt aards.'),
      flow: 'golven',
      room: { lengte: 3, helder: 6000 },
      effects: { phaser: { snelheid: 0.4, diepte: 1, mix: 0.65 } },
      sounds: [
        ['wezen', { elke: 5, volume: 0.9, breedte: 1, toeval: 0.9 }],
        ['ufo', { elke: 7, volume: 0.6 }],
        ['theremin', { elke: 10, volume: 0.7 }],
        ['krekel', { elke: 5, toon: 2100, volume: 0.6 }, 'robot'],
        ['klotsen', { elke: 5, volume: 0.7, breedte: 1 }, 'robot'],
      ],
    },
    {
      id: 'arcadehal',
      name: tr('Speelhal'),
      text: tr('Snelle, hoekige piepjes uit een oude spelcomputer.'),
      beat: 150,
      room: { lengte: 0.3 },
      effects: { lofi: { trappen: 4, toon: 9000, mix: 0.9 } },
      sounds: [
        ['arcade', { elke: 2, volume: 0.8, vlot: 1.4, toeval: 0.3, breedte: 0.8, ruimte: 0 }],
        ['laser', { elke: 1.8, volume: 0.7, breedte: 1, ruimte: 0 }],
        ['robot', { elke: 3, volume: 0.6, breedte: 1, ruimte: 0 }],
        ['vuurwerk', { elke: 5, aantal: 1, duur: 0.6, volume: 0.8, ruimte: 0 }],
      ],
    },
    {
      id: 'glitch',
      name: tr('Kapotte uitzending'),
      text: tr('Ruis, morse en stemmen die net niet doorkomen.'),
      flow: 'salvo',
      room: { lengte: 0.3 },
      effects: {
        filter: { onder: 600, boven: 3200, mix: 1 },
        vervorming: { drive: 30, toon: 4000, mix: 0.7 },
      },
      sounds: [
        ['radio', { elke: 2, duur: 5, volume: 0.7, breedte: 0.3, ruimte: 0 }],
        ['morse', { elke: 9, volume: 0.7, breedte: 0, ruimte: 0 }],
        ['mompelaar', { elke: 10, volume: 1, breedte: 0, ruimte: 0 }, 'robot'],
        ['vonken', { elke: 9, volume: 0.8, breedte: 1, ruimte: 0 }],
      ],
    },
    {
      id: 'elfenbos',
      name: tr('Elfenbos'),
      text: tr('Harp en kleine belletjes die om je heen dwarrelen.'),
      room: { lengte: 7, helder: 14000 },
      effects: { chorus: { mix: 0.5 }, echo: { tijd: 0.36, herhaling: 0.5, mix: 0.35 } },
      sounds: [
        ['harp', { elke: 4, volume: 0.8, toeval: 0, breedte: 1, ruimte: 0.6 }],
        ['klokjes', { elke: 5, toon: 2093, volume: 0.45, toeval: 0, breedte: 1 }],
        ['glinster', { elke: 4, volume: 0.6, breedte: 1, ruimte: 0.6 }],
        ['sirene', { elke: 13, toon: 523, volume: 0.5, toeval: 0, ruimte: 0.9 }],
      ],
    },
    {
      id: 'spectrum',
      name: tr('Van laag naar hoog'),
      text: tr('Acht klanken, verdeeld over het hele spectrum.'),
      sounds: ['dreun', 'gerommel', 'gong', 'wind', 'druppels', 'vogel', 'geknisper', 'glinster'],
    },
  ],
};

export const LANDSCAPES: Landscape[] = LANDSCAPE_GROUPS.flatMap((group) =>
  // Each has a picture of its own, by the same name.
  ROWS[group].map((row) => ({ ...row, group, scene: row.id as SceneId })),
);

/** Landscapes that no longer exist. If you changed one, it lives on as your own. */
export const RETIRED: Record<string, string> = {
  zomeravond: tr('Zomeravond'),
  moeras: tr('Moeras'),
  savanne: tr('Savanne'),
  alm: tr('Alpenweide'),
  boerderij: tr('Boerderij'),
  haven: tr('Haven in de mist'),
  beekdal: tr('Beekdal'),
  watervalkloof: tr('Waterval'),
  onderzeeer: tr('Onderzeeër'),
  tent: tr('In een tent'),
  sneeuwstorm: tr('Sneeuwstorm'),
  stadsnacht: tr('Stad bij nacht'),
  station: tr('Stoomstation'),
  markt: tr('Marktplein'),
  middeleeuwen: tr('Oud dorp'),
  oudnieuw: tr('Oud en nieuw'),
  huiskamer: tr('Huiskamer'),
  werkkamer: tr('Werkkamer'),
  klooster: tr('Klooster'),
  klokkenmaker: tr('Klokkenmaker'),
  windgongtuin: tr('Klokkentuin'),
  dromen: tr('Droomakkoord'),
  kerkhof: tr('Kerkhof om middernacht'),
  kerker: tr('Kerker'),
  heksenbos: tr('Heksenbos'),
  verlaten: tr('Verlaten fabriek'),
  ruimtegevecht: tr('Ruimtegevecht'),
  tijdmachine: tr('Tijdmachine'),
};
