import { RANGES } from './patch';
import {
  type EnvelopeTimes,
  Path,
  attackResistance,
  envelope,
  fallResistance,
  sample,
} from './signals';
import {
  GLYPHS,
  type Text,
  block,
  capacitor,
  control,
  glow,
  ground,
  label,
  part,
  reading,
  resistor,
  supply,
  terminal,
  when,
  wire,
} from './symbols';
import { LIVE_SECONDS } from './live';
import { GROUND, type Page, SUPPLY, type Topic, envelopeDials, format, onVolume } from './topic';
import { tr } from './i18n';

const PARTS: Record<string, Text> = {
  voeding: SUPPLY,
  aarde: GROUND,
  toets: {
    title: tr('Toets'),
    text: tr('Je toets stuurt alleen een aan/uit-signaal, de gate. Zolang je indrukt staat die aan, en dat bedient de schakelaar. Hoe hoog of laag de toets is, maakt voor de envelope niets uit.'),
    tryThis: tr('Houd een toets vast en laat los. Kijk hoe de schakelaar omgaat.'),
  },
  attack: {
    title: tr('Attackweerstand'),
    text: tr('Langs deze weerstand loopt de condensator vol. Een grote weerstand laat weinig stroom door, dus dan zwelt de klank langzaam aan. De knop Attack op een synth is deze weerstand.'),
    tryThis: tr('Draai aan Attack en kijk naar de waarde bij de weerstand.'),
  },
  decay: {
    title: tr('Decayweerstand'),
    text: tr('Langs deze weerstand zakt de spanning van de piek naar het sustainniveau. Ook hier geldt: grote weerstand, langzame beweging.'),
    tryThis: tr('Zet Sustain laag en draai aan Decay. Zo maak je een plof of een lange uitloop.'),
  },
  release: {
    title: tr('Releaseweerstand'),
    text: tr('Als je de toets loslaat, loopt de condensator hierlangs leeg naar aarde. Eerst snel en dan steeds langzamer, want er is steeds minder spanning die de stroom duwt.'),
    tryThis: tr('Zet Release hoog en laat een toets los.'),
  },
  sustain: {
    title: tr('Sustainspanning'),
    text: tr('Dit is geen weerstand maar een vaste spanning, die je met een knop kiest. Daarom is sustain een hoogte en geen tijd.'),
    tryThis: tr('Zet Sustain op 100%. Dan valt er niets te zakken en doet Decay niets meer.'),
  },
  schakelaar: {
    title: tr('Schakelaar'),
    text: tr('Je toets bedient deze schakelaar. Indrukken verbindt de condensator met de bovenste weg, loslaten met de onderste. In een echte synth zijn het transistors, en die schakelen bij de piek ook zelf door naar decay.'),
    tryThis: tr('Zet het beeld stil en sleep door de grafiek. Je ziet welke weg open staat.'),
  },
  condensator: {
    title: tr('Condensator'),
    text: tr('Hetzelfde vat als in het filter, maar honderd keer groter. Daardoor duurt vullen geen duizendsten van een seconde, maar tienden of hele seconden.'),
    tryThis: tr('De balk is de spanning die straks het volume of het filter bestuurt.'),
  },
  uitgang: {
    title: tr('Uitgang'),
    text: tr('Deze spanning hoor je zelf niet. Hij draait als een onzichtbare hand aan een andere schakeling, zoals het volume (VCA) of het filter.'),
    tryThis: tr('Bij VCA zie je wat er met deze spanning gebeurt.'),
  },
};

const lane = (y: number, name: string) =>
  wire(`M24 ${y}H50M82 ${y}H112`) +
  resistor(50, y, name) +
  `<circle class="joint" cx="112" cy="${y}" r="2.5"/>`;
const arm = (y: number) => wire(`M150 76L114 ${y}`);
const common = (middle: string, arms: string) =>
  [
    supply(24, 34),
    wire('M24 34V40'),
    lane(40, 'attack'),
    reading(92, 28, 'attack', 'start'),
    middle,
    lane(112, 'release'),
    reading(92, 130, 'release', 'start'),
    wire('M24 112V124'),
    ground(24, 124),
    part(
      'schakelaar',
      [116, 44, 38, 64],
      `<circle class="joint" cx="150" cy="76" r="2.5"/>${arms}`,
    ),
    wire('M150 76H226'),
    capacitor(172, 76, 0),
    terminal('uitgang', 230, 76),
    label(230, 58, tr('uit')),
    block('toets', 184, 28, GLYPHS.toets),
    glow(2, control('M184 28H150V62', 150, 70, 'neer')),
  ].join('');

