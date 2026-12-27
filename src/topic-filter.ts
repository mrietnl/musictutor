import {
  type Circuit,
  SELF_OSCILLATION,
  SHOWN_SECONDS,
  TEST_TONES,
  resistance,
  testWave,
  voltages,
} from './circuit';
import { RANGES, withoutFilter } from './patch';
import { POINTS, sample } from './signals';
import { type Text, capacitor, label, part, reading, resistor, terminal, wire } from './symbols';
import { GROUND, type Page, type Topic, dial, format, options, slowly } from './topic';
import { tr } from './i18n';

const PARTS: Record<string, Text> = {
  ingang: {
    title: tr('Ingang'),
    text: tr('Hier komt het geluid van de oscillatoren binnen, als een spanning die snel op en neer gaat. In het plaatje is dat een blokgolf, omdat je daaraan het best ziet wat de schakeling doet.'),
    tryThis: tr('De dunne lijn in de grafiek is deze spanning.'),
  },
  weerstand: {
    title: tr('Weerstand'),
    text: tr('Een weerstand knijpt de stroom af, zoals een smalle buis. Hoe groter de weerstand, hoe langzamer de condensator volloopt en hoe eerder hoge tonen verdwijnen. De knop Cutoff verandert dus eigenlijk deze weerstand. In een echte synth doen transistors dat, zodat ook een envelope of LFO eraan kan draaien.'),
    tryThis: tr('Draai aan Cutoff en kijk naar de waarde bij de weerstand.'),
  },
  condensator: {
    title: tr('Condensator'),
    text: tr('Twee plaatjes vlak bij elkaar die lading opslaan, als een vat voor stroom. De spanning erop kan niet springen, want hij moet eerst vollopen. Daardoor worden scherpe hoeken rond, en scherpe hoeken zijn juist de hoge tonen.'),
    tryThis: tr('De balk ernaast laat zien hoe vol hij is.'),
  },
  aarde: GROUND,
  buffer: {
    title: tr('Buffer'),
    text: tr('Een versterkertje dat de spanning doorgeeft zonder stroom af te tappen. Zonder buffer zou elke trap de vorige leegtrekken en klopt de cutoff niet meer.'),
    tryThis: tr('Zie het als meekijken op de meter, zonder aan het vat te komen.'),
  },
  terug: {
    title: tr('Terugkoppeling'),
    text: tr('Deze driehoek keert de uitgang om en stuurt er een deel van terug. De knop Resonantie regelt hoeveel. Lage tonen lopen niet achter en werken zichzelf dus tegen: daarom wordt de klank dunner als je de resonantie opendraait. Bij 100% zou het filter vanzelf gaan fluiten.'),
    tryThis: tr('Zet Resonantie hoog en beweeg Cutoff. Je hoort de piek door de klank schuiven.'),
  },
  uitgang: {
    title: tr('Uitgang'),
    text: tr('De spanning op de laatste condensator. Die gaat door naar de volumeregeling en uiteindelijk naar je luidspreker.'),
    tryThis: tr('De dikke lijn in de grafiek is deze spanning.'),
  },
};

const Y = 84;

/** Resistor, capacitor and ground from x onwards; the node is 50 further on. */
function stage(x: number, index: number) {
  const charges = Array.from(
    { length: 9 },
    (_, i) => `<circle cx="${x - 26 + i * 10}" cy="${Y}" r="2"/>`,
  ).join('');
  return `${wire(`M${x} ${Y}H${x + 6}M${x + 38} ${Y}H${x + 50}`)}
    <clipPath id="weerstand-${index}"><rect x="${x + 6}" y="${Y - 6}" width="32" height="12"/></clipPath>
    <g class="charges" clip-path="url(#weerstand-${index})"><g data-charges="${index}">${charges}</g></g>
    ${resistor(x + 6, Y)}${capacitor(x + 50, Y, index)}`;
}

const START = 40;
const PITCH = 78;
const LAST = START + 3 * PITCH + 50;

const one = [
  terminal('ingang', 12, Y),
  wire(`M16 ${Y}H50`),
  stage(50, 0),
  wire(`M100 ${Y}H172`),
  terminal('uitgang', 176, Y),
  label(12, 62, tr('in')),
  label(176, 62, tr('uit')),
  reading(72, 62, 'ohm'),
].join('');

const four = [
  terminal('ingang', 12, Y),
  wire(`M16 ${Y}H${START}`),
  ...[0, 1, 2, 3].map((i) => {
    const x = START + i * PITCH;
    const buffer = [
      wire(`M${x + 50} ${Y}H${x + 57}M${x + 74} ${Y}H${x + PITCH}`),
      part(
        'buffer',
        [x + 53, Y - 17, 25, 34],
        `<path class="body" d="M${x + 57} ${Y - 9}V${Y + 9}L${x + 74} ${Y}Z"/>`,
      ),
    ];
    return [stage(x, i), ...(i < 3 ? buffer : []), label(x + 22, 112, String(i + 1))].join('');
  }),
  wire(`M${LAST} ${Y}H342`),
  terminal('uitgang', 346, Y),
  label(12, 62, tr('in')),
  label(346, 62, tr('uit')),
  reading(START + 22, 62, 'ohm'),
].join('');

