import { RANGES } from './patch';
import { POINTS, envelope, filteredSawtooth, sample, triangle } from './signals';
import {
  GLYPHS,
  type Text,
  block,
  ground,
  joint,
  label,
  meter,
  part,
  terminal,
  when,
  wire,
} from './symbols';
import { GROUND, type Page, type Picture, type Topic, dial, format, options } from './topic';

const PARTS: Record<string, Text> = {
  oscillator: {
    title: 'Oscillator',
    text: 'Maakt de hele tijd een toon, ook als je niets speelt. Zijn uitgang gaat naar het filter. Zijn stuuringang bepaalt de toonhoogte: daar komen de spanning van je toets en eventueel de LFO binnen.',
    tryThis: 'Bij Oscillator zie je de schakeling in dit blokje.',
  },
  filter: {
    title: 'Filter',
    text: 'Krijgt de golf van de oscillator en haalt er hoge tonen af. Zijn stuuringang verschuift de cutoff. Daar kun je elke spanning op aansluiten, en meestal is dat een envelope of de LFO.',
    tryThis: 'Bij Filter zie je de schakeling in dit blokje.',
  },
  vca: {
    title: 'VCA',
    text: 'De laatste halte. Hij laat het geluid alleen door als de envelope hem openzet. Haal je die stuurdraad los en zet je hem vast open, dan klinkt de oscillator eindeloos door.',
    tryThis: 'Bij VCA zie je de schakeling in dit blokje.',
  },
  toets: {
    title: 'Toets',
    text: 'Een toets geeft twee spanningen af. De ene zegt welke noot het is, vaak 1 volt erbij per octaaf. De andere zegt alleen of je de toets indrukt. Die heet de gate, en die start en stopt de envelope.',
    tryThis: 'Volg de twee stippellijnen: omhoog naar de oscillator en opzij naar de envelope.',
  },
  envelope: {
    title: 'Envelope',
    text: 'Wacht op de gate van je toets en geeft dan een spanning die stijgt en weer daalt. Eén uitgang mag meerdere ingangen aansturen, dus dezelfde envelope kan de VCA en het filter tegelijk bewegen. Deze app heeft er twee, een voor elk.',
    tryThis: 'De blauwe balk ernaast is zijn spanning.',
  },
  lfo: {
    title: 'LFO',
    text: 'Loopt altijd door, los van je toetsen. Daarom is hij met niets aan de toets verbonden. Hij doet pas iets als je zijn uitgang op een stuuringang aansluit.',
    tryThis: 'Sluit hem aan op Toonhoogte en daarna op Filter, en hoor het verschil.',
  },
  opteller: {
    title: 'Optelpunt',
    text: 'Twee uitgangen mag je niet zomaar aan elkaar knopen, want dan vechten ze om de spanning. Daarom krijgt elke draad eerst een eigen weerstand, en telt een versterkertje de stromen op. De knop Cutoff is ook zo’n spanning die meetelt.',
    tryThis: 'De blauwe lijn in de grafiek is de som van de andere twee.',
  },
  aarde: {
    ...GROUND,
    text: 'Een spanning is altijd een verschil met iets anders. Daarom hangen alle onderdelen aan hetzelfde nulpunt. Zonder die gedeelde aarde weet het filter niet wat de spanning van de oscillator betekent.',
    tryThis:
      'Een kabel tussen twee losse synths heeft daarom twee draden: het signaal en de aarde.',
  },
  uitgang: {
    title: 'Uitgang',
    text: 'Van hier gaat het geluid naar een versterker en je luidspreker.',
    tryThis: 'Bij Geluid kun je na elk blokje meeluisteren.',
  },
};

const ROW = 48;
const CONTROL = 132;
const GLYPH = {
  filter: 'M0 5H16C23 5 25 9 31 18',
  vca: 'M4 0V18L28 9Z',
  toets: 'M2 0H30V18H2ZM11 0V18M21 0V18',
};

const audio = [
  label(52, 22, 'Oscillator'),
  label(152, 22, 'Filter'),
  label(252, 22, 'VCA'),
  label(318, 22, 'uit'),
  wire(`M74 ${ROW}H130M174 ${ROW}H230M274 ${ROW}H314`, 'audio'),
  block('oscillator', 30, ROW, GLYPHS.zaagtand),
  block('filter', 130, ROW, GLYPH.filter),
  block('vca', 230, ROW, GLYPH.vca),
  terminal('uitgang', 318, ROW),
].join('');

/** A dashed control wire with an arrow at the end, pointing up or to the right. */
const control = (path: string, x: number, y: number, to: 'op' | 'rechts') =>
  wire(path, 'signal') +
  `<path class="arrow" d="${
    to === 'op'
      ? `M${x} ${y}L${x - 4} ${y + 8}H${x + 4}Z`
      : `M${x} ${y}L${x - 8} ${y - 4}V${y + 4}Z`
  }"/>`;

