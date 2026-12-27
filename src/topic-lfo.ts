import { TARGET_NAMES } from './explanations';
import { type LfoTarget, RANGES } from './patch';
import { filling, lfoCurrent, sample, triangle } from './signals';
import {
  GLYPHS,
  type Text,
  block,
  capacitor,
  currentSource,
  ground,
  joint,
  label,
  part,
  reading,
  supply,
  terminal,
  triangleBody,
  when,
  wire,
} from './symbols';
import { LIVE_SECONDS } from './live';
import { GROUND, type Page, SUPPLY, type Topic, dial, format, options } from './topic';
import { tr } from './i18n';

const PARTS: Record<string, Text> = {
  voeding: SUPPLY,
  aarde: GROUND,
  vullen: {
    title: tr('Stroombron om te vullen'),
    text: tr('Laat steeds evenveel stroom naar de condensator lopen, dus de spanning stijgt in een rechte lijn. Hij is net zo sterk als de onderste stroombron. Daarom duren op en neer even lang.'),
    tryThis: tr('Maak je de ene sterker dan de andere, dan wordt de driehoek een scheve zaagtand.'),
  },
  legen: {
    title: tr('Stroombron om te legen'),
    text: tr('Trekt evenveel stroom uit de condensator als de bovenste erin stopt. Bij de oscillator klapte een schakelaar hem in één keer leeg. Hier gaat het rustig, en dat geeft een driehoek.'),
    tryThis: tr('Draai aan Snelheid. Beide stromen veranderen samen.'),
  },
  condensator: {
    title: tr('Condensator'),
    text: tr('Honderd keer groter dan die in de oscillator. Met ongeveer dezelfde stroom duurt vullen dus honderd keer langer. Dat is het hele verschil tussen een toon en een langzame beweging.'),
    tryThis: tr('De balk ernaast is de beweging die je hoort.'),
  },
  schakelaar: {
    title: tr('Schakelaar'),
    text: tr('Kiest of de condensator wordt gevuld of geleegd. In een echte synth zijn dit transistors.'),
    tryThis: tr('Hij klapt om bij elke punt van de driehoek.'),
  },
  wachter: {
    title: tr('Schmitt-trigger'),
    text: tr('Een vergelijker met twee grenzen. Bij de bovenste zet hij de schakelaar op legen, bij de onderste weer op vullen. Daartussen verandert hij niets. Zijn eigen uitgang springt heen en weer, en is dus meteen een blokgolf.'),
    tryThis: tr('De dunne lijn in de grafiek is die blokgolf.'),
  },
  lfo: {
    title: tr('De LFO uit stap 1'),
    text: tr('Dit blokje is de hele schakeling van de eerste stap.'),
    tryThis: tr('De dunne lijn in de grafiek is wat eruit komt.'),
  },
  potmeter: {
    title: tr('Potmeter'),
    text: tr('Geeft een deel van de spanning door, net als een volumeknop. Maar hier regelt hij niet hoe hard het klinkt. Hij regelt hoe ver de beweging gaat: de diepte.'),
    tryThis: tr('Zet Diepte op nul. De LFO loopt gewoon door, maar je merkt er niets meer van.'),
  },
  doel: {
    title: tr('Het doel'),
    text: tr('Elk onderdeel dat je met een spanning kunt regelen, kan ook door de LFO worden geregeld. Op de toonhoogte geeft dat vibrato, op het volume tremolo en op het filter wah-wah.'),
    tryThis: tr('Houd een toon vast en wissel van doel.'),
  },
  uitgang: {
    title: tr('Uitgang'),
    text: tr('Deze spanning hoor je zelf niet, want hij beweegt te langzaam voor een toon. Je hoort alleen wat hij met iets anders doet.'),
    tryThis:
      tr('Zet Snelheid helemaal open. Rond 20 keer per seconde begint een beweging een toon te worden.'),
  },
};

const loop = [
  supply(40, 26),
  wire('M40 26V30M40 62V68M40 106V112M40 144V150'),
  currentSource(40, 30, 'vullen'),
  reading(60, 40, 'stroom', 'start'),
  currentSource(40, 112, 'legen'),
  ground(40, 150),
  part(
    'schakelaar',
    [30, 64, 50, 46],
    `<circle class="joint" cx="40" cy="68" r="2.5"/><circle class="joint" cx="40" cy="106" r="2.5"/><circle class="joint" cx="76" cy="87" r="2.5"/>` +
      when(1, 1, wire('M76 87L42 69')) +
      when(1, 0, wire('M76 87L42 105')),
  ),
  wire('M76 87H226'),
  capacitor(118, 87, 0),
  joint(200, 87),
  wire('M200 87V56H176'),
  part('wachter', [146, 36, 34, 40], triangleBody(150, 56, 'links')),
  wire('M150 56H66V78', 'signal'),
  terminal('uitgang', 230, 87),
  label(230, 69, tr('uit')),
].join('');

