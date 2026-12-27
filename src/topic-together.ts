import { RANGES } from './patch';
import { POINTS, envelope, filteredSawtooth, sample, triangle } from './signals';
import {
  GLYPHS,
  type Text,
  block,
  control,
  glow,
  ground,
  joint,
  label,
  meter,
  part,
  reading,
  terminal,
  when,
  wire,
} from './symbols';
import { LIVE_SECONDS, type LiveNote, pitchLabel } from './live';
import {
  GROUND,
  type Page,
  type Picture,
  type Topic,
  dial,
  format,
  options,
  envelopeDials,
  onVolume,
  slowly,
} from './topic';
import { decimal, tr } from './i18n';

const PARTS: Record<string, Text> = {
  oscillator: {
    title: tr('Oscillator'),
    text: tr('Maakt de hele tijd een toon, ook als je niets speelt. Zijn uitgang gaat naar het filter. Zijn stuuringang bepaalt de toonhoogte: daar komen de spanning van je toets en eventueel de LFO binnen.'),
    tryThis: tr('Bij Oscillator zie je de schakeling in dit blokje.'),
  },
  filter: {
    title: tr('Filter'),
    text: tr('Krijgt de golf van de oscillator en haalt er hoge tonen af. Zijn stuuringang verschuift de cutoff. Daar kun je elke spanning op aansluiten, en meestal is dat een envelope of de LFO.'),
    tryThis: tr('Bij Filter zie je de schakeling in dit blokje.'),
  },
  vca: {
    title: 'VCA',
    text: tr('De laatste halte. Hij laat het geluid alleen door als de envelope hem openzet. Haal je die stuurdraad los en zet je hem vast open, dan klinkt de oscillator eindeloos door.'),
    tryThis: tr('Bij VCA zie je de schakeling in dit blokje.'),
  },
  toets: {
    title: tr('Toets'),
    text: tr('Een toets geeft twee spanningen af. De ene zegt welke noot het is: bij veel klassieke synths 1 volt erbij per octaaf. Die spanning blijft staan als je loslaat, anders zou de toon tijdens het uitklinken zakken. De andere zegt alleen of je de toets indrukt. Die heet de gate, en die start en stopt de envelope.'),
    tryThis: tr('Volg de twee stippellijnen: omhoog naar de oscillator en opzij naar de envelope.'),
  },
  envelope: {
    title: tr('Envelope'),
    text: tr('Wacht op de gate van je toets en geeft dan een spanning die stijgt en weer daalt. Eén uitgang mag meerdere ingangen aansturen, dus dezelfde envelope kan de VCA en het filter tegelijk bewegen. Deze app heeft er twee, een voor elk.'),
    tryThis: tr('De balk ernaast is zijn spanning.'),
  },
  lfo: {
    title: 'LFO',
    text: tr('Loopt altijd door, los van je toetsen. Daarom is hij met niets aan de toets verbonden. Hij doet pas iets als je zijn uitgang op een stuuringang aansluit.'),
    tryThis: tr('Sluit hem aan op Toonhoogte en daarna op Filter, en hoor het verschil.'),
  },
  opteller: {
    title: tr('Optelpunt'),
    text: tr('Twee uitgangen mag je niet zomaar aan elkaar knopen, want dan vechten ze om de spanning. Daarom krijgt elke draad eerst een eigen weerstand, en telt een versterkertje de stromen op. De knop Cutoff is ook zo’n spanning die meetelt.'),
    tryThis: tr('De dikke lijn in de grafiek is de som van de andere twee.'),
  },
  aarde: {
    ...GROUND,
    text: tr('Een spanning is altijd een verschil met iets anders. Daarom hangen alle onderdelen aan hetzelfde nulpunt. Zonder die gedeelde aarde weet het filter niet wat de spanning van de oscillator betekent.'),
    tryThis:
      tr('Een kabel tussen twee losse synths heeft daarom twee draden: het signaal en de aarde.'),
  },
  uitgang: {
    title: tr('Uitgang'),
    text: tr('Van hier gaat het geluid naar een versterker en je luidspreker.'),
    tryThis: tr('Bij Geluid kun je na elk blokje meeluisteren.'),
  },
};

const ROW = 48;
const CONTROL = 132;
const GLYPH = {
  filter: 'M0 5H16C23 5 25 9 31 18',
  vca: 'M4 0V18L28 9Z',
};

