/** Rigs to start from. Each one shows something else that a modular synth can do. */
import { tr } from './i18n';
import type { Rig } from './modular';
import { closeGaps } from './modular-channels';
import { CHANNELS, MODULES, MODULE_IDS, TRACKS, octaveUp } from './modular-modules';
import { startOf } from './scape-knobs';

export const EXAMPLE_GROUPS = {
  begin: tr('Stap voor stap'),
  klank: tr('Een klank bouwen'),
  beweging: tr('Laten bewegen'),
  samen: tr('Alles samen|groep'),
};

export interface Example {
  id: string;
  group: keyof typeof EXAMPLE_GROUPS;
  name: string;
  /** What you hear, and why. */
  text: string;
  tip: string;
  rig: Rig;
}

const steps = (text: string) => Array.from(text.replaceAll(' ', ''), (c) => c === 'x');
const EMPTY = '.... .... .... ....';

function build(options: {
  bpm: number;
  tracks: string[];
  notes: number[];
  cables: string[];
  knobs?: Partial<Rig['knobs']>;
  waves?: Rig['waves'];
}): Rig {
  return closeGaps({
    bpm: options.bpm,
    tracks: TRACKS.map((_, t) => steps(options.tracks[t] ?? EMPTY)),
    notes: options.notes,
    notes2: options.notes.map(octaveUp),
    knobs: Object.fromEntries(
      MODULE_IDS.map((m) => [m, { ...startOf(MODULES[m].knobs), ...options.knobs?.[m] }]),
    ) as Rig['knobs'],
    waves: {
      ...Object.fromEntries(
        MODULE_IDS.filter((m) => MODULES[m].wave).map((m) => [m, MODULES[m].wave]),
      ),
      ...options.waves,
    },
    cables: options.cables.map((c) => {
      const [from, to] = c.split(' > ');
      return { from, to };
    }),
    mute: CHANNELS.map(() => false),
    solo: CHANNELS.map(() => false),
    trackMute: TRACKS.map(() => false),
    trackSolo: TRACKS.map(() => false),
  });
}

const KICK = ['seq.1 > kick.tik', 'kick.uit > mix.1'];
const HIHAT = ['seq.3 > hihat.tik', 'hihat.uit > mix.3'];
const DRUM_CABLES = [...KICK, 'seq.2 > snare.tik', 'snare.uit > mix.2', ...HIHAT];
/** Oscillator, filter and VCA in a row, opened by the envelope. */
const NOTE_CABLES = [
  'seq.4 > env.tik',
  'seq.toon > osc.toon',
  'osc.uit > filter.in',
  'filter.uit > vca.in',
  'env.uit > vca.stuur',
  'vca.uit > mix.5',
];
const VOICE_CABLES = [...NOTE_CABLES, 'env.uit > filter.stuur'];

const FOUR = 'x... x... x... x...';
const GROOVE = [FOUR, '.... x... .... x..x', 'x.x. x.x. x.x. xxx.'];
const BASS = 'x..x ..x. x..x ..x.';
// Every note stays until the next tick, so that nothing slides while it fades.
const BASS_LINE = [0, 0, 0, 5, 5, 5, 3, 3, 0, 0, 0, 4, 4, 4, 6, 6];