const grounded = [52, 152, 252].map((x) => wire(`M${x} ${ROW + 16}V82`) + ground(x, 82)).join('');

const keyed = [
  control(`M52 ${CONTROL - 16}V72`, 52, 64, 'op'),
  control(`M74 ${CONTROL}H222`, 230, CONTROL, 'rechts'),
  control(`M252 ${CONTROL - 16}V72`, 252, 64, 'op'),
  label(58, 96, 'noot', 'start'),
  label(104, CONTROL - 6, 'gate'),
  block('toets', 30, CONTROL, GLYPH.toets),
  block('envelope', 230, CONTROL, GLYPHS.envelope),
  meter(282, CONTROL - 17, 0),
  label(52, 165, 'Toets'),
  label(252, 165, 'Envelope'),
].join('');

const LFO = 188;
const moving = [
  control('M152 84V72', 152, 64, 'op'),
  wire('M252 92H160', 'signal'),
  joint(252, 92),
  part(
    'opteller',
    [138, 78, 28, 28],
    '<circle class="terminal" cx="152" cy="92" r="8"/><path class="wire" d="M147.500 92H156.500M152 87.500V96.500"/>',
  ),
  when(1, 1, control(`M130 ${LFO}H14V${ROW}H22`, 30, ROW, 'rechts')),
  // Passes under the gate wire without touching it.
  when(1, 2, wire(`M152 ${LFO - 16}V100`, 'signal')),
  block('lfo', 130, LFO, GLYPHS.driehoek),
  meter(182, LFO - 17, 2),
  label(152, 221, 'LFO'),
].join('');

const TONE = 220;
const LFO_RATE = 5;
/** Octaves the filter moves at full depth, as in the engine. */
const LFO_OCTAVES = 2;

type Probe = 'oscillator' | 'filter' | 'vca';
type Target = 'los' | 'toonhoogte' | 'filter';

