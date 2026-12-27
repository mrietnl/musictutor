import { envelope, sample, transistorPair } from './signals';
import {
  GLYPHS,
  type Text,
  block,
  control,
  currentSource,
  glow,
  ground,
  joint,
  label,
  meter,
  part,
  reading,
  standingResistor,
  supply,
  terminal,
  wire,
} from './symbols';
import { LIVE_SECONDS } from './live';
import {
  GROUND,
  type Page,
  type Picture,
  SUPPLY,
  type Topic,
  dial,
  envelopeDials,
  format,
  onVolume,
  slowly,
} from './topic';
import { tr } from './i18n';

const PARTS: Record<string, Text> = {
  voeding: SUPPLY,
  aarde: GROUND,
  ingang: {
    title: tr('Ingang'),
    text: tr('Hier komt de klank uit het filter binnen.'),
    tryThis: tr('De dunne lijn in de grafiek is deze spanning.'),
  },
  uitgang: {
    title: tr('Uitgang'),
    text: tr('Dezelfde golf als aan de ingang, maar groter of kleiner. Dit gaat naar je luidspreker.'),
    tryThis: tr('De dikke lijn in de grafiek is deze spanning.'),
  },
  potmeter: {
    title: tr('Potmeter'),
    text: tr('Een lange weerstand met een schuifcontact. Bovenaan staat de hele spanning, onderaan niets. Het contact pikt een punt daartussen op. Zo werkt de volumeknop op bijna elk oud apparaat.'),
    tryThis: tr('Draai aan Volume en kijk hoe het contact langs de weerstand schuift.'),
  },
  transistor: {
    title: tr('Transistor'),
    text: tr('Een kraan voor stroom: een kleine spanning op de zijkant bepaalt hoeveel er van boven naar beneden loopt. Hier staan er twee naast elkaar, die samen één stroom moeten verdelen. Je geluid duwt de verdeling heen en weer.'),
    tryThis:
      tr('Zie het als een wip. Het geluid laat hem kantelen, de regelstroom bepaalt hoe groot hij is.'),
  },
  weerstand: {
    title: tr('Weerstand'),
    text: tr('Maakt van de stroom door de transistor weer een spanning. Meer stroom geeft meer spanningsverschil, en dus een luidere golf.'),
    tryThis: tr('De uitgang zit direct onder de rechter weerstand.'),
  },
  stroombron: {
    title: tr('Regelstroom'),
    text: tr('Alle stroom door de twee transistors komt hier samen. Knijp je deze af, dan valt er weinig te verdelen en wordt de golf klein. Bij nul is het stil.'),
    tryThis: tr('De balk laat zien hoeveel stroom er mag lopen.'),
  },
  toets: {
    title: tr('Toets'),
    text: tr('Je toets stuurt de VCA niet zelf, maar start en stopt de envelope. Die bepaalt daarna hoe snel de VCA opengaat, hoe ver hij openblijft en hoe hij sluit.'),
    tryThis: tr('Bij Envelope zie je wat er in het middelste blokje gebeurt.'),
  },
  envelope: {
    title: tr('De envelope'),
    text: tr('De spanning uit de envelope neemt de plaats van je hand in. Elke noot gaat zo vanzelf open en dicht. Wat hij doet, stel je in met de vier knoppen.'),
    tryThis: tr('Zet Attack hoog. De golf aan de uitgang groeit dan langzaam.'),
  },
};

/** The slider at the top; it moves down from here. */
const TOP = 56;
const TRAVEL = 44;
const pot = [
  terminal('ingang', 14, 40),
  label(14, 22, tr('in')),
  wire('M18 40H80V52M80 104V122'),
  part(
    'potmeter',
    [60, 46, 48, 64],
    `<rect class="body" x="74" y="52" width="12" height="52"/>
     <g data-shift="contact"><path class="wire" d="M89 ${TOP}H124"/><path class="joint" d="M87 ${TOP}L95 ${TOP - 4}V${TOP + 4}Z"/></g>`,
  ),
  ground(80, 122),
  `<path class="wire" data-link="contact" data-from="${TOP}" data-x="124" data-to="78"/>`,
  wire('M124 78H172'),
  terminal('uitgang', 176, 78),
  label(176, 60, tr('uit')),
].join('');