export const EXAMPLES: Example[] = [
  /* One step at a time */
  {
    id: 'drum',
    group: 'begin',
    name: tr('Eén drum'),
    text: tr('Het kleinste dat werkt: een spoor geeft een trigger, de kick maakt er geluid van en de mixer laat het horen.'),
    tip: tr('Zet stappen bij op spoor 1, of steek de kabel in Snare.'),
    rig: build({ bpm: 120, tracks: [FOUR, EMPTY, EMPTY, EMPTY], notes: BASS_LINE, cables: KICK }),
  },
  {
    id: 'drums',
    group: 'begin',
    name: tr('Drie drums'),
    text: tr('Drie sporen starten elk een eigen drum. Zo ontstaat een ritme uit losse lagen.'),
    tip: tr('Verwissel de kabels van spoor 1 en spoor 3. Het ritme klinkt dan heel anders.'),
    rig: build({ bpm: 104, tracks: [...GROOVE, EMPTY], notes: BASS_LINE, cables: DRUM_CABLES }),
  },
  {
    id: 'dubbel',
    group: 'begin',
    name: tr('Eén spoor, twee klanken'),
    text: tr('Uit een uitgang mogen meer kabels komen. Spoor 1 start de kick en de bel precies tegelijk.'),
    tip: tr('Trek de kabel uit Toon van de bel. De bel blijft dan op één noot hangen.'),
    rig: build({
      bpm: 96,
      tracks: ['x..x ..x. x... x.x.', EMPTY, 'xxxx xxxx xxxx xxxx', EMPTY],
      notes: [5, 5, 5, 7, 7, 7, 8, 8, 6, 6, 6, 6, 9, 9, 7, 7],
      cables: [...KICK, ...HIHAT, 'seq.1 > bel.tik', 'seq.toon > bel.toon', 'bel.uit > mix.4'],
      knobs: { hihat: { toon: 9500, lengte: 0.03 }, bel: { helder: 0.2, lengte: 0.9 } },
    }),
  },
  {
    id: 'kaal',
    group: 'begin',
    name: tr('Een toon zonder einde'),
    text: tr('De oscillator gaat rechtstreeks naar de mixer. De noten wisselen, maar stil wordt het nooit.'),
    tip: tr('Leid de oscillator eerst door de VCA, en stuur die met de envelope. Dan krijg je losse noten.'),
    rig: build({
      bpm: 72,
      tracks: [EMPTY, EMPTY, EMPTY, 'x... x... x... x...'],
      notes: [5, 5, 5, 5, 7, 7, 7, 7, 8, 8, 8, 8, 6, 6, 6, 6],
      cables: ['seq.toon > osc.toon', 'osc.uit > mix.5'],
      knobs: { osc: { stem: 12, beweging: 0 } },
      waves: { osc: 'triangle' },
    }),
  },

  /* Building a sound */
  {
    id: 'bas',
    group: 'klank',
    name: tr('Baslijn'),
    text: tr('De envelope opent bij elke trigger het filter en de VCA. Dat geeft elke noot een begin en een eind.'),
    tip: tr('Trek de kabel uit Sturing van het filter. De noten blijven, maar de aanslag verdwijnt.'),
    rig: build({
      bpm: 112,
      tracks: [EMPTY, EMPTY, EMPTY, BASS],
      notes: BASS_LINE,
      cables: VOICE_CABLES,
    }),
  },
  {
    id: 'acid',
    group: 'klank',
    name: tr('Piepend filter'),
    text: tr('Veel resonantie, een lage cutoff en een korte decay. Het filter fluit bij elke noot, zoals in acid house.'),
    tip: tr('Draai langzaam aan de cutoff terwijl het speelt. Zo bouw je de spanning op.'),
    rig: build({
      bpm: 128,
      tracks: [FOUR, EMPTY, '..x. ..x. ..x. ..x.', 'xxxx x.xx xxxx xx.x'],
      notes: [0, 0, 5, 0, 1, 1, 10, 0, 0, 5, 0, 4, 6, 0, 0, 5],
      cables: [...KICK, ...HIHAT, ...VOICE_CABLES],
      knobs: {
        filter: { cutoff: 210, resonantie: 18, sturing: 0.75 },
        env: { attack: 0.003, decay: 0.19 },
        hihat: { toon: 7500, lengte: 0.14 },
      },
    }),
  },
  {
    id: 'zwellen',
    group: 'klank',
    name: tr('Aanzwellende noten'),
    text: tr('Door een lange attack komt elke noot langzaam op, zoals een strijker. Er is geen harde aanslag meer.'),
    tip: tr('Zet attack op de kortste stand. Dezelfde noten klinken nu als een orgel dat wegsterft.'),
    rig: build({
      bpm: 60,
      tracks: [EMPTY, EMPTY, EMPTY, 'x... .... x... ....'],
      notes: [5, 5, 5, 5, 5, 5, 5, 5, 8, 8, 8, 8, 8, 8, 8, 8],
      cables: VOICE_CABLES,
      knobs: {
        osc: { stem: 12, beweging: 0 },
        filter: { cutoff: 500, resonantie: 2, sturing: 0.4 },
        env: { attack: 0.9, decay: 1.6 },
      },
    }),
  },
  {
    id: 'laser',
    group: 'klank',
    name: tr('Laserstralen'),
    text: tr('De envelope stuurt hier ook de toonhoogte. Elke noot begint hoog en stort omlaag, net als de kick maar dan langzamer.'),
    tip: tr('Maak decay heel kort. Van de laser blijft dan een droge tik over.'),
    rig: build({
      bpm: 136,
      tracks: ['x... .... ..x. ....', '.... x... .... x...', EMPTY, 'x..x ..x. .x.. x...'],
      notes: [5, 5, 5, 8, 8, 8, 6, 6, 6, 10, 10, 10, 7, 7, 7, 7],
      cables: [
        ...DRUM_CABLES.filter((c) => !HIHAT.includes(c)),
        'seq.4 > env.tik',
        'seq.toon > osc.toon',
        'env.uit > osc.stuur',
        'osc.uit > vca.in',
        'env.uit > vca.stuur',
        'vca.uit > mix.5',
      ],
      knobs: {
        osc: { stem: 24, beweging: 1 },
        env: { attack: 0.002, decay: 0.28 },
        mix: { kanaal1: 0.7, kanaal2: 0.6, kanaal3: 0.7, kanaal4: 0.7, kanaal5: 0.5 },
      },
      waves: { osc: 'square' },
    }),
  },

  /* Movement */
  {
    id: 'vibrato',
    group: 'beweging',
    name: tr('Zingende fluit'),
    text: tr('Een snelle LFO beweegt de toonhoogte een klein beetje. Dat is vibrato, zoals een zanger of fluitist het doet.'),
    tip: tr('Draai Beweging van de oscillator verder open. Van vibrato wordt het een sirene.'),
    rig: build({
      bpm: 88,
      tracks: [EMPTY, EMPTY, EMPTY, 'x... x.x. x... ..x.'],
      notes: [5, 5, 5, 5, 7, 7, 8, 8, 10, 10, 10, 10, 10, 10, 8, 8],
      cables: [
        'seq.4 > env.tik',
        'seq.toon > osc.toon',
        'lfo.uit > osc.stuur',
        'osc.uit > vca.in',
        'env.uit > vca.stuur',
        'vca.uit > mix.5',
      ],
      knobs: {
        osc: { stem: 24, beweging: 0.17 },
        env: { attack: 0.07, decay: 1.1 },
        lfo: { snelheid: 5.5 },
      },
      waves: { osc: 'sine' },
    }),
  },
  {
    id: 'zweven',
    group: 'beweging',
    name: tr('Zwevende toon'),
    text: tr('De VCA staat altijd open en een heel trage LFO schuift het filter heen en weer. De bel speelt eroverheen.'),
    tip: tr('Zet de snelheid van de LFO op 6 Hz. Het golven wordt dan trillen.'),
    rig: build({
      bpm: 84,
      tracks: ['x... .... x... ....', EMPTY, EMPTY, '..x. .x.. ..x. x..x'],
      notes: [9, 9, 5, 5, 5, 7, 7, 7, 7, 7, 8, 8, 6, 6, 6, 9],
      cables: [
        ...KICK,
        'seq.4 > bel.tik',
        'seq.toon > bel.toon',
        'bel.uit > mix.4',
        'osc.uit > filter.in',
        'lfo.uit > filter.stuur',
        'filter.uit > vca.in',
        'vca.uit > mix.5',
      ],
      knobs: {
        vca: { open: 0.6 },
        lfo: { snelheid: 0.15 },
        filter: { cutoff: 350, resonantie: 9, sturing: 0.35 },
        bel: { helder: 0.3, lengte: 1.1 },
      },
    }),
  },
  {
    id: 'hakken',
    group: 'beweging',
    name: tr('Ritme zonder stappen'),
    text: tr('Geen enkele stap staat aan. Een blokgolf uit de LFO zet de VCA steeds open en dicht, en dat hoor je als ritme.'),
    tip: tr('Kies een sinus voor de LFO. Het hakken wordt dan een zachte tremolo.'),
    rig: build({
      bpm: 100,
      tracks: [EMPTY, EMPTY, EMPTY, EMPTY],
      notes: [0, 0, 0, 0, 0, 0, 0, 0, 3, 3, 3, 3, 1, 1, 1, 1],
      cables: [
        'seq.toon > osc.toon',
        'osc.uit > filter.in',
        'filter.uit > vca.in',
        'lfo.uit > vca.stuur',
        'vca.uit > mix.5',
      ],
      // One pulse for every step at this tempo.
      knobs: { lfo: { snelheid: 6.67 }, filter: { cutoff: 900, resonantie: 5, sturing: 0 } },
      waves: { lfo: 'square', osc: 'square' },
    }),
  },
  {
    id: 'praten',
    group: 'beweging',
    name: tr('Pratend filter'),
    text: tr('Toonhoogte stuurt hier het filter in plaats van de oscillator. De noot blijft gelijk, maar de klank verspringt per stap.'),
    tip: tr('Teken een andere lijn in de rij Toonhoogte. Hoger is nu helderder.'),
    rig: build({
      bpm: 108,
      tracks: ['x... .... x.x. ....', '.... x... .... x...', EMPTY, 'x.xx x.xx x.xx xxxx'],
      notes: [0, 0, 6, 9, 3, 3, 10, 5, 0, 0, 8, 10, 2, 7, 9, 4],
      cables: [
        ...DRUM_CABLES.filter((c) => !HIHAT.includes(c)),
        'seq.4 > env.tik',
        'seq.toon > filter.stuur',
        'osc.uit > filter.in',
        'filter.uit > vca.in',
        'env.uit > vca.stuur',
        'vca.uit > mix.5',
      ],
      knobs: {
        filter: { cutoff: 420, resonantie: 17, sturing: 1 },
        env: { attack: 0.004, decay: 0.24 },
      },
    }),
  },
  {
    id: 'roffel',
    group: 'beweging',
    name: tr('Snare door het filter'),
    text: tr('Niet alleen een oscillator mag door het filter. Hier gaat een roffel erdoor, en de LFO laat hem open- en dichtgaan.'),
    tip: tr('Steek de hihat in In van het filter, in plaats van de snare.'),
    rig: build({
      bpm: 116,
      tracks: [FOUR, 'xxxx xxxx xxxx xxxx', EMPTY, EMPTY],
      notes: BASS_LINE,
      cables: [
        ...KICK,
        'seq.2 > snare.tik',
        'snare.uit > filter.in',
        'lfo.uit > filter.stuur',
        'filter.uit > mix.2',
      ],
      knobs: {
        snare: { toon: 220, lengte: 0.12 },
        filter: { cutoff: 1100, resonantie: 12, sturing: 0.5 },
        lfo: { snelheid: 0.48 },
        mix: { kanaal1: 0.7, kanaal2: 0.8, kanaal3: 0.7, kanaal4: 0.7, kanaal5: 0.7 },
      },
    }),
  },

  /* Everything together */
  {
    id: 'samen',
    group: 'samen',
    name: tr('Drums en bas'),
    text: tr('Drie sporen voor de drums en één voor de bas. Alle modules behalve de bel en de LFO doen mee.'),
    tip: tr('Druk op Dobbel stappen. De klanken blijven, het ritme en de noten worden nieuw.'),
    rig: build({
      bpm: 112,
      tracks: [...GROOVE, BASS],
      notes: BASS_LINE,
      cables: [...DRUM_CABLES, ...VOICE_CABLES],
    }),
  },
  {
    id: 'gesprek',
    group: 'samen',
    name: tr('Vraag en antwoord'),
    text: tr('De bas en de bel volgen dezelfde rij noten, maar hun triggers staan op andere stappen. Zo wisselen ze elkaar af.'),
    tip: tr('Zet op spoor 2 en spoor 4 dezelfde stappen aan. Dan spelen ze samen.'),
    rig: build({
      bpm: 92,
      tracks: ['x... ..x. x... ....', '.... .... x.x. xx..', '..x. ..x. ..x. ..xx', 'x..x x.x. .... ....'],
      notes: [0, 0, 0, 3, 5, 5, 4, 4, 8, 8, 10, 10, 9, 7, 7, 7],
      cables: [
        ...KICK,
        ...HIHAT,
        'seq.2 > bel.tik',
        'seq.toon > bel.toon',
        'bel.uit > mix.4',
        ...VOICE_CABLES,
      ],
      knobs: {
        bel: { helder: 0.45, lengte: 0.7 },
        filter: { cutoff: 260, resonantie: 5, sturing: 0.45 },
        env: { attack: 0.004, decay: 0.45 },
      },
      waves: { osc: 'square' },
    }),
  },
  {
    id: 'los',
    group: 'samen',
    name: tr('Zelf verbinden'),
    text: tr('De stappen staan klaar, maar er zit geen kabel in. Boven de sequencer lees je steeds wat er nog ontbreekt.'),
    tip: tr('Begin met de kick en maak daarna de baslijn.'),
    rig: build({ bpm: 112, tracks: [...GROOVE, BASS], notes: BASS_LINE, cables: [] }),
  },
];
/** The smallest one that works, so that you can follow everything you see. */
export const START = EXAMPLES.find((e) => e.id === 'drum')!.rig;
