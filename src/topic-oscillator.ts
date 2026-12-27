import { type Patch, type Wave, withoutFilter } from './patch';
import { emptying, oscillatorCurrent, sample, sawtooth } from './signals';
import {
  GLYPHS,
  type Text,
  block,
  capacitor,
  control,
  currentSource,
  ground,
  joint,
  label,
  part,
  reading,
  standingResistor,
  supply,
  terminal,
  triangleBody,
  when,
  wire,
} from './symbols';
import { GROUND, type Page, SUPPLY, type Topic, dial, format, slowly } from './topic';
import { tr } from './i18n';

const PARTS: Record<string, Text> = {
  voeding: SUPPLY,
  aarde: GROUND,
  stroombron: {
    title: tr('Stroombron'),
    text: tr('Laat steeds evenveel stroom door, hoe vol de condensator ook is. Daardoor stijgt de spanning in een rechte lijn. Met alleen een weerstand zou hij steeds langzamer stijgen en krijg je een bolle golf.'),
    tryThis: tr('Speel verschillende toetsen en kijk naar de waarde bij de stroombron.'),
  },
  toets: {
    title: tr('Toets'),
    text: tr('Elke toets geeft zijn eigen spanning, en die bepaalt hoeveel stroom de stroombron doorlaat. Een octaaf hoger geeft twee keer zoveel stroom, dus de condensator is twee keer zo snel vol.'),
    tryThis: tr('Speel een lage en een hoge toets en kijk naar de stroom.'),
  },
  condensator: {
    title: tr('Condensator'),
    text: tr('Het vat dat steeds volloopt. Meer stroom vult hem sneller, dus dan begint hij vaker opnieuw en klinkt de toon hoger.'),
    tryThis: tr('De balk ernaast laat zien hoe vol hij is.'),
  },
  schakelaar: {
    title: tr('Schakelaar'),
    text: tr('Sluit de condensator heel even kort, zodat hij in één klap leegloopt. In een echte synth is dit een transistor, want geen mens kan honderden keren per seconde schakelen.'),
    tryThis: tr('Hij gaat dicht bij elke steile val van de dikke lijn.'),
  },
  wachter: {
    title: tr('Vergelijker'),
    text: tr('Vergelijkt de condensator met een vaste spanning van 5 volt. Is die bereikt, dan geeft hij de schakelaar het teken om te legen.'),
    tryThis: tr('De stippellijn in de grafiek is die grens van 5 volt.'),
  },
  zaagtand: {
    title: tr('De zaagtand uit stap 1'),
    text: tr('Dit blokje is de hele schakeling van de eerste stap. Veel synthesizers maken één golf en leiden de andere vormen daarvan af. Zo blijven ze vanzelf gelijk gestemd.'),
    tryThis: tr('De dunne lijn in de grafiek is deze zaagtand.'),
  },
  vergelijker: {
    title: tr('Vergelijker'),
    text: tr('Kijkt alleen of de zaagtand boven of onder de grens zit. Boven de grens is de uitgang hoog, eronder laag. Iets daartussen bestaat niet.'),
    tryThis:
      tr('De grens ligt hier in het midden. Schuif je hem op, dan wordt de blokgolf smaller: dat heet pulsbreedte.'),
  },
  omkeerder: {
    title: tr('Omkeerder'),
    text: tr('Maakt van plus min en van min plus. De dalende helft van de zaagtand wordt zo een stijgende.'),
    tryThis: tr('Het rondje aan de punt van de driehoek betekent: omgekeerd.'),
  },
  diode: {
    title: tr('Diode'),
    text: tr('Laat stroom maar in één richting door, zoals een klep. Van de twee wegen wint steeds die met de hoogste spanning. Zo wordt de onderste helft van de zaagtand omhoog gevouwen.'),
    tryThis: tr('De punt van het pijltje wijst de kant op waar de stroom heen mag.'),
  },
  weerstand: {
    title: tr('Weerstand'),
    text: tr('Trekt de uitgang omlaag als geen van beide diodes hem omhoog duwt. Zonder deze weg naar aarde bleef de spanning op zijn hoogste punt hangen.'),
    tryThis: tr('Kijk hoe de dikke lijn ook weer netjes daalt.'),
  },
  uitgang: {
    title: tr('Uitgang'),
    text: tr('De golf die naar het filter gaat.'),
    tryThis: tr('De dikke lijn in de grafiek is deze spanning.'),
  },
};