const pair = [
  supply(130, 26),
  wire(
    'M130 26H90V34M130 26H170V34M90 66V80L80 85M170 66V80L180 85M80 99L90 105V120H170V105L180 99',
  ),
  wire('M18 92H78M182 92H206V104M130 120V126M130 158V164M170 72H232'),
  standingResistor(90, 34),
  standingResistor(170, 34),
  part(
    'transistor',
    [66, 78, 32, 30],
    '<path class="plate" d="M79 82V102"/><path class="joint" d="M90 105L82.500 103.500L85.500 98.500Z"/>',
  ),
  part(
    'transistor',
    [162, 78, 32, 30],
    '<path class="plate" d="M181 82V102"/><path class="joint" d="M170 105L177.500 103.500L174.500 98.500Z"/>',
  ),
  ground(206, 104),
  joint(130, 120),
  joint(170, 72),
  currentSource(130, 126),
  meter(152, 126, 0),
  ground(130, 164),
  terminal('ingang', 14, 92),
  label(14, 74, tr('in')),
  terminal('uitgang', 236, 72),
  label(236, 54, tr('uit')),
].join('');
const byHand = pair + reading(108, 147, 'stroom', 'end');
const byEnvelope =
  pair +
  block('toets', -34, 142, GLYPHS.toets) +
  block('envelope', 40, 142, GLYPHS.envelope) +
  glow(1, control('M10 142H32', 40, 142, 'rechts')) +
  glow(0, control('M84 142H110', 118, 142, 'rechts')) +
  reading(168, 147, 'vca', 'start');

/** Amperes through the pair with the knob fully open. */
const FULL = 1e-3;
/** The A below middle C, and the time it takes for four turns. */
const TONE = 220;
const SECONDS = 4 / TONE;

