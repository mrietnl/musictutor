import { envelope, sample, transistorPair } from './signals';
import {
  GLYPHS,
  type Text,
  block,
  currentSource,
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
import { GROUND, type Page, SUPPLY, type Topic, dial, format } from './topic';

const PARTS: Record<string, Text> = {
  voeding: SUPPLY,
  aarde: GROUND,
  ingang: {
    title: 'Ingang',
    text: 'Hier komt de klank uit het filter binnen.',
    tryThis: 'De grijze lijn in de grafiek is deze spanning.',
  },
  uitgang: {
    title: 'Uitgang',
    text: 'Dezelfde golf als aan de ingang, maar groter of kleiner. Dit gaat naar je luidspreker.',
    tryThis: 'De blauwe lijn in de grafiek is deze spanning.',
  },
  potmeter: {
    title: 'Potmeter',
    text: 'Een lange weerstand met een schuifcontact. Bovenaan staat de hele spanning, onderaan niets. Het contact pikt een punt daartussen op. Zo werkt de volumeknop op bijna elk oud apparaat.',
    tryThis: 'Draai aan Volume en kijk hoe het contact langs de weerstand schuift.',
  },
  transistor: {
    title: 'Transistor',
    text: 'Een kraan voor stroom: een kleine spanning op de zijkant bepaalt hoeveel er van boven naar beneden loopt. Hier staan er twee naast elkaar, die samen één stroom moeten verdelen. Je geluid duwt de verdeling heen en weer.',
    tryThis:
      'Zie het als een wip. Het geluid laat hem kantelen, de regelstroom bepaalt hoe groot hij is.',
  },
  weerstand: {
    title: 'Weerstand',
    text: 'Maakt van de stroom door de transistor weer een spanning. Meer stroom geeft meer spanningsverschil, en dus een luidere golf.',
    tryThis: 'De uitgang zit direct onder de rechter weerstand.',
  },
  stroombron: {
    title: 'Regelstroom',
    text: 'Alle stroom door de twee transistors komt hier samen. Knijp je deze af, dan valt er weinig te verdelen en wordt de golf klein. Bij nul is het stil.',
    tryThis: 'De blauwe balk laat zien hoeveel stroom er mag lopen.',
  },
  envelope: {
    title: 'De envelope',
    text: 'De spanning uit de envelope neemt de plaats van je hand in. Elke noot gaat zo vanzelf open en dicht. In het plaatje zie je de volume-envelope van je eigen klank.',
    tryThis: 'Verander de volume-envelope bij Synthesizer en kom hier terug.',
  },
};

/** The slider at the top; it moves down from here. */
const TOP = 56;
const TRAVEL = 44;
const pot = [
  terminal('ingang', 14, 40),
  label(14, 22, 'in'),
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
  label(176, 60, 'uit'),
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
  label(14, 74, 'in'),
  terminal('uitgang', 236, 72),
  label(236, 54, 'uit'),
].join('');
const byHand = pair + reading(108, 147, 'stroom', 'end');
const byEnvelope =
  pair + block('envelope', 40, 142, GLYPHS.envelope) + wire('M84 142H118', 'signal');

/** Amperes through the pair with the knob fully open. */
const FULL = 1e-3;
const TURNS = 4;

export function vcaTopic(page: Page): Topic {
  const { update } = page;
  const volume = dial({
    label: 'Volume',
    of: 'schakeling',
    range: { min: 0, max: 1 },
    start: 0.5,
    format: format.percent,
    update,
  });
  const current = dial({
    label: 'Regelstroom',
    of: 'schakeling',
    range: { min: 0, max: 1 },
    start: 0.5,
    format: (v) => format.amperes(v * FULL),
    update,
  });
  const wave = (turns: number) => Math.sin(2 * Math.PI * turns);

  return {
    id: 'vca',
    name: 'VCA',
    steps: [
      {
        id: 'hand',
        name: 'Met de hand',
        title: 'Volume is een deel van de spanning doorgeven',
        text: 'Een gewone volumeknop schuift een contact langs een weerstand. Hoog geeft alles door, laag bijna niets. Dat werkt prima, maar je hebt er een hand voor nodig. Voor elke noot opnieuw open- en dichtdraaien lukt je nooit.',
        tryThis: 'Draai aan Volume. De vorm van de golf blijft gelijk, alleen de hoogte verandert.',
        drawing: pot,
        viewBox: '0 4 194 134',
      },
      {
        id: 'stroom',
        name: 'Met een stroom',
        title: 'Een volumeknop zonder hand',
        text: 'VCA betekent: versterker die je met een spanning regelt. Twee transistors verdelen samen één stroom, en je geluid duwt die verdeling heen en weer. Is de stroom groot, dan is de golf aan de uitgang groot. De stroom is dus de volumeknop, en een stroom kun je door een andere schakeling laten regelen.',
        tryThis:
          'Draai de regelstroom naar nul. Er komt nog steeds geluid in, maar niets meer uit.',
        drawing: byHand,
        viewBox: '0 4 254 176',
      },
      {
        id: 'envelope',
        name: 'Met de envelope',
        title: 'De envelope draait aan de knop',
        text: 'Verbind de envelope met de regelstroom, en elke noot krijgt vanzelf een begin en een einde. Zonder VCA zou een analoge synth altijd doorklinken, want de oscillator stopt nooit.',
        tryThis: 'Speel een noot. Het plaatje gebruikt de volume-envelope van je eigen klank.',
        drawing: byEnvelope,
        viewBox: '0 4 254 176',
      },
    ],
    parts: PARTS,
    controls: [
      { element: volume.element, place: 'klank', steps: ['hand'] },
      { element: current.element, place: 'klank', steps: ['stroom'] },
    ],
    picture(step) {
      if (step === 'envelope') {
        const own = page.patch();
        const { seconds, level } = envelope({
          attack: own.ampAttack,
          decay: own.ampDecay,
          sustain: own.ampSustain,
          release: own.ampRelease,
        });
        // Far fewer turns than a real tone has, or you would only see a solid block.
        const input = sample((x) => wave(x * 40));
        const control = sample((x) => level(x * seconds));
        return {
          lines: [
            { values: control, kind: 'grens' },
            { values: input.map((v, p) => transistorPair(v, control[p])), kind: 'uit' },
          ],
          signals: [control],
          seconds,
          playSeconds: Math.max(4, seconds),
          caption: 'De stippellijn is de envelope, blauw komt eruit',
        };
      }
      const open = step === 'hand' ? volume.value : current.value;
      const input = sample((x) => wave(x * TURNS));
      const seconds = TURNS / 220;
      return {
        lines: [
          { values: input, kind: 'in' },
          {
            values: input.map((v) => (step === 'hand' ? v * open : transistorPair(v, open))),
            kind: 'uit',
          },
        ],
        signals: [sample(() => open)],
        seconds,
        playSeconds: 8,
        caption: 'Grijs gaat erin, blauw komt eruit',
        readings: { stroom: format.amperes(current.value * FULL) },
        shifts: { contact: (1 - volume.value) * TRAVEL },
      };
    },
    experiment: (step) => ({
      patch: (own) => {
        const open = step === 'hand' ? volume.value : step === 'stroom' ? current.value : 1;
        // The engine squares the volume, and the picture does not.
        return { ...own, volume: own.volume * Math.sqrt(open) };
      },
    }),
    heard:
      'Wat je hoort is je eigen klank door deze volumeregeling. De envelope van je klank blijft gewoon werken.',
    screen: 'golf',
  };
}