const saw = [
  block('toets', -62, 50, GLYPHS.toets),
  label(-40, 83, tr('Toets')),
  control('M-18 50H28', 36, 50, 'rechts'),
  supply(50, 28),
  wire('M50 28V34M50 66V84H226'),
  currentSource(50, 34),
  reading(72, 54, 'stroom', 'start'),
  capacitor(50, 84, 0),
  joint(120, 84),
  wire('M120 84V100M120 128V146'),
  part(
    'schakelaar',
    [98, 94, 34, 40],
    `<circle class="joint" cx="120" cy="100" r="2.5"/><circle class="joint" cx="120" cy="128" r="2.5"/>` +
      when(1, 0, wire('M120 128L106 104')) +
      when(1, 1, wire('M120 128V100')),
  ),
  ground(120, 146),
  joint(205, 84),
  wire('M205 84V108H186M186 122H200'),
  part('wachter', [158, 94, 32, 42], triangleBody(162, 115, 'links')),
  label(204, 127, '5 V', 'start'),
  wire('M162 115H126', 'signal'),
  terminal('uitgang', 230, 84),
  label(230, 66, tr('uit')),
].join('');

const square = [
  block('zaagtand', 14, 92, GLYPHS.zaagtand),
  wire('M58 92H112M100 108H112M136 100H206'),
  part('vergelijker', [106, 80, 34, 40], triangleBody(136, 100, 'rechts')),
  label(96, 113, tr('grens'), 'end'),
  terminal('uitgang', 210, 100),
  label(210, 82, tr('uit')),
].join('');

const diode = (x: number, y: number) =>
  part(
    'diode',
    [x - 9, y - 16, 34, 32],
    `<path class="body" d="M${x} ${y - 8}V${y + 8}L${x + 14} ${y}Z"/><path class="plate" d="M${x + 15} ${y - 8}V${y + 8}"/>`,
  );
const folded = [
  block('zaagtand', 8, 84, GLYPHS.zaagtand),
  wire('M52 84H72M72 60H136M72 60V108H86M116 108H136M151 60H180V108H151M180 84H226'),
  joint(72, 84),
  joint(180, 84),
  part(
    'omkeerder',
    [80, 90, 40, 36],
    `<path class="body" d="M86 96V120L108 108Z"/><circle class="body" cx="112" cy="108" r="3"/>`,
  ),
  diode(136, 60),
  diode(136, 108),
  joint(200, 84),
  wire('M200 84V98M200 130V146'),
  standingResistor(200, 98),
  ground(200, 146),
  terminal('uitgang', 230, 84),
  label(230, 66, tr('uit')),
].join('');

/** The tone in the picture: the A below middle C. */
const TONE = 220;
const WAVE: Record<string, Wave> = { zaag: 'sawtooth', blok: 'square', vouw: 'triangle' };