const audio = [
  label(52, 22, tr('Oscillator')),
  label(152, 22, tr('Filter')),
  label(252, 22, 'VCA'),
  label(318, 22, tr('uit')),
  wire(`M74 ${ROW}H130M174 ${ROW}H230`, 'audio'),
  block('oscillator', 30, ROW, GLYPHS.zaagtand),
  block('filter', 130, ROW, GLYPH.filter),
  block('vca', 230, ROW, GLYPH.vca),
  terminal('uitgang', 318, ROW),
].join('');
const audioOut = wire(`M274 ${ROW}H314`, 'audio');

const grounded = [52, 152, 252].map((x) => wire(`M${x} ${ROW + 16}V82`) + ground(x, 82)).join('');

const toOscillator = control(`M52 ${CONTROL - 16}V72`, 52, 64, 'op');
const gate = control(`M74 ${CONTROL}H222`, 230, CONTROL, 'rechts');
const toVca = control(`M252 ${CONTROL - 16}V72`, 252, 64, 'op');
const keyboard = [
  label(104, CONTROL - 6, 'gate'),
  block('toets', 30, CONTROL, GLYPHS.toets),
  block('envelope', 230, CONTROL, GLYPHS.envelope),
  meter(282, CONTROL - 17, 0),
  label(52, 165, tr('Toets')),
  label(252, 165, tr('Envelope')),
].join('');
/** Lights up what is busy. The pitch stays, also after you let go. */
const played = [
  toOscillator,
  reading(58, 96, 'noot', 'start'),
  reading(259, 96, 'vca', 'start'),
  glow(1, gate),
  glow(0, toVca + audioOut),
  keyboard,
].join('');

const LFO = 188;
const moving = [
  control('M152 84V72', 152, 64, 'op'),
  glow(0, wire('M252 92H160', 'signal')),
  joint(252, 92),
  part(
    'opteller',
    [138, 78, 28, 28],
    '<circle class="terminal" cx="152" cy="92" r="8"/><path class="wire" d="M147.500 92H156.500M152 87.500V96.500"/>',
  ),
  when(3, 1, control(`M130 ${LFO}H14V${ROW}H22`, 30, ROW, 'rechts')),
  // Passes under the gate wire without touching it.
  when(3, 2, wire(`M152 ${LFO - 16}V100`, 'signal')),
  block('lfo', 130, LFO, GLYPHS.driehoek),
  meter(182, LFO - 17, 2),
  label(152, 221, 'LFO'),
].join('');

const TONE = 220;
const LFO_RATE = 5;
/** The filter envelope stays at least this far open while you hold a key. */
const HOLD = 0.4;
/** Octaves the filter moves at full depth, as in the engine. */
const LFO_OCTAVES = 2;

type Probe = 'oscillator' | 'filter' | 'vca';
type Target = 'los' | 'toonhoogte' | 'filter';

