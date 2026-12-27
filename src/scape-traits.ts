import { tr } from './i18n';
import type { Range } from './patch';
import {
  type KnobSpec,
  count,
  log,
  milliseconds,
  octaves,
  percent,
  ratio,
  slow,
  spec,
  unit,
} from './scape-knobs';
import type { Family, Shape, TraitKey } from './scape-sounds';

/** A knob that belongs to one sound: what it moves, its name, and what it needs to work. */
export type Trait = [what: string, label: string, needs?: Shape];

const under = (max: number): Range => ({ min: 0, max });
const share = (range: Range) => (v: number) => percent(v / range.max);

interface Kind {
  range: Range;
  format: KnobSpec['format'];
  /** Where the knob leaves the sound as it is, if the sound itself does not say. */
  start: number;
  help: string;
}
const kind = (range: Range, format: Kind['format'], start: number, help: string): Kind => ({
  range,
  format,
  start,
  help,
});

/** What such a knob does. The name on the knob says what that means for its sound. */
export const KINDS: Record<TraitKey, Kind> = {
  rise: kind({ min: 0.005, max: 0.9 }, percent, 0.3, tr('Welk deel van het geluid nodig is om op te komen. Laag begint het meteen, hoog zwelt het langzaam aan.')),
  fall: kind({ min: 0.02, max: 1 }, percent, 0.4, tr('Welk deel van het geluid nodig is om weg te sterven. Laag stopt het plotseling, hoog verdwijnt het geleidelijk.')),
  spread: kind(under(3), octaves, 0, tr('Hoeveel de losse tonen in hoogte van elkaar verschillen. Op nul zijn ze allemaal even hoog.')),
  gusts: kind(log(0.4, 40), slow, 3, tr('Hoe snel de sterkte op en neer gaat. Laag geeft trage golven, hoog een onrustig geflakker.')),
  drift: kind(under(1.5), octaves, 0.3, tr('Hoe ver de klank omhoog en omlaag dwaalt terwijl hij klinkt.')),
  driftRate: kind(log(0.2, 12), ratio, 1, tr('Hoe snel de klank omhoog en omlaag dwaalt.')),
  darken: kind(under(0.95), percent, 0, tr('Hoeveel hoge tonen er onderweg verdwijnen. Hoog eindigt het geluid dof.')),
  rattle: kind(under(70), slow, 0, tr('Hakt de stem in stukjes. Laag hoor je losse stoten, hoog wordt het een rauwe ratel.')),
  breath: kind(under(0.95), percent, 0, tr('Hoeveel ruis er in plaats van toon klinkt. Hoog blijft er bijna alleen lucht over.')),
  sharp: kind(log(1, 14), ratio, 1, tr('Hoe kort elke puls is. Laag vloeien ze in elkaar over, hoog hoor je losse tikken.')),
  passing: kind(unit, percent, 0, tr('Laat het geluid langs je heen gaan: eerst hoger en harder, daarna lager en zachter.')),
  shoot: kind(log(0.008, 0.4), milliseconds, 0.03, tr('Hoe lang elke toon doet over zijn sprong. Laag is een tik, hoog een trage, dikke beweging.')),
  trilling: kind(under(0.2), share(under(0.2)), 0, tr('Laat de toonhoogte snel op en neer trillen.')),
  lengte: kind(log(0.25, 4), ratio, 1, tr('Hoe lang elk onderdeel duurt. Bij × 1,0 klinkt het zoals bedoeld.')),
  pauze: kind(log(0.25, 5), ratio, 1, tr('Hoe lang het stil is tussen de onderdelen. Bij × 1,0 klinkt het zoals bedoeld.')),
  voices: kind({ min: 1, max: 8, step: 1 }, count, 1, tr('Hoeveel stemmen tegelijk klinken. Met meer wordt het voller en breder.')),
  wide: kind(under(2.5), ratio, 1, tr('Hoe ver de tonen van het akkoord uit elkaar liggen. Op nul klinkt er één toon, hoger wordt het wringend en wijd.')),
  damping: kind(under(3), ratio, 0.45, tr('Hoe snel de hoge boventonen verdwijnen. Laag zingt het lang en helder na, hoog klinkt het dof.')),
  hammer: kind(unit, percent, 0, tr('De tik waarmee het geraakt wordt. Laag hoor je alleen de toon, hoog vooral de klap.')),
  pluck: kind(unit, percent, 0, tr('Waar je de snaar tokkelt. Hoog is naar het midden toe: ronder en holler.')),
  clump: kind(unit, percent, 0, tr('Laat de tikjes in groepjes komen, met stiltes ertussen. Op nul zijn ze gelijk verdeeld.')),
  swing: kind({ min: -0.25, max: 0.25 }, percent, 0, tr('Schuift de tussenslagen naar voren of naar achteren. In het midden is het ritme zoals bedoeld.')),
  talk: kind(log(0.35, 3), ratio, 1, tr('Hoe snel er gepraat wordt.')),
  melody: kind(under(1.6), octaves, 0.5, tr('Hoeveel de stem onder het praten omhoog en omlaag gaat. Op nul klinkt hij vlak.')),
  rev: kind({ min: -1.5, max: 1.5 }, octaves, 0, tr('Laat het toerental onderweg oplopen of zakken. In het midden blijft het gelijk.')),
  flock: kind({ min: 1, max: 8, step: 1 }, count, 1, tr('Hoeveel er tegelijk te horen zijn, elk met een eigen toon en moment.')),
  body: kind(unit, percent, 0, tr('Laat iets hols meetrillen met het geluid. Laag is het droog, hoog hoor je vooral de holte.')),
  bed: kind(unit, percent, 0, tr('Legt een zachte ruis onder het geluid. Op nul is die er niet.')),
  crackle: kind(unit, percent, 0, tr('Strooit losse tikjes over het geluid. Hoger zijn het er meer en klinken ze harder.')),
  drive: kind(unit, percent, 0, tr('Overstuurt het geluid. Laag is het schoon, hoog wordt het rauw en vol.')),
  wow: kind(unit, percent, 0, tr('Laat de toonhoogte langzaam zweven, zoals bij een versleten plaat.')),
  far: kind(unit, percent, 0, tr('Hoe ver het geluid weg is. Van ver blijft alleen het doffe deel over.')),
  echoes: kind(unit, percent, 0, tr('Hoe sterk het geluid terugkaatst. Elke herhaling is zachter en doffer.')),
};