const TOP = 60;
const TRAVEL = 44;
const routed = [
  block('lfo', 8, 44, GLYPHS.driehoek),
  wire('M52 44H92V56M92 108V124M136 82H164'),
  `<path class="wire" data-link="contact" data-from="${TOP}" data-x="136" data-to="82"/>`,
  part(
    'potmeter',
    [72, 50, 48, 64],
    `<rect class="body" x="86" y="56" width="12" height="52"/>
     <g data-shift="contact"><path class="wire" d="M101 ${TOP}H136"/><path class="joint" d="M99 ${TOP}L107 ${TOP - 4}V${TOP + 4}Z"/></g>`,
  ),
  ground(92, 124),
  part(
    'doel',
    [161, 62, 86, 40],
    '<rect class="body" x="164" y="66" width="80" height="32" rx="3"/>' +
      reading(204, 86.5, 'doel'),
  ),
].join('');

export function lfoTopic(page: Page): Topic {
  const { update } = page;
  const rate = dial({
    label: tr('Snelheid'),
    help: tr('Hoe vaak per seconde de LFO op en neer gaat.'),
    of: 'schakeling',
    range: RANGES.lfoRate,
    start: 2,
    format: format.slowHertz,
    update,
  });
  const depth = dial({
    label: tr('Diepte'),
    help: tr('Hoe ver de LFO de klank laat meebewegen. Op nul doet hij niets.'),
    of: 'schakeling',
    range: RANGES.lfoDepth,
    start: 0.5,
    format: format.percent,
    update,
  });
  const target = options<LfoTarget>({
    label: tr('Doel'),
    names: TARGET_NAMES,
    start: 'volume',
    update,
  });

  return {
    id: 'lfo',
    name: 'LFO',
    steps: [
      {
        id: 'loop',
        name: tr('Heen en weer'),
        title: tr('Een LFO is een heel trage oscillator'),
        text: tr('Weer een condensator die volloopt en leegloopt. Maar nu wordt hij even rustig geleegd als gevuld, dus de spanning gaat in rechte lijnen op en neer. En hij is honderd keer groter dan in de oscillator, waardoor het geen toon wordt maar een beweging.'),
        tryThis: tr('Houd een toets vast en draai aan Snelheid. Je hoort het volume op en neer gaan.'),
        drawing: loop,
        viewBox: '0 6 250 162',
      },
      {
        id: 'doel',
        name: tr('Diepte en doel'),
        title: tr('Een spanning die aan een knop draait'),
        text: tr('De LFO maakt zelf geen geluid. Zijn spanning gaat naar een ander onderdeel en beweegt daar iets, alsof iemand steeds aan die knop draait. Een potmeter bepaalt hoeveel van de spanning doorgaat, en dus hoe diep de beweging is.'),
        tryThis: tr('Kies Toonhoogte met weinig diepte en snelheid rond 6 Hz. Dat is vibrato.'),
        drawing: routed,
        viewBox: '0 18 252 124',
      },
    ],
    parts: PARTS,
    controls: [
      { element: rate.element, place: 'klank' },
      { element: depth.element, place: 'klank', steps: ['doel'] },
      { element: target.element, place: 'plaatje', steps: ['doel'] },
    ],
    follows: () => 'tijd',
    picture(step, live) {
      const readings = {
        stroom: format.amperes(lfoCurrent(rate.value)),
        doel: TARGET_NAMES[target.value],
      };
      const shifts = { contact: (1 - depth.value) * TRAVEL };
      if (live) {
        const part = step === 'loop' ? 1 : depth.value;
        const { lfo } = live;
        const rising = lfo[lfo.length - 1] >= lfo[lfo.length - 5] ? 1 : 0;
        return {
          lines: [
            { values: live.key, kind: 'in' },
            { values: lfo.map((v) => v * part), kind: 'uit' },
          ],
          signals: [lfo.map((v) => (v + 1) / 2), sample(() => rising)],
          seconds: LIVE_SECONDS,
          playSeconds: LIVE_SECONDS,
          caption: tr('Jij speelt: de dunne lijn is je toets, de dikke de LFO, die zich daar niets van aantrekt'),
          readings,
          shifts,
        };
      }
      const seconds = 2 / rate.value;
      const wave = sample((x) => triangle(x * 2));
      const swing = wave.map((v) => 2 * v - 1);
      const lines: ReturnType<Topic['picture']>['lines'] =
        step === 'loop'
          ? [
              { values: sample((x) => 2 * filling(x * 2) - 1), kind: 'in' },
              { values: swing, kind: 'uit' },
            ]
          : [
              { values: swing, kind: 'in' },
              { values: swing.map((v) => v * depth.value), kind: 'uit' },
            ];
      return {
        lines,
        signals: [wave, sample((x) => filling(x * 2))],
        seconds,
        // Never faster than this, so the diagram does not flicker.
        playSeconds: Math.max(4, seconds),
        caption:
          step === 'loop'
            ? tr('De dunne lijn is de schakelaar, de dikke de spanning op de condensator')
            : tr('De dunne lijn komt uit de LFO, de dikke gaat naar het doel'),
        readings,
        shifts,
      };
    },
    experiment: (step) => ({
      patch: (own) => ({
        ...own,
        lfoWave: 'triangle',
        lfoRate: rate.value,
        lfoDepth: step === 'loop' ? 0.7 : depth.value,
        lfoTarget: step === 'loop' ? 'volume' : target.value,
      }),
    }),
    heard:
      tr('Wat je hoort is je eigen klank, bewogen door deze LFO in plaats van door die van je klank. De LFO start niet bij je toets: hij loopt altijd door, en je hoort hem alleen zolang er geluid is.'),
    screen: 'golf',
  };
}