export function vcaTopic(page: Page): Topic {
  const { update } = page;
  const volume = dial({
    label: tr('Volume'),
    help: tr('Hoe ver de VCA openstaat. Op nul komt er niets door.'),
    of: 'schakeling',
    range: { min: 0, max: 1 },
    start: 0.5,
    format: format.percent,
    update,
  });
  const current = dial({
    label: tr('Regelstroom'),
    help: tr('Hoeveel stroom de versterking regelt. Meer stroom geeft een harder geluid.'),
    of: 'schakeling',
    range: { min: 0, max: 1 },
    start: 0.5,
    format: (v) => format.amperes(v * FULL),
    update,
  });
  const env = envelopeDials(
    'VCA',
    { attack: 0.15, decay: 0.3, sustain: 0.7, release: 0.6 },
    update,
  );
  const wave = (turns: number) => Math.sin(2 * Math.PI * turns);

  return {
    id: 'vca',
    name: 'VCA',
    steps: [
      {
        id: 'hand',
        name: tr('Met de hand'),
        title: tr('Volume is een deel van de spanning doorgeven'),
        text: tr('Een gewone volumeknop schuift een contact langs een weerstand. Hoog geeft alles door, laag bijna niets. Dat werkt prima, maar je hebt er een hand voor nodig. Voor elke noot opnieuw open- en dichtdraaien lukt je nooit.'),
        tryThis: tr('Draai aan Volume. De vorm van de golf blijft gelijk, alleen de hoogte verandert.'),
        drawing: pot,
        viewBox: '0 4 194 134',
      },
      {
        id: 'stroom',
        name: tr('Met een stroom'),
        title: tr('Een volumeknop zonder hand'),
        text: tr('VCA betekent: versterker die je met een spanning regelt. Twee transistors verdelen samen één stroom, en je geluid duwt die verdeling heen en weer. Is de stroom groot, dan is de golf aan de uitgang groot. De stroom is dus de volumeknop, en een stroom kun je door een andere schakeling laten regelen.'),
        tryThis:
          tr('Draai de regelstroom naar nul. Er komt nog steeds geluid in, maar niets meer uit.'),
        drawing: byHand,
        viewBox: '0 4 254 176',
      },
      {
        id: 'envelope',
        name: tr('Met de envelope'),
        title: tr('De envelope draait aan de knop'),
        text: tr('Verbind de envelope met de regelstroom, en elke noot krijgt vanzelf een begin en een einde. Zonder VCA zou een analoge synth altijd doorklinken, want de oscillator stopt nooit.'),
        tryThis:
          tr('Houd een toets vast en laat los. Zie hoe de regelstroom de golf groot en klein maakt.'),
        drawing: byEnvelope,
        viewBox: '-42 4 296 176',
      },
    ],
    parts: PARTS,
    controls: [
      { element: volume.element, place: 'klank', steps: ['hand'] },
      { element: current.element, place: 'klank', steps: ['stroom'] },
      ...[env.attack, env.decay, env.sustain, env.release].map(
        ({ element }): Topic['controls'][number] => ({
          element,
          place: 'klank',
          steps: ['envelope'],
        }),
      ),
    ],
    follows: (step) => (step === 'envelope' ? 'tijd' : 'toon'),
    picture(step, live): Picture {
      if (step === 'envelope' && live)
        return {
          lines: [
            { values: live.key, kind: 'in' },
            { values: live.level, kind: 'grens' },
            { values: live.wave.map((v, p) => v * live.level[p]), kind: 'uit' },
          ],
          signals: [live.level, live.gate],
          seconds: LIVE_SECONDS,
          playSeconds: LIVE_SECONDS,
          caption: tr('Jij speelt: de dunne lijn is je toets, de stippellijn de envelope en de dikke het geluid'),
          readings: { vca: live.doing },
        };
      if (step === 'envelope') {
        const { seconds, letGo, level } = envelope(env.times);
        // Far fewer turns than a real tone has, or you would only see a solid block.
        const input = sample((x) => wave(x * 40));
        const drive = sample((x) => level(x * seconds));
        return {
          lines: [
            { values: drive, kind: 'grens' },
            { values: input.map((v, p) => transistorPair(v, drive[p])), kind: 'uit' },
          ],
          signals: [drive, sample((x) => (x * seconds < letGo ? 1 : 0))],
          seconds,
          playSeconds: Math.max(4, seconds),
          caption: tr('Voorbeeld: de stippellijn is de envelope, de dikke lijn komt eruit'),
        };
      }
      const open = step === 'hand' ? volume.value : current.value;
      const turns = SECONDS * (live?.frequency ?? TONE);
      const input = sample((x) => wave(x * turns));
      return {
        lines: [
          { values: input, kind: 'in' },
          {
            values: input.map((v) => (step === 'hand' ? v * open : transistorPair(v, open))),
            kind: 'uit',
          },
        ],
        signals: [sample(() => open)],
        seconds: SECONDS,
        playSeconds: slowly(turns),
        caption: tr('De dunne lijn gaat erin, de dikke komt eruit'),
        readings: { stroom: format.amperes(current.value * FULL) },
        shifts: { contact: (1 - volume.value) * TRAVEL },
      };
    },
    experiment: (step) => ({
      patch: (own) => {
        if (step === 'envelope') return onVolume(own, env.times);
        const open = step === 'hand' ? volume.value : current.value;
        // The engine squares the volume, and the picture does not.
        return { ...own, volume: own.volume * Math.sqrt(open) };
      },
    }),
    heard: (step) =>
      step === 'envelope'
        ? tr('Wat je hoort is je eigen klank met deze envelope op het volume. Het schema volgt je laatste toets, op ware snelheid. De golf is veel trager getekend dan de toon.')
        : tr('Wat je hoort is je eigen klank door deze volumeregeling, en het plaatje toont de toon van je toets. De envelope van je klank blijft gewoon werken, anders zou de noot nooit ophouden.'),
    screen: 'golf',
  };
}