export function togetherTopic(page: Page): Topic {
  const { update } = page;
  const cutoff = dial({
    label: 'Cutoff',
    of: 'bedrading',
    range: RANGES.cutoff,
    start: 600,
    format: format.hertz,
    update,
  });
  const toFilter = dial({
    label: 'Envelope',
    of: 'bedrading, naar het filter',
    range: RANGES.filterEnvAmount,
    start: 3,
    format: (v) => `${v.toFixed(1).replace('.', ',')} oct`,
    update,
  });
  const lfoDepth = dial({
    label: 'LFO',
    of: 'bedrading',
    range: RANGES.lfoDepth,
    start: 0.3,
    format: format.percent,
    update,
  });
  const probe = options<Probe>({
    label: 'Meet na',
    names: { oscillator: 'Oscillator', filter: 'Filter', vca: 'VCA' },
    start: 'oscillator',
    update,
  });
  const target = options<Target>({
    label: 'LFO naar',
    names: { los: 'Los', toonhoogte: 'Toonhoogte', filter: 'Filter' },
    start: 'toonhoogte',
    update,
  });

  function soundPicture(): Picture {
    const seconds = 4 / TONE;
    const raw = sample((x) => 2 * ((x * 4) % 1) - 1);
    const filtered = filteredSawtooth(TONE, cutoff.value, 4);
    const opening = sample((x) => x);
    const out = {
      oscillator: raw,
      filter: filtered,
      vca: filtered.map((v, p) => v * opening[p]),
    }[probe.value];
    return {
      lines: [
        { values: raw, kind: 'in' },
        { values: out, kind: 'uit' },
      ],
      signals: [],
      seconds,
      playSeconds: 8,
      caption: {
        oscillator: 'Blauw is de kale zaagtand',
        filter: 'Grijs is de zaagtand, blauw is wat het filter ervan overlaat',
        vca: 'Grijs is de zaagtand, blauw komt uit de VCA, die net opengaat',
      }[probe.value],
    };
  }

  function notePicture(): Picture {
    const own = page.patch();
    const { seconds, letGo, level } = envelope({
      attack: own.ampAttack,
      decay: own.ampDecay,
      sustain: own.ampSustain,
      release: own.ampRelease,
    });
    const opening = sample((x) => level(x * seconds));
    return {
      lines: [
        { values: sample((x) => (x * seconds < letGo ? 1 : -1)), kind: 'in' },
        { values: opening, kind: 'grens' },
        // Far fewer turns than a real tone has, or you would only see a solid block.
        { values: opening.map((v, p) => v * (2 * (((p / POINTS) * 40) % 1) - 1)), kind: 'uit' },
      ],
      signals: [opening],
      seconds,
      playSeconds: Math.max(4, seconds),
      caption: 'Grijs is de gate, de stippellijn de envelope en blauw het geluid',
    };
  }

  function movingPicture(): Picture {
    const own = page.patch();
    const { seconds, level } = envelope({
      attack: own.filterAttack,
      decay: own.filterDecay,
      sustain: own.filterSustain,
      release: own.filterRelease,
    });
    const wave = sample((x) => triangle(x * seconds * LFO_RATE + 0.25));
    const depth = target.value === 'filter' ? lfoDepth.value * LFO_OCTAVES : 0;
    const highest = Math.max(1, toFilter.value + depth);
    const env = sample((x) => level(x * seconds));
    const fromEnvelope = env.map((v) => (v * toFilter.value) / highest);
    const fromLfo = wave.map((v) => ((2 * v - 1) * depth) / highest);
    return {
      lines: [
        { values: fromEnvelope, kind: 'in' },
        { values: fromLfo, kind: 'grens' },
        { values: fromEnvelope.map((v, p) => v + fromLfo[p]), kind: 'uit' },
      ],
      signals: [env, sample(() => ({ los: 0, toonhoogte: 1, filter: 2 })[target.value]), wave],
      seconds,
      playSeconds: Math.max(4, seconds, (seconds * LFO_RATE) / 2),
      caption:
        'Bij het filter: grijs komt van de envelope, de stippellijn van de LFO, blauw is de som',
    };
  }

  return {
    id: 'samen',
    name: 'Samen',
    steps: [
      {
        id: 'geluid',
        name: 'Geluid',
        title: 'Eén weg voor het geluid',
        text: 'Het geluid loopt van links naar rechts: de oscillator maakt de golf, het filter haalt er hoge tonen af en de VCA regelt het volume. Elke uitgang gaat naar de volgende ingang. Een ingang vraagt bijna geen stroom, dus het volgende onderdeel trekt het vorige niet leeg.',
        tryThis: 'Kies bij Meet na een blokje. Je ziet en hoort het geluid op dat punt.',
        drawing: audio + grounded,
        viewBox: '0 4 340 98',
      },
      {
        id: 'noot',
        name: 'Een noot spelen',
        title: 'Je toets stuurt, het geluid volgt',
        text: 'Blauwe draden dragen geluid, oranje stippellijnen dragen sturing: spanningen die je niet hoort, maar die aan een knop draaien. Je toets vertelt de oscillator welke noot het is en geeft de envelope het startsein. De envelope zet daarna de VCA open en weer dicht.',
        tryThis:
          'Speel een korte en een lange noot. De gate duurt precies zo lang als jij indrukt.',
        drawing: audio + keyed,
        viewBox: '0 4 340 168',
      },
      {
        id: 'beweging',
        name: 'Beweging',
        title: 'Stuurspanningen kun je optellen',
        text: 'Een envelope of LFO kan overal heen waar een stuuringang zit. Komen er twee bij hetzelfde onderdeel aan, dan worden ze opgeteld. Zo opent het filter bij elke noot en golft het tegelijk mee met de LFO. Wat je aansluit en hoe ver je het opendraait, bepaalt het karakter van je klank.',
        tryThis: 'Zet LFO naar op Filter en draai beide sturingen open. Kijk hoe de som beweegt.',
        drawing: audio + keyed + moving,
        viewBox: '0 4 340 224',
      },
    ],
    parts: PARTS,
    controls: [
      { element: cutoff.element, place: 'klank', steps: ['geluid', 'beweging'] },
      { element: toFilter.element, place: 'klank', steps: ['beweging'] },
      { element: lfoDepth.element, place: 'klank', steps: ['beweging'] },
      { element: probe.element, place: 'plaatje', steps: ['geluid'] },
      { element: target.element, place: 'plaatje', steps: ['beweging'] },
    ],
    picture: (step) =>
      step === 'geluid' ? soundPicture() : step === 'noot' ? notePicture() : movingPicture(),
    experiment: (step) => ({
      patch: (own) => {
        if (step === 'noot') return own;
        if (step === 'geluid')
          return {
            ...own,
            // The picture shows a sawtooth, so that is what you hear.
            osc1Wave: 'sawtooth',
            osc1Level: 0.8,
            osc2Level: 0,
            cutoff: probe.value === 'oscillator' ? RANGES.cutoff.max : cutoff.value,
            resonance: 0,
            filterEnvAmount: 0,
            lfoDepth: 0,
          };
        return {
          ...own,
          cutoff: cutoff.value,
          filterEnvAmount: toFilter.value,
          lfoWave: 'triangle',
          lfoRate: LFO_RATE,
          lfoTarget: target.value === 'filter' ? 'filter' : 'pitch',
          lfoDepth: target.value === 'los' ? 0 : lfoDepth.value,
        };
      },
    }),
    heard: (step) =>
      ({
        geluid:
          'Wat je hoort is een zaagtand tot aan het gekozen punt. De VCA blijft wel altijd werken, anders zou de toon nooit ophouden.',
        noot: 'Wat je hoort is je eigen klank, precies zoals bij Synthesizer.',
        beweging: 'Wat je hoort is je eigen klank, met de cutoff en de sturing van dit scherm.',
      })[step]!,
    screen: 'spectrum',
  };
}