/** Families that start somewhere else when the sound does not say. */
const STARTS: Partial<Record<Family, Partial<Record<TraitKey, number>>>> = {
  drone: { rise: 0.3, fall: 0.5 },
  noise: { rise: 0.45, fall: 0.55 },
  drop: { spread: 0.5 },
  call: { rise: 0.3, fall: 0.5 },
  buzz: { rise: 0.25, fall: 0.35, drift: 0.03 },
  ticks: { rise: 0.02, fall: 0.05, spread: 1 },
  thump: { spread: 0.1, drift: 1 },
  voice: { breath: 0.04, trilling: 0.012 },
};

const isTrait = (what: string): what is TraitKey => what in KINDS;

/** The knob for a trait, or null when it is a plain number of the family. */
export function traitKnob([what, label]: Trait, family: Family, shape: Shape): KnobSpec | null {
  if (!isTrait(what)) return null;
  const { range, format, start, help } = KINDS[what];
  const given = { ...shape, voices: shape.chord?.length, trilling: shape.vibrato?.[1] }[what];
  let limits = range;
  // A blow can also bend upwards, as in a splash.
  if (what === 'drift' && family === 'thump') limits = { min: -3, max: 3 };
  if (what === 'voices') limits = { ...range, max: Math.max(range.max, 2 * (given ?? 1)) };
  if (what === 'lengte' && family === 'call') limits = log(0.4, 2.2);
  const from = given ?? STARTS[family]?.[what] ?? start;
  return { ...spec(what, label, limits, format, from), help };
}