const simple = common('', when(1, Path.Release, arm(112)) + when(1, Path.Attack, arm(40)));
const full = common(
  lane(76, 'decay') +
    part(
      'sustain',
      [6, 62, 32, 28],
      '<circle class="terminal" cx="22" cy="76" r="8"/>' + label(22, 80.5, 'S'),
    ) +
    reading(92, 70, 'decay', 'start'),
  when(1, Path.Release, arm(112)) + when(1, Path.Attack, arm(40)) + when(1, Path.Decay, arm(76)),
);

export function envelopeTopic(page: Page): Topic {
  const { attack, decay, sustain, release } = envelopeDials(
    'schakeling',
    { attack: 0.25, decay: 0.4, sustain: 0.4, release: 0.6 },
    page.update,
  );
  const times = (step: string): EnvelopeTimes => ({
    attack: attack.value,
    decay: step === 'adsr' ? decay.value : RANGES.ampDecay.min,
    sustain: step === 'adsr' ? sustain.value : 1,
    release: release.value,
  });

  return {
    id: 'envelope',
    name: tr('Envelope'),
    steps: [
      {
        id: 'ar',
        name: tr('Attack en release'),
        title: tr('Een envelope is langzaam vullen en legen'),
        text: tr('Druk je een toets in, dan loopt de condensator vol via de bovenste weerstand. Laat je los, dan loopt hij leeg via de onderste. Zijn spanning is de envelope. De knoppen Attack en Release zijn dus twee weerstanden: hoe groter, hoe langzamer.'),
        tryThis: tr('Zet Attack hoog, houd een toets vast en hoor de klank aanzwellen.'),
        drawing: simple,
        viewBox: '0 6 250 156',
      },
      {
        id: 'adsr',
        name: tr('Decay en sustain'),
        title: tr('Een derde weg voor decay en sustain'),
        text: tr('Zodra de condensator vol is, schakelt de schakeling zelf door naar de middelste weg. Die eindigt niet op nul, maar op een spanning die jij kiest: sustain. De decayweerstand bepaalt hoe snel hij daarheen zakt. Pas bij loslaten gaat de onderste weg open.'),
        tryThis:
          tr('Zet Sustain op 0% en Decay kort. Je klank wordt een tik, hoe lang je ook vasthoudt.'),
        drawing: full,
        viewBox: '0 6 250 156',
      },
    ],
    parts: PARTS,
    controls: [
      { element: attack.element, place: 'klank' },
      { element: decay.element, place: 'klank', steps: ['adsr'] },
      { element: sustain.element, place: 'klank', steps: ['adsr'] },
      { element: release.element, place: 'klank' },
    ],
    follows: () => 'tijd',
    picture(step, live) {
      const readings = {
        attack: format.ohms(attackResistance(attack.value)),
        decay: format.ohms(fallResistance(decay.value)),
        release: format.ohms(fallResistance(release.value)),
      };
      if (live) {
        const held = step === 'adsr' && live.age > attack.value ? Path.Decay : Path.Attack;
        const now = live.pressed ? held : Path.Release;
        return {
          lines: [
            { values: live.key, kind: 'in' },
            { values: live.level.map((v) => 2 * v - 1), kind: 'uit' },
          ],
          signals: [live.level, sample(() => now), live.gate],
          seconds: LIVE_SECONDS,
          playSeconds: LIVE_SECONDS,
          caption: tr('Jij speelt: de dunne lijn is je toets, de dikke de envelope'),
          readings,
        };
      }
      const { seconds, letGo, level, path } = envelope(times(step));
      return {
        lines: [
          { values: sample((x) => (x * seconds < letGo ? 1 : -1)), kind: 'in' },
          { values: sample((x) => 2 * level(x * seconds) - 1), kind: 'uit' },
        ],
        signals: [
          sample((x) => level(x * seconds)),
          // Without a decay the switch simply stays up while you hold the key.
          sample((x) => {
            const now = path(x * seconds);
            return step === 'ar' && now === Path.Decay ? Path.Attack : now;
          }),
          sample((x) => (x * seconds < letGo ? 1 : 0)),
        ],
        seconds,
        playSeconds: Math.max(4, seconds),
        caption: tr('Voorbeeld: de dunne lijn is je toets, de dikke de spanning op de condensator'),
        readings,
      };
    },
    experiment: (step) => ({ patch: (own) => onVolume(own, times(step)) }),
    heard:
      tr('Wat je hoort is je eigen klank, met deze envelope op het volume. Het schema volgt je laatste toets, op ware snelheid. De app laat de attack in een rechte lijn stijgen, een echte condensator iets boller.'),
    screen: 'golf',
  };
}