const feedbackLoop = [
  wire(`M${LAST} ${Y}V28H206M180 28H30V${Y - 6}`, 'back'),
  part(
    'terug',
    [168, 8, 52, 40],
    '<path class="body back" d="M206 17V39L186 28Z"/><circle class="body back" cx="183" cy="28" r="3"/>',
  ),
  reading(160, 20, 'terug', 'end'),
  `<circle class="body" cx="30" cy="${Y}" r="6"/><path class="plate" d="M27 ${Y}H33M30 ${Y - 3}V${Y + 3}"/>`,
].join('');

export function filterTopic(page: Page): Topic {
  const { update } = page;
  const percent = (k: number) => format.percent(k / SELF_OSCILLATION);
  const cutoff = dial({
    label: 'Cutoff',
    help: tr('Vanaf welke hoogte het filter tonen weghaalt. Laag klinkt dof, hoog klinkt helder.'),
    of: 'schakeling',
    range: RANGES.cutoff,
    start: 800,
    format: format.hertz,
    update,
  });
  const feedback = dial({
    label: tr('Resonantie'),
    help: tr('Hoeveel van het geluid terug het filter in gaat. Hoog krijgt de grens een fluitende piek.'),
    of: 'schakeling',
    range: { min: 0, max: 0.95 * SELF_OSCILLATION },
    start: 0.6 * SELF_OSCILLATION,
    format: percent,
    update,
  });
  const tone = options<keyof typeof TEST_TONES>({
    label: tr('Voorbeeld'),
    names: { laag: tr('Lage toon'), hoog: tr('Hoge toon') },
    start: 'laag',
    update: page.showExample,
  });
  const circuit = (step: string): Circuit => ({
    stages: step === 'een' ? 1 : 4,
    cutoff: cutoff.value,
    feedback: step === 'terug' ? feedback.value : 0,
  });

  return {
    id: 'filter',
    name: tr('Filter'),
    steps: [
      {
        id: 'een',
        name: tr('Eén trap'),
        title: tr('Een filter is een vat dat volloopt'),
        text: tr('De spanning van je geluid loopt door een weerstand naar een condensator. Die loopt vol en weer leeg, en zijn spanning is wat je hoort. Een lage toon geeft hem daar de tijd voor. Bij een hoge toon keert de spanning alweer om voordat hij vol is, dus daarvan blijft weinig over.'),
        tryThis:
          tr('Wissel tussen de lage en de hoge toon, of speel lage en hoge toetsen, en kijk hoe ver de condensator volloopt.'),
        drawing: one,
        viewBox: '0 40 200 130',
      },
      {
        id: 'vier',
        name: tr('Vier trappen'),
        title: tr('Vier trappen dempen sterker'),
        text: tr('Eén trap dempt maar 6 dB per octaaf boven de cutoff, en dat klinkt nog vrij helder. Zet je er vier achter elkaar, dan haalt elke trap er weer iets af: samen 24 dB per octaaf. Veel klassieke synthesizers doen dat, en het filter bij Synthesizer is even steil.'),
        tryThis: tr('Kies de hoge toon en volg hem van trap 1 naar trap 4. Hij wordt steeds kleiner.'),
        drawing: four,
        viewBox: '0 40 360 130',
      },
      {
        id: 'terug',
        name: tr('Resonantie'),
        title: tr('Resonantie is terugkoppeling'),
        text: tr('Een deel van de uitgang gaat omgekeerd terug naar de ingang. Elke trap loopt iets achter, en precies bij de cutoff is dat samen een halve golf. Omgekeerd valt het signaal daar dus weer gelijk met de ingang en versterkt het zichzelf, zoals een schommel die je op het goede moment duwt.'),
        tryThis:
          tr('Draai Resonantie open bij de lage toon. Na elke sprong zie je de spanning natrillen.'),
        drawing: four + feedbackLoop,
        viewBox: '0 4 360 166',
      },
    ],
    parts: PARTS,
    controls: [
      { element: cutoff.element, place: 'klank' },
      { element: feedback.element, place: 'klank', steps: ['terug'] },
      { element: tone.element, place: 'plaatje' },
    ],
    follows: () => 'toon',
    picture(step, live) {
      const frequency = live?.frequency ?? TEST_TONES[tone.value];
      const rows = voltages(circuit(step), frequency, POINTS);
      // Strong resonance goes far beyond the input, so then the picture zooms out.
      const top = rows.reduce((m, row) => row.reduce((n, v) => Math.max(n, Math.abs(v)), m), 1);
      return {
        lines: [
          { values: sample((x) => testWave(frequency, x * SHOWN_SECONDS) / top), kind: 'in' },
          { values: rows[rows.length - 1].map((v) => v / top), kind: 'uit' },
        ],
        signals: rows.map((row) => row.map((v) => (v / top + 1) / 2)),
        seconds: SHOWN_SECONDS,
        playSeconds: slowly(frequency * SHOWN_SECONDS),
        caption: tr('De dunne lijn gaat erin, de dikke komt eruit'),
        readings: {
          ohm: format.ohms(resistance(cutoff.value)),
          terug: tr('{0} terug', percent(feedback.value)),
        },
      };
    },
    experiment: (step) => ({ patch: withoutFilter, circuit: circuit(step) }),
    heard:
      tr('Wat je hoort is je eigen klank door deze schakeling, in plaats van door het filter van de synthesizer. Het filter merkt niets van je toets zelf, alleen van de toon die binnenkomt: speel laag en daarna hoog en zie het verschil.'),
    screen: 'spectrum',
  };
}