/** Three knobs for every sound, on top of those that its family has. */
export const TRAITS: Record<string, Trait[]> = {
  /* Diep en laag */
  dreun: [['helder', tr('Boventonen')], ['drive', tr('Gruis')], ['wow', tr('Golven')]],
  kelder: [['voices', tr('Buizen')], ['bed', tr('Kelderlucht'), { bedAt: 500 }], ['drive', tr('Roest')]],
  schemer: [['voices', tr('Lagen')], ['wide', tr('Ligging')], ['helder', tr('Gloed')]],
  dageraad: [['rise', tr('Opkomst')], ['voices', tr('Lagen')], ['helder', tr('Zonlicht')]],
  onrust: [['wide', tr('Wrijving')], ['drive', tr('Dreiging')], ['crackle', tr('Geritsel'), { crackleAt: 2500 }]],
  hartslag: [['swing', tr('Overslaan')], ['helder', tr('Nabijheid')], ['bed', tr('Bloed'), { bedAt: 260 }]],
  diepedreun: [['crackle', tr('Puin'), { crackleAt: 900 }], ['echoes', tr('Weerkaatsing')], ['drift', tr('Inzakken')]],
  aardbeving: [['gusts', tr('Schokken')], ['crackle', tr('Puin'), { crackleAt: 900 }], ['bed', tr('Stof'), { bedAt: 3000 }]],
  /* Weer */
  gerommel: [['gusts', tr('Grilligheid')], ['rise', tr('Aanrollen')], ['crackle', tr('Kraken'), { crackleAt: 1200 }]],
  donderslag: [['crackle', tr('Kraken'), { crackleAt: 1800 }], ['far', tr('Afstand')], ['darken', tr('Uitrollen')]],
  wind: [['drift', tr('Zwerven')], ['body', tr('Schoorsteen'), { bodyAt: 170 }], ['bed', tr('Bladeren'), { bedAt: 5000 }]],
  bries: [['drift', tr('Draaien')], ['crackle', tr('Blaadjes'), { crackleAt: 4500 }], ['body', tr('Tuinhek'), { bodyAt: 900 }]],
  storm: [['smal', tr('Huilen')], ['crackle', tr('Takken'), { crackleAt: 1400 }], ['bed', tr('Slagregen'), { bedAt: 4500 }]],
  fluitwind: [['drift', tr('Gieren')], ['rollen', tr('Vlagen')], ['bed', tr('Sneeuw'), { bedAt: 6000 }]],
  regen: [['lengte', tr('Druppelgrootte')], ['body', tr('Dak'), { bodyAt: 380 }], ['bed', tr('Ruisen'), { bedAt: 6500 }]],
  motregen: [['crackle', tr('Druppels'), { crackleAt: 3000 }], ['drift', tr('Wind')], ['body', tr('Dakgoot'), { bodyAt: 420 }]],
  tentregen: [['body', tr('Tentdoek'), { bodyAt: 210 }], ['clump', tr('Vlagen')], ['bed', tr('Ruisen'), { bedAt: 4000 }]],
  hagel: [['lengte', tr('Korrelgrootte')], ['body', tr('Autodak'), { bodyAt: 300 }], ['clump', tr('Vlagen')]],
  ijs: [['shoot', tr('IJsdikte')], ['echoes', tr('Meer')], ['crackle', tr('Scheuren'), { crackleAt: 3000 }]],
  /* Water */
  druppels: [['echoes', tr('Grot')], ['shoot', tr('Waterdiepte')], ['spread', tr('Verschil')]],
  beek: [['bed', tr('Stroming'), { bedAt: 1500 }], ['shoot', tr('Waterdiepte')], ['spread', tr('Kiezels')]],
  bubbels: [['tempo', tr('Stijgsnelheid')], ['shoot', tr('Traagheid')], ['spread', tr('Belgrootte')]],
  branding: [['crackle', tr('Schelpen'), { crackleAt: 3500 }], ['rise', tr('Aanrollen')], ['darken', tr('Terugloop')]],
  deining: [['bed', tr('Schuim'), { bedAt: 4000 }], ['drift', tr('Golfslag')], ['body', tr('Romp'), { bodyAt: 130 }]],
  waterval: [['crackle', tr('Spatten'), { crackleAt: 2500 }], ['body', tr('Kloof'), { bodyAt: 250 }], ['bed', tr('Nevel'), { bedAt: 8000 }]],
  plons: [['crackle', tr('Spetters'), { crackleAt: 2600 }], ['drift', tr('Waterdiepte')], ['echoes', tr('Put')]],
  klotsen: [['body', tr('Bootromp'), { bodyAt: 240 }], ['shoot', tr('Traagheid')], ['bed', tr('Schuim'), { bedAt: 2500 }]],
  stroomversnelling: [['crackle', tr('Spatten'), { crackleAt: 2500 }], ['smal', tr('Nauwte')], ['drift', tr('Kolken')]],
  onderwater: [['body', tr('Duikhelm'), { bodyAt: 330 }], ['drift', tr('Stroming')], ['crackle', tr('Garnalen'), { crackleAt: 4000 }]],
  /* Vuur en aarde */
  geknisper: [['clump', tr('Knetteren')], ['bed', tr('Gloed'), { bedAt: 350 }], ['lengte', tr('Vochtig hout')]],
  vlammen: [['crackle', tr('Knetteren'), { crackleAt: 3500 }], ['drift', tr('Dansen')], ['body', tr('Schouw'), { bodyAt: 150 }]],
  knap: [['crackle', tr('Splinters'), { crackleAt: 5000 }], ['drift', tr('Breuk')], ['duur', tr('Blokdikte')]],
  stenen: [['lengte', tr('Steengrootte')], ['clump', tr('Lawine')], ['bed', tr('Gruis'), { bedAt: 2500 }]],
  zand: [['smal', tr('Fluiten')], ['gusts', tr('Windstoten')], ['crackle', tr('Korrels'), { crackleAt: 6500 }]],
  bladeren: [['lengte', tr('Bladgrootte')], ['clump', tr('Windstoten')], ['bed', tr('Wind'), { bedAt: 700 }]],
  lava: [['shoot', tr('Taaiheid')], ['drive', tr('Hitte')], ['bed', tr('Sissen'), { bedAt: 5000 }]],
  takkraak: [['clump', tr('Splijten')], ['lengte', tr('Takdikte')], ['body', tr('Holle stam'), { bodyAt: 420 }]],
  /* Vogels */
  vogel: [['trilling', tr('Triller')], ['pauze', tr('Rust')], ['flock', tr('Vogels')]],
  mus: [['flock', tr('Zwerm')], ['vlot', tr('Haast')], ['rattle', tr('Ratel')]],
  merel: [['pauze', tr('Rust')], ['trilling', tr('Triller')], ['echoes', tr('Tuinmuur')]],
  nachtegaal: [['rattle', tr('Ratel')], ['vlot', tr('Haast')], ['echoes', tr('Bos')]],
  koekoek: [['echoes', tr('Bos')], ['breath', tr('Heesheid')], ['lengte', tr('Aanhouden')]],
  uil: [['trilling', tr('Beven')], ['breath', tr('Adem')], ['echoes', tr('Bos')]],
  duif: [['rattle', tr('Koeren')], ['breath', tr('Adem')], ['flock', tr('Duiven')]],
  meeuw: [['flock', tr('Zwerm')], ['drive', tr('Schelheid')], ['far', tr('Afstand')]],
  kraai: [['rattle', tr('Krassen')], ['breath', tr('Schorheid')], ['flock', tr('Kraaien')]],
  specht: [['body', tr('Holle stam'), { bodyAt: 500 }], ['lengte', tr('Zacht hout')], ['echoes', tr('Bos')]],
  tropisch: [['trilling', tr('Triller')], ['rattle', tr('Ratel')], ['flock', tr('Vogels')]],
  haan: [['breath', tr('Schorheid')], ['lengte', tr('Uithaal')], ['echoes', tr('Erf')]],
  ganzen: [['flock', tr('Vlucht|ganzen')], ['breath', tr('Gesis')], ['pauze', tr('Rust')]],
  /* Dieren */
  wolf: [['flock', tr('Roedel')], ['echoes', tr('Bergen')], ['breath', tr('Adem')]],
  hond: [['body', tr('Grootte'), { bodyAt: 260 }], ['drive', tr('Kwaadheid')], ['echoes', tr('Straat')]],
  kat: [['trilling', tr('Klagen')], ['rattle', tr('Spinnen')], ['lengte', tr('Aandringen')]],
  spinnen: [['breath', tr('Adem')], ['body', tr('Buik'), { bodyAt: 140 }], ['sharp', tr('Ratel')]],
  koe: [['breath', tr('Adem')], ['body', tr('Grootte'), { bodyAt: 220 }], ['flock', tr('Kudde')]],
  schaap: [['rattle', tr('Mekkeren')], ['trilling', tr('Beven')], ['flock', tr('Kudde')]],
  kikker: [['rattle', tr('Ratel')], ['body', tr('Keelzak'), { bodyAt: 1150 }], ['flock', tr('Vijver')]],
  boomkikker: [['flock', tr('Koor')], ['pauze', tr('Rust')], ['rattle', tr('Ratel')]],
  walvis: [['echoes', tr('Zeediepte')], ['trilling', tr('Beven')], ['lengte', tr('Lange adem')]],
  dolfijn: [['rattle', tr('Klikken')], ['pauze', tr('Rust')], ['flock', tr('School')]],
  olifant: [['rattle', tr('Schetteren')], ['breath', tr('Slurf')], ['body', tr('Grootte'), { bodyAt: 180 }]],
  aap: [['flock', tr('Groep')], ['breath', tr('Hijgen')], ['vlot', tr('Opwinding')]],
  grom: [['breath', tr('Adem')], ['body', tr('Grootte'), { bodyAt: 130 }], ['drive', tr('Dreiging')]],
  vleermuis: [['clump', tr('Jagen')], ['lengte', tr('Tikduur')], ['spread', tr('Zwenken')]],
  /* Insecten */
  krekel: [['flock', tr('Krekels')], ['breath', tr('Raspen')], ['drift', tr('Onrust')]],
  sprinkhaan: [['drift', tr('Onrust')], ['flock', tr('Veld')], ['sharp', tr('Schrapen')]],
  cicade: [['rev', tr('Opzwepen')], ['breath', tr('Zinderen')], ['flock', tr('Bomen')]],
  bij: [['passing', tr('Langsvliegen')], ['drift', tr('Zigzag')], ['flock', tr('Zwerm')]],
  mug: [['passing', tr('Langs je oor')], ['drift', tr('Zoeken')], ['flock', tr('Muggen')]],
  bijenkorf: [['flock', tr('Volk')], ['drift', tr('Onrust')], ['body', tr('Korf'), { bodyAt: 210 }]],
  kever: [['passing', tr('Langsvliegen')], ['drift', tr('Slingeren')], ['drive', tr('Zwaarte')]],
  /* Metaal en glas */
  gong: [['hammer', tr('Klopper')], ['helder', tr('Boventonen')], ['wow', tr('Zweven')]],
  kerkklok: [['hammer', tr('Klepel')], ['helder', tr('Boventonen')], ['far', tr('Afstand')]],
  klokjes: [['tempo', tr('Rinkelen')], ['damping', tr('Demping')], ['spread', tr('Ontstemming')]],
  windgong: [['tempo', tr('Wind')], ['hammer', tr('Klepel')], ['damping', tr('Demping')]],
  klankschaal: [['wow', tr('Zingen')], ['hammer', tr('Klopper')], ['helder', tr('Boventonen')]],
  glas: [['body', tr('Vulling'), { bodyAt: 700 }], ['hammer', tr('Tik')], ['damping', tr('Glasdikte')]],
  scherven: [['tempo', tr('Klap')], ['spread', tr('Splinters')], ['crackle', tr('Gruis'), { crackleAt: 6500 }]],
  glinster: [['tempo', tr('Strooien')], ['spread', tr('Verspreiding')], ['echoes', tr('Naklank')]],
  ketting: [['spread', tr('Schakels')], ['damping', tr('Roest')], ['hammer', tr('Rammelen')]],
  aambeeld: [['hammer', tr('Hamer')], ['swing', tr('Nastuiteren')], ['damping', tr('IJzerdikte')]],
  koebel: [['damping', tr('Blikdikte')], ['tempo', tr('Grazen')], ['flock', tr('Kudde')]],
  pijp: [['body', tr('Holle buis'), { bodyAt: 260 }], ['hammer', tr('Klap')], ['echoes', tr('Hal')]],
  /* Instrumenten */
  harp: [['duur', tr('Uitklinken')], ['pluck', tr('Plukplaats')], ['tempo', 'Tempo']],
  gitaar: [['body', tr('Klankkast'), { bodyAt: 105 }], ['pluck', tr('Plukplaats')], ['tempo', tr('Tokkelen')]],
  luit: [['body', tr('Klankkast'), { bodyAt: 190 }], ['pluck', tr('Plukplaats')], ['wow', tr('Buigen')]],
  koto: [['wow', tr('Buigen')], ['pluck', tr('Plukplaats')], ['duur', tr('Uitklinken')]],
  contrabas: [['body', tr('Klankkast'), { bodyAt: 95 }], ['tempo', tr('Lopen')], ['pluck', tr('Plukplaats')]],
  kalimba: [['body', tr('Kalebas'), { bodyAt: 320 }], ['drive', tr('Zoemringen')], ['damping', tr('Demping')]],
  marimba: [['hammer', tr('Stok')], ['body', tr('Buizen'), { bodyAt: 280 }], ['damping', tr('Demping')]],
  speeldoos: [['wow', tr('Slappe veer')], ['hammer', tr('Tandjes')], ['body', tr('Kistje'), { bodyAt: 700 }]],
  bamboefluit: [['breath', tr('Adem')], ['trilling', tr('Vibrato')], ['lengte', tr('Lange adem')]],
  panfluit: [['breath', tr('Adem')], ['trilling', tr('Vibrato')], ['echoes', tr('Bergen')]],
  hoorn: [['drive', tr('Schetteren')], ['breath', tr('Adem')], ['echoes', tr('Dal')]],
  orgel: [['voices', tr('Registers')], ['bed', tr('Blaasbalg'), { bedAt: 900 }], ['wow', tr('Tremulant')]],
  handtrom: [['drift', tr('Velspanning')], ['crackle', tr('Ringetjes'), { crackleAt: 5500 }], ['swing', tr('Swing')]],
  pauk: [['drift', tr('Pedaal')], ['helder', tr('Harde stok')], ['body', tr('Ketel|pauk'), { bodyAt: 190 }]],
  houtblok: [['body', tr('Holte'), { bodyAt: 600 }], ['hammer', tr('Stok')], ['spread', tr('Blokken')]],
  regenstok: [['lengte', tr('Zaadjes')], ['clump', tr('Kantelen')], ['body', tr('Buis'), { bodyAt: 450 }]],
  /* Stemmen */
  koor: [['voices', tr('Zangers')], ['trilling', tr('Vibrato')], ['breath', tr('Adem')]],
  engelen: [['voices', tr('Engelen')], ['breath', tr('IJlheid')], ['rise', tr('Neerdalen')]],
  monniken: [['voices', tr('Monniken')], ['trilling', tr('Vibrato')], ['body', tr('Kapel'), { bodyAt: 160 }]],
  sirene: [['trilling', tr('Vibrato')], ['breath', tr('Zeelucht')], ['echoes', tr('Rotsen')]],
  geroezemoes: [['voices', tr('Mensen')], ['talk', tr('Praattempo')], ['crackle', tr('Glazen'), { crackleAt: 3200 }]],
  mompelaar: [['talk', tr('Praattempo')], ['melody', tr('Intonatie')], ['breath', tr('Fluisteren')]],
  gefluister: [['gusts', tr('Lettergrepen')], ['driftRate', tr('Haast')], ['flock', tr('Fluisteraars')]],
  spoken: [['wide', tr('Valsheid')], ['breath', tr('Zuchten')], ['wow', tr('Zweven')]],
  neurien: [['trilling', tr('Vibrato')], ['breath', tr('Adem')], ['lengte', tr('Lange adem')]],
  /* Mensen en huis */
  voetstappen: [['body', tr('Houten vloer'), { bodyAt: 170 }], ['swing', tr('Mank lopen')], ['echoes', tr('Gang')]],
  sneeuwstappen: [['lengte', tr('Sneeuwdiepte')], ['crackle', tr('Korst'), { crackleAt: 4500 }], ['swing', tr('Knerpen')]],
  klok: [['swing', tr('Scheef hangen')], ['body', tr('Klokkenkast'), { bodyAt: 300 }], ['lengte', tr('Tandrad')]],
  klop: [['body', tr('Dikke deur'), { bodyAt: 150 }], ['helder', tr('Knokkels')], ['echoes', tr('Gang')]],
  deur: [['sharp', tr('Roest')], ['drift', tr('Zwaai')], ['body', tr('Zwaar hout'), { bodyAt: 300 }]],
  dichtslaan: [['crackle', tr('Ruiten'), { crackleAt: 3800 }], ['drift', tr('Zwaarte')], ['echoes', tr('Trappenhuis')]],
  vloer: [['sharp', tr('Kraken|vloer')], ['drift', tr('Doorbuigen')], ['body', tr('Holle vloer'), { bodyAt: 140 }]],
  kopjes: [['damping', tr('Porselein')], ['spread', tr('Servies')], ['hammer', tr('Lepels')]],
  toetsenbord: [['clump', tr('Woorden')], ['lengte', tr('Toetsdiepte')], ['body', tr('Bureau'), { bodyAt: 240 }]],
  ketel: [['rise', tr('Koken')], ['breath', tr('Stoom')], ['rev', tr('Druk|ketel')]],
  plaat: [['bed', tr('Groefruis'), { bedAt: 4000 }], ['clump', tr('Krassen|plaat')], ['lengte', tr('Stof')]],
  ademen: [['rise', tr('Inademen')], ['drift', tr('Diepte')], ['body', tr('Neus'), { bodyAt: 1100 }]],
  bladzijde: [['gusts', tr('Ritselen')], ['crackle', tr('Kreukels'), { crackleAt: 5500 }], ['rise', tr('Omslaan')]],
  /* Stad en reizen */
  verkeer: [['bed', tr('Nat wegdek'), { bedAt: 5000 }], ['gusts', tr('Onrust')], ['body', tr('Tunnel'), { bodyAt: 130 }]],
  auto: [['passing', tr('Voorbijrijden')], ['breath', tr('Banden')], ['rev', tr('Optrekken')]],
  brommer: [['rev', tr('Gas geven')], ['passing', tr('Voorbijrijden')], ['drive', tr('Uitlaat')]],
  claxon: [['lengte', tr('Ongeduld')], ['drive', tr('Schelheid')], ['body', tr('Tunnel'), { bodyAt: 300 }]],
  ambulance: [['far', tr('Afstand')], ['trilling', tr('Wankelen')], ['echoes', tr('Straat')]],
  fietsbel: [['tempo', tr('Duim')], ['damping', tr('Roest')], ['hammer', tr('Tik')]],
  tram: [['tempo', tr('Haast')], ['damping', tr('Demping')], ['echoes', tr('Straat')]],
  trein: [['swing', tr('Wielafstand')], ['bed', tr('Rails'), { bedAt: 1200 }], ['body', tr('Brug'), { bodyAt: 120 }]],
  stoomfluit: [['bed', tr('Stoom'), { bedAt: 4500 }], ['voices', tr('Pijpen')], ['echoes', tr('Dal')]],
  scheepshoorn: [['breath', tr('Stoom')], ['rev', tr('Wegzakken')], ['echoes', tr('Haven')]],
  vliegtuig: [['rollen', tr('Turbulentie')], ['body', tr('Straalmotor'), { bodyAt: 240 }], ['darken', tr('Wegvliegen')]],
  helikopter: [['sharp', tr('Wiekslag')], ['breath', tr('Luchtstroom')], ['passing', tr('Langsvliegen')]],
  hoeven: [['hammer', tr('Hoefijzer')], ['swing', tr('Galop')], ['body', tr('Poort'), { bodyAt: 420 }]],
  vuurwerk: [['crackle', tr('Vonkenregen'), { crackleAt: 6000 }], ['drift', tr('Klap')], ['echoes', tr('Stad')]],
  spoorbel: [['hammer', tr('Klepel')], ['swing', tr('Ritme')], ['damping', tr('Demping')]],
  /* Machines */
  trafo: [['drive', tr('Belasting')], ['crackle', tr('Vonken'), { crackleAt: 4500 }], ['wow', tr('Zweven')]],
  ventilator: [['breath', tr('Lucht')], ['rev', tr('Op toeren')], ['body', tr('Schacht'), { bodyAt: 160 }]],
  motor: [['rev', tr('Vaart')], ['breath', tr('Uitlaat')], ['body', tr('Romp'), { bodyAt: 90 }]],
  stoom: [['crackle', tr('Spetters'), { crackleAt: 3000 }], ['fall', tr('Leeglopen')], ['body', tr('Pijp'), { bodyAt: 900 }]],
  zuiger: [['swing', tr('Slag')], ['lengte', tr('Puffen')], ['body', tr('Ketel'), { bodyAt: 230 }]],
  tandwielen: [['spread', tr('Slijtage')], ['lengte', tr('Tandgrootte')], ['body', tr('Kast'), { bodyAt: 500 }]],
  boor: [['rev', tr('Op toeren')], ['breath', tr('Boorgruis')], ['body', tr('Muur'), { bodyAt: 180 }]],
  pers: [['hammer', tr('Klap')], ['bed', tr('Hydrauliek'), { bedAt: 800 }], ['echoes', tr('Hal')]],
  vonken: [['clump', tr('Overslaan|vonken')], ['lengte', tr('Vonkgrootte')], ['bed', tr('Gezoem'), { bedAt: 200 }]],
  koelkast: [['crackle', tr('Flessen'), { crackleAt: 2600 }], ['breath', tr('Compressor')], ['drive', tr('Ouderdom')]],
  /* Ruimte en elektronisch */
  sonar: [['echoes', tr('Zeebodem')], ['bed', tr('Zee'), { bedAt: 400 }], ['wow', tr('Stroming')]],
  laser: [['tempo', tr('Vuurtempo')], ['drive', tr('Lading')], ['echoes', tr('Ruimteschip')]],
  computer: [['pauze', tr('Rekentijd')], ['drive', tr('Ouderdom')], ['body', tr('Kast'), { bodyAt: 500 }]],
  morse: [['lengte', tr('Streepjes')], ['bed', tr('Ether'), { bedAt: 2200 }], ['trilling', tr('Wankelen')]],
  robot: [['pauze', tr('Denktijd')], ['rattle', tr('Storing')], ['body', tr('Blik'), { bodyAt: 800 }]],
  warp: [['drive', tr('Motoren')], ['bed', tr('Straal'), { bedAt: 1200 }], ['verhouding', tr('Kleur')]],
  ufo: [['driftRate', tr('Zwalken')], ['passing', tr('Langsvliegen')], ['flock', tr('Vloot')]],
  kristal: [['tempo', tr('Strooien')], ['sprong', tr('Vallen')], ['echoes', tr('Leegte')]],
  wezen: [['sprong', tr('Vraagtoon')], ['spread', tr('Stemming')], ['drive', tr('Kwaadheid')]],
  radio: [['gusts', tr('Zoeken')], ['crackle', tr('Storing'), { crackleAt: 2500 }], ['body', tr('Luidspreker'), { bodyAt: 700 }]],
  alarm: [['pauze', tr('Tussenpoos')], ['drive', tr('Urgentie')], ['echoes', tr('Gang')]],
  leegte: [['wow', tr('Zweven')], ['bed', tr('Zonnewind'), { bedAt: 2500 }], ['verhouding', tr('Kleur')]],
  data: [['clump', tr('Pakketjes')], ['spread', tr('Bandbreedte')], ['lengte', tr('Bitduur')]],
  theremin: [['trilling', tr('Vibrato')], ['lengte', tr('Lange tonen')], ['drive', tr('Radiobuizen')]],
  arcade: [['drive', tr('Luidspreker')], ['trilling', tr('Bibber')], ['echoes', tr('Hal')]],
};