export function oscillatorTopic(page: Page): Topic {
  const pitch = dial({
    label: tr('Halve tonen'),
    help: tr('Hoeveel halve tonen de tweede oscillator hoger of lager klinkt dan de eerste. Twaalf is een octaaf.'),
    of: 'schakeling',
    range: { min: -12, max: 24, step: 1 },
    start: 0,
    format: (v) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0'),
    update: page.update,
  });
  const patch =
    (step: string) =>
    (own: Patch): Patch => ({
      ...withoutFilter(own),
      // The second oscillator is the one that can shift in semitones.
      osc1Level: 0,
      osc2Level: 0.8,
      osc2Wave: WAVE[step],
      osc2Semitones: pitch.value,
      osc2Fine: 0,
    });

  return {
    id: 'oscillator',
    name: tr('Oscillator'),
    steps: [
      {
        id: 'zaag',
        name: tr('Zaagtand'),
        title: tr('Vol, leeg en opnieuw'),
        text: tr('Een vaste stroom vult een condensator, dus de spanning stijgt in een rechte lijn. Bij 5 volt klapt een schakelaar dicht en is hij in één keer leeg. Dan begint het opnieuw, honderden keren per seconde. Dat ritme is de toon die je hoort.'),
        tryThis:
          tr('Speel een toets en dan dezelfde een octaaf hoger. Dat vraagt precies twee keer zoveel stroom.'),
        drawing: saw,
        viewBox: '-70 0 316 170',
      },
      {
        id: 'blok',
        name: tr('Blokgolf'),
        title: tr('Een blokgolf is een ja of nee'),
        text: tr('Je hoeft geen nieuwe oscillator te bouwen voor een andere golf. Vraag bij de zaagtand steeds of hij boven een grens zit. Het antwoord is alleen ja of nee, dus de uitgang springt tussen hoog en laag.'),
        tryThis: tr('Vergelijk het spectrum met dat van de zaagtand: om en om valt een boventoon weg.'),
        drawing: square,
        viewBox: '0 50 224 90',
      },
      {
        id: 'vouw',
        name: tr('Driehoek'),
        title: tr('Een driehoek is een gevouwen zaagtand'),
        text: tr('Klap de onderste helft van de zaagtand omhoog, en de scherpe sprong verdwijnt: links en rechts ervan is de spanning dan even hoog. Zonder sprong zijn er veel minder boventonen. Rond je de punten ook nog af, dan heb je bijna een sinus.'),
        tryThis: tr('Wissel tussen Zaagtand en Driehoek terwijl een toon klinkt.'),
        drawing: folded,
        viewBox: '0 34 250 136',
      },
    ],
    parts: PARTS,
    controls: [{ element: pitch.element, place: 'klank' }],
    follows: () => 'toon',
    picture(step, live) {
      const seconds = 4 / TONE;
      const frequency = (live?.frequency ?? TONE) * 2 ** (pitch.value / 12);
      const turns = (x: number) => x * seconds * frequency;
      // Folding only works out if the sawtooth falls at once, so that step leaves out the reset.
      const sawLine = sample((x) => 2 * (step === 'vouw' ? turns(x) % 1 : sawtooth(turns(x))) - 1);
      const lines: ReturnType<Topic['picture']>['lines'] =
        step === 'zaag'
          ? [
              { values: sample(() => 1), kind: 'grens' },
              { values: sawLine, kind: 'uit' },
            ]
          : step === 'blok'
            ? [
                { values: sample(() => 0), kind: 'grens' },
                { values: sawLine, kind: 'in' },
                { values: sawLine.map((v) => (v > 0 ? 1 : -1)), kind: 'uit' },
              ]
            : [
                { values: sawLine, kind: 'in' },
                { values: sawLine.map(Math.abs), kind: 'uit' },
              ];
      return {
        lines,
        signals: [sample((x) => sawtooth(turns(x))), sample((x) => emptying(turns(x)))],
        seconds,
        playSeconds: slowly(turns(1)),
        caption:
          step === 'zaag'
            ? tr('De dikke lijn is de spanning op de condensator')
            : tr('De dunne lijn is de zaagtand, de dikke komt eruit'),
        readings: { stroom: format.amperes(oscillatorCurrent(frequency)) },
      };
    },
    experiment: (step) => ({ patch: patch(step) }),
    heard:
      tr('Wat je hoort is deze golf met het filter helemaal open. Het plaatje volgt de toets die je speelt. De oscillator zelf stopt nooit: dat je de noot hoort ophouden, doet de VCA.'),
    screen: 'spectrum',
  };
}