export function togetherTopic(page: Page): Topic {
  const { update } = page;
  const cutoff = dial({
    label: 'Cutoff',
    help: tr('Vanaf welke hoogte het filter tonen weghaalt. Laag klinkt dof, hoog klinkt helder.'),
    of: 'bedrading',
    range: RANGES.cutoff,
    start: 600,
    format: format.hertz,
    update,
  });
  const toFilter = dial({
    label: tr('Envelope'),
    help: tr('Hoeveel octaven de envelope het filter bij elke noot opent.'),
    of: tr('bedrading, naar het filter'),
    range: RANGES.filterEnvAmount,
    start: 3,
    format: (v) => `${decimal(v, 1)} oct`,
    update,
  });
  const lfoDepth = dial({
    label: 'LFO',
    help: tr('Hoe ver de LFO de klank laat meebewegen. Op nul doet hij niets.'),
    of: 'bedrading',
    range: RANGES.lfoDepth,
    start: 0.3,
    format: format.percent,
    update,
  });
  // An envelope of its own: with a plucked sound, holding a key would do nothing.
  const env = envelopeDials(
    'bedrading',
    { attack: 0.15, decay: 0.3, sustain: 0.7, release: 0.6 },
    update,
  );
  const probe = options<Probe>({
    label: tr('Meet na'),
    names: { oscillator: tr('Oscillator'), filter: tr('Filter'), vca: 'VCA' },
    start: 'oscillator',
    update,
  });
  const target = options<Target>({
    label: tr('LFO naar'),
    names: { los: tr('Los|kabel'), toonhoogte: tr('Toonhoogte'), filter: tr('Filter') },
    start: 'toonhoogte',
    update,
  });

  function soundPicture(live?: LiveNote): Picture {
    const seconds = 4 / TONE;
    const frequency = live?.frequency ?? TONE;
    const turns = frequency * seconds;
    const raw = sample((x) => 2 * ((x * turns) % 1) - 1);
    const filtered = filteredSawtooth(frequency, cutoff.value, turns);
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
      playSeconds: slowly(turns),
      caption: {
        oscillator: tr('De dikke lijn is de kale zaagtand'),
        filter: tr('De dunne lijn is de zaagtand, de dikke is wat het filter ervan overlaat'),
        vca: tr('De dunne lijn is de zaagtand, de dikke komt uit de VCA, die net opengaat'),
      }[probe.value],
    };
  }

  function notePicture(live?: LiveNote): Picture {
    if (live)
      return {
        lines: [
          { values: live.key, kind: 'in' },
          { values: live.level, kind: 'grens' },
          { values: live.wave.map((v, p) => v * live.level[p]), kind: 'uit' },
        ],
        signals: [live.level, live.gate],
        seconds: LIVE_SECONDS,
        playSeconds: LIVE_SECONDS,
        caption: tr('Jij speelt: de dunne lijn is de gate, de stippellijn de envelope en de dikke het geluid'),
        readings: { noot: pitchLabel(live.note), vca: live.doing },
      };
    const { seconds, letGo, level } = envelope(env.times);
    const opening = sample((x) => level(x * seconds));
    return {
      lines: [
        { values: sample((x) => (x * seconds < letGo ? 1 : -1)), kind: 'in' },
        { values: opening, kind: 'grens' },
        // Far fewer turns than a real tone has, or you would only see a solid block.
        { values: opening.map((v, p) => v * (2 * (((p / POINTS) * 40) % 1) - 1)), kind: 'uit' },
      ],
      signals: [opening, sample((x) => (x * seconds < letGo ? 1 : 0))],
      seconds,
      playSeconds: Math.max(4, seconds),
      caption: tr('Voorbeeld: de dunne lijn is de gate, de stippellijn de envelope en de dikke het geluid'),
      readings: { noot: pitchLabel(57) },
    };
  }

  function movingPicture(live?: LiveNote): Picture {
    const own = page.patch();
    const { seconds, letGo, level } = envelope({
      attack: own.filterAttack,
      decay: own.filterDecay,
      sustain: Math.max(HOLD, own.filterSustain),
      release: own.filterRelease,
    });
    const opening = live?.filter ?? sample((x) => level(x * seconds));
    const wave = live?.lfo ?? sample((x) => 2 * triangle(x * seconds * LFO_RATE + 0.25) - 1);
    const gateRow = live?.gate ?? sample((x) => (x * seconds < letGo ? 1 : 0));
    const depth = target.value === 'filter' ? lfoDepth.value * LFO_OCTAVES : 0;
    const highest = Math.max(1, toFilter.value + depth);
    const fromEnvelope = opening.map((v) => (v * toFilter.value) / highest);
    const fromLfo = wave.map((v) => (v * depth) / highest);
    return {
      lines: [
        { values: fromEnvelope, kind: 'in' },
        { values: fromLfo, kind: 'grens' },
        { values: fromEnvelope.map((v, p) => v + fromLfo[p]), kind: 'uit' },
      ],
      signals: [
        // The diagram has one envelope; while you play, its meter shows the one on the volume.
        live?.level ?? opening,
        gateRow,
        wave.map((v) => (v + 1) / 2),
        sample(() => ({ los: 0, toonhoogte: 1, filter: 2 })[target.value]),
      ],
      seconds: live ? LIVE_SECONDS : seconds,
      playSeconds: live ? LIVE_SECONDS : Math.max(4, seconds, (seconds * LFO_RATE) / 2),
      caption: tr('{0}, bij het filter: de dunne lijn komt van de envelope, de stippellijn van de LFO, de dikke is de som', live ? tr('Jij speelt') : tr('Voorbeeld')),
      readings: { noot: pitchLabel(live?.note ?? 57), vca: live?.doing ?? '' },
    };
  }

  return {
    id: 'samen',
    name: tr('Samen'),
    steps: [
      {
        id: 'geluid',
        name: tr('Geluid'),
        title: tr('Eén weg voor het geluid'),
        text: tr('Het geluid loopt van links naar rechts: de oscillator maakt de golf, het filter haalt er hoge tonen af en de VCA regelt het volume. Elke uitgang gaat naar de volgende ingang. Een ingang vraagt bijna geen stroom, dus het volgende onderdeel trekt het vorige niet leeg.'),
        tryThis: tr('Kies bij Meet na een blokje. Je ziet en hoort het geluid op dat punt.'),
        drawing: audio + audioOut + grounded,
        viewBox: '0 4 340 98',
      },
      {
        id: 'noot',
        name: tr('Een noot spelen'),
        title: tr('Je toets stuurt, het geluid volgt'),
        text: tr('Dikke draden dragen geluid, stippellijnen dragen sturing: spanningen die je niet hoort, maar die aan een knop draaien. Je toets vertelt de oscillator welke noot het is en geeft de envelope het startsein. De envelope zet daarna de VCA open en weer dicht.'),
        tryThis:
          tr('Houd een toets vast: de VCA blijft open tot je loslaat. Zet daarna Sustain op 0%. Nu is een toets alleen nog een startsein, zoals bij een getokkelde snaar.'),
        drawing: audio + played,
        viewBox: '0 4 340 168',
      },
      {
        id: 'beweging',
        name: tr('Beweging'),
        title: tr('Stuurspanningen kun je optellen'),
        text: tr('Een envelope of LFO kan overal heen waar een stuuringang zit. Komen er twee bij hetzelfde onderdeel aan, dan worden ze opgeteld. Zo opent het filter bij elke noot en golft het tegelijk mee met de LFO. Wat je aansluit en hoe ver je het opendraait, bepaalt het karakter van je klank.'),
        tryThis: tr('Zet LFO naar op Filter en draai beide sturingen open. Kijk hoe de som beweegt.'),
        drawing: audio + played + moving,
        viewBox: '0 4 340 224',
      },
    ],
    parts: PARTS,
    controls: [
      { element: cutoff.element, place: 'klank', steps: ['geluid', 'beweging'] },
      { element: toFilter.element, place: 'klank', steps: ['beweging'] },
      { element: lfoDepth.element, place: 'klank', steps: ['beweging'] },
      ...[env.attack, env.decay, env.sustain, env.release].map(
        ({ element }): Topic['controls'][number] => ({
          element,
          place: 'klank',
          steps: ['noot'],
        }),
      ),
      { element: probe.element, place: 'plaatje', steps: ['geluid'] },
      { element: target.element, place: 'plaatje', steps: ['beweging'] },
    ],
    follows: (step) => (step === 'geluid' ? 'toon' : 'tijd'),
    picture: (step, live) =>
      step === 'geluid'
        ? soundPicture(live)
        : step === 'noot'
          ? notePicture(live)
          : movingPicture(live),
    experiment: (step) => ({
      patch: (own) => {
        if (step === 'noot') return onVolume(own, env.times);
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
          // A plucked sound would die out while you hold the key and watch.
          ampSustain: Math.max(0.6, own.ampSustain),
          filterSustain: Math.max(HOLD, own.filterSustain),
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
          tr('Wat je hoort is een zaagtand tot aan het gekozen punt. Het plaatje toont de toon van je toets. De VCA blijft wel altijd werken, anders zou de toon nooit ophouden.'),
        noot: tr('Zodra je speelt, volgt het schema je laatste toets. Je hoort je eigen klank met de envelope van dit scherm, en ziet hoe ver die nu openstaat. In een klassieke analoge synth zijn dit spanningen op draden, deze app rekent ze uit. De golf is veel trager getekend dan de toon, anders zag je één gevuld vlak.'),
        beweging:
          tr('Wat je hoort is je eigen klank, met de cutoff en de sturing van dit scherm. Het schema volgt je laatste toets, op ware snelheid, en de noot klinkt door tot je loslaat.'),
      })[step]!,
    screen: 'spectrum',
  };
}
