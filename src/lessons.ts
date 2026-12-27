import type { App, State, ViewId } from './app';
import { COLUMNS, BLOCK, type Free, grid, nameNotes, together } from './free';
import { type Section, energy } from './arrange';
import { chordTones, plain, roleOf, sameChord, scaleOf } from './harmony';
import { PRESETS } from './presets';
import { type Loop, type PartId, STEPS, STEPS_PER_BAR, type Song, barOf } from './song';
import { tr } from './i18n';

export interface Progress {
  now: State;
  /** How things were when this step began. */
  before: State;
  loop: Loop;
  part: PartId;
  /** The keys held down on the piano. */
  held: number[];
  heldBefore: number[];
  /** Sixteenths heard since this step began. */
  heard: number;
  /** Sections heard since this step began, in order, with their number of sixteenths. */
  sections: { id: string; steps: number }[];
}

export interface Step {
  text: string;
  done: (p: Progress) => boolean;
  /** Shown once it is done: what you just heard or did. */
  after: string;
  action?: { label: string; run: (app: App) => void };
}

export interface Lesson {
  id: string;
  view: ViewId;
  part?: PartId;
  title: string;
  /** Why the lesson cannot start in this song, if so. */
  missing?: (song: Song) => string | null;
  /** Puts something ready before the first step. */
  prepare?: (app: App) => void;
  steps: Step[];
  /** What to remember. */
  lesson: string;
}

/** First chorus that has another kind of section before it. */
export function firstChorus(sections: Section[]): number {
  return sections.findIndex(
    (s, i) => i > 0 && s.kind === 'refrein' && sections[i - 1].kind !== 'refrein',
  );
}

const LAST_BARS = 2;
const playTransition = (app: App) => {
  const { sections } = app.song;
  const i = firstChorus(sections);
  if (i < 1) return;
  const before = sections[i - 1];
  app.looper.stop();
  app.play(before.id, (before.bars - LAST_BARS) * STEPS_PER_BAR);
};
const heardTransition = ({ now, sections }: Progress) => {
  const i = firstChorus(now.song.sections);
  if (i < 1) return false;
  const at = sections.findIndex((s) => s.id === now.song.sections[i - 1].id);
  return (
    at >= 0 && sections.slice(at + 1).some((s) => s.id === now.song.sections[i].id && s.steps >= 32)
  );
};
const transition = { label: tr('Speel de overgang'), run: playTransition };
const beforeChorus = (song: Song): Section | undefined =>
  song.sections[firstChorus(song.sections) - 1];
const needsChorus = (song: Song) =>
  firstChorus(song.sections) > 0
    ? null
    : tr('Deze les heeft een refrein nodig met een ander deel ervoor. Kies eerst een vorm bij "Begin met een vorm".');

const playLoop = {
  label: tr('Speel af'),
  run: (app: App) => {
    app.keepPlaying();
  },
};
const heardLoop = (p: Progress) => p.heard >= STEPS;
const listen = (text: string, after: string): Step => ({
  text,
  done: heardLoop,
  after,
  action: playLoop,
});

/** Two bars of the playground. */
const listenFree = (text: string, after: string): Step => ({
  text,
  done: (p) => p.heard >= 2 * STEPS_PER_BAR,
  after,
  action: playLoop,
});
/** Puts a composition ready in the playground, always on the home chord. */
const lay =
  (rows: Free['grid'], changes: Partial<Free> = {}) =>
  (app: App) =>
    app.setFree({
      ...app.free,
      chord: plain(0),
      voicing: 'grond',
      wander: false,
      random: { links: false, rechts: false },
      duo: null,
      grid: rows,
      ...changes,
    });
const uses = (free: Free, id: keyof Free['grid']) => free.grid[id].includes('x');
/** 3 for a dark chord, 4 for a light one. */
const thirdOf = ({ key, chord }: Free) => {
  const [root, third] = chordTones(key, chord);
  return (third - root + 12) % 12;
};
const nameOf = (p: Progress) => (p.held.length > 2 ? nameNotes(p.now.free.key, p.held) : null);

const patchOf = (p: Progress, part: PartId) => p.now.sounds[part].patch;
const bare = (part: PartId) => (app: App) => {
  const preset = PRESETS.find((p) => p.id === 'kaal')!;
  const patch = { ...preset.patch, volume: app.sounds[part].patch.volume };
  app.setState({ ...app.state, sounds: { ...app.sounds, [part]: { preset, patch } } });
};
const inKey = (p: Progress, note: number) => scaleOf(p.now.song.key).includes(note % 12);
const inChord = (p: Progress, start: number, note: number) =>
  chordTones(p.now.song.key, p.loop.chords[barOf(start)]).includes(note % 12);

/** The first section that is not a chorus: the easiest place to hear a filter open. */
const opener = (song: Song) => song.sections.find((s) => s.kind !== 'refrein');
const playOpener = {
  label: tr('Speel dit deel'),
  run: (app: App) => {
    const section = opener(app.song);
    app.looper.stop();
    if (section) app.play(section.id);
  },
};
const heardOpener = (p: Progress) => {
  const section = opener(p.now.song);
  const heard = p.sections.find((s) => s.id === section?.id)?.steps ?? 0;
  // Nearly the whole section, but the last sixteenths may be cut off by the next one.
  return !!section && heard >= section.bars * STEPS_PER_BAR - 4;
};
const openerIs = (brightness: Section['brightness']) => (p: Progress) =>
  opener(p.now.song)?.brightness === brightness;

export const LESSONS: Lesson[] = [
  {
    id: 'sparen',
    view: 'opbouw',
    title: tr('Spaar iets op voor het refrein'),
    missing: needsChorus,
    steps: [
      {
        text: tr('Luister naar de overgang naar het eerste refrein. Hoeveel groter wordt het?'),
        done: heardTransition,
        after: tr('Onthoud dit verschil. Je gaat het nu groter maken zonder het refrein aan te raken.'),
        action: transition,
      },
      {
        text: tr('Zet in het deel vóór het refrein een laag uit, of het ritme een stand lager.'),
        done: ({ now, before }) => {
          const [a, b] = [beforeChorus(now.song), beforeChorus(before.song)];
          return !!a && !!b && energy(a) < energy(b);
        },
        after: tr('Het blok ervoor is nu lager. Het refrein lijkt daardoor hoger.'),
      },
      {
        text: tr('Luister nog eens naar de overgang.'),
        done: heardTransition,
        after: tr('Het refrein is niet veranderd, en toch komt het harder binnen.'),
        action: transition,
      },
    ],
    lesson:
      tr('Groot klinkt alleen groot naast klein. Wil je meer impact, haal dan eerst iets weg uit het deel ervoor.'),
  },
  {
    id: 'laatste-maat',
    view: 'opbouw',
    title: tr('Kondig het refrein aan'),
    missing: needsChorus,
    steps: [
      {
        text: tr('Kies het deel vóór het eerste refrein en zet Laatste maat op "Speelt door".'),
        done: ({ now }) => beforeChorus(now.song)?.ending === 'door',
        after: tr('Nu verandert er niets tot het refrein begint.'),
      },
      {
        text: tr('Luister naar de overgang.'),
        done: heardTransition,
        after: tr('Het refrein valt binnen zonder waarschuwing. Dat kan, maar je mist spanning.'),
        action: transition,
      },
      {
        text: tr('Kies nu een andere laatste maat: bas en ritme weg, een halve maat stil, of een roffel.'),
        done: ({ now }) => (beforeChorus(now.song)?.ending ?? 'door') !== 'door',
        after: tr('Een maat voor het refrein gebeurt er nu iets.'),
      },
      {
        text: tr('Luister opnieuw. Probeer daarna gerust ook de andere twee.'),
        done: heardTransition,
        after: tr('Je oor merkt dat er iets komt, en wil het horen.'),
        action: transition,
      },
    ],
    lesson:
      tr('Een overgang werkt als er vlak ervoor iets verandert. Weglaten werkt vaak net zo goed als toevoegen.'),
  },
  {
    id: 'oplopend',
    view: 'opbouw',
    title: tr('Laat een deel groeien'),
    missing: (song) => (opener(song) ? null : tr('Deze les heeft een deel nodig dat geen refrein is.')),
    steps: [
      {
        text: tr('Kies het eerste deel van je nummer dat geen refrein is, en zet Helderheid op "Donker".'),
        done: openerIs('donker'),
        after: tr('Het filter staat nu verder dicht, het hele deel lang.'),
      },
      {
        text: tr('Luister naar dat deel.'),
        done: heardOpener,
        after: tr('Het klinkt gedempt, en aan het eind nog net zo als aan het begin.'),
        action: playOpener,
      },
      {
        text: tr('Zet Helderheid op "Oplopend".'),
        done: openerIs('oplopend'),
        after: tr('Het filter gaat nu langzaam open. De noten blijven precies gelijk.'),
      },
      {
        text: tr('Luister weer, tot het einde van het deel.'),
        done: heardOpener,
        after: tr('Zonder één extra noot voelt het alsof het ergens naartoe gaat.'),
        action: playOpener,
      },
    ],
    lesson:
      tr('Beweging hoeft niet uit nieuwe noten te komen. Een klank die langzaam opengaat, bouwt ook spanning op.'),
  },
  {
    id: 'thuis-spanning',
    view: 'harmonie',
    title: tr('Thuiskomen of doorrollen'),
    steps: [
      {
        text: tr('Klik op maat 4 en kies een akkoord uit de groep Thuis.'),
        done: (p) => roleOf(p.now.song.key, p.loop.chords[3]) === 'home',
        after: tr('De loop eindigt nu thuis.'),
      },
      listen(
        tr('Luister een hele loop. Let op het moment waarop hij opnieuw begint.'),
        tr('De loop klinkt af. Bij de herhaling begint er iets nieuws.'),
      ),
      {
        text: tr('Kies in maat 4 nu een akkoord uit de groep Spanning.'),
        done: (p) => roleOf(p.now.song.key, p.loop.chords[3]) === 'tension',
        after: tr('De loop eindigt nu open.'),
      },
      listen(
        tr('Luister weer een hele loop.'),
        tr('De laatste maat duwt je terug naar het begin. De loop blijft rollen.'),
      ),
    ],
    lesson: tr('Eindig met spanning als een loop moet doorgaan, en thuis als een stuk klaar is.'),
  },
  {
    id: 'ligging',
    view: 'harmonie',
    part: 'akkoorden',
    title: tr('Vloeiend van akkoord naar akkoord'),
    steps: [
      {
        text: tr('Klik op maat 2 en zet Ligging op "Grond". Doe hetzelfde bij maat 3.'),
        done: (p) => p.loop.chords[1].inversion === 0 && p.loop.chords[2].inversion === 0,
        after:
          tr('De laagste noot is nu de grondtoon. Kijk in de pianorol hoe de blokken verspringen.'),
      },
      listen(
        tr('Luister een hele loop.'),
        tr('De akkoorden verplaatsen zich als geheel. Dat kan hoekig klinken.'),
      ),
      {
        text: tr('Zet beide maten terug op "Vloeiend".'),
        done: (p) => p.loop.chords[1].inversion === 'auto' && p.loop.chords[2].inversion === 'auto',
        after: tr('Dezelfde akkoorden, maar elke stem neemt nu de kortste weg.'),
      },
      listen(
        tr('Luister nog eens.'),
        tr('De overgangen klinken rustiger, terwijl de akkoorden dezelfde zijn.'),
      ),
    ],
    lesson:
      tr('Een akkoord mag zijn noten in elke volgorde stapelen. Kleine stappen klinken vloeiend, sprongen vallen op.'),
  },
  {
    id: 'melodie',
    view: 'harmonie',
    part: 'melodie',
    title: tr('Rust en wrijving in een melodie'),
    steps: [
      {
        text: tr('Zorg dat er op de eerste tel van alle vier de maten een noot staat die bij het akkoord hoort: een volle noot.'),
        done: (p) =>
          [0, 1, 2, 3].every((bar) => {
            const first = p.loop.melodie.filter((n) => n.start === bar * STEPS_PER_BAR);
            return first.length > 0 && first.every((n) => inChord(p, n.start, n.note));
          }),
        after: tr('Op de zware tel klinkt de melodie nu in rust.'),
      },
      {
        text: tr('Zorg dat er tussen de tellen in ook een lichte noot staat: wel in de toonsoort, niet in het akkoord.'),
        done: (p) =>
          p.loop.melodie.some(
            (n) => n.start % 8 !== 0 && inKey(p, n.note) && !inChord(p, n.start, n.note),
          ),
        after: tr('Zo\'n noot wringt even en lost dan op in de volgende.'),
      },
      listen(
        tr('Luister een hele loop.'),
        tr('De volle noten dragen de melodie, de lichte noten brengen haar in beweging.'),
      ),
    ],
    lesson:
      tr('Zet akkoordnoten op de zware tellen en gebruik andere noten om van de een naar de ander te lopen.'),
  },
  {
    id: 'bas-bouwen',
    view: 'synthesizer',
    part: 'bas',
    title: tr('Bouw een bas uit één golf'),
    prepare: bare('bas'),
    steps: [
      listen(
        tr('De bas staat nu op de klank Kaal. Luister hoe die klinkt.'),
        tr('Schel en vlak: alle boventonen klinken, de hele tijd.'),
      ),
      {
        text: tr('Draai de cutoff omlaag tot onder 400 Hz.'),
        done: (p) => patchOf(p, 'bas').cutoff < 400,
        after: tr('De scherpte is weg. Nu is de klank wel dof.'),
      },
      {
        text: tr('Zet Beweging bij het filter op 2 octaven of meer.'),
        done: (p) => patchOf(p, 'bas').filterEnvAmount >= 2,
        after: tr('Elke noot opent het filter nu even.'),
      },
      {
        text: tr('Zet bij de filterenvelope de decay onder 300 ms en de sustain onder 30%.'),
        done: (p) => patchOf(p, 'bas').filterDecay < 0.3 && patchOf(p, 'bas').filterSustain < 0.3,
        after: tr('Het filter klapt snel weer dicht. Dat hoor je als een aanslag.'),
      },
      listen(tr('Luister een hele loop.'), tr('Elke noot heeft nu een kop en een rond lijf.')),
    ],
    lesson: tr('Een bas krijgt zijn aanslag vaak van het filter, niet van het volume.'),
  },
  {
    id: 'pad-bouwen',
    view: 'synthesizer',
    part: 'akkoorden',
    title: tr('Maak een brede, zachte pad'),
    prepare: bare('akkoorden'),
    steps: [
      {
        text: tr('De akkoorden staan op de klank Kaal. Zet het niveau van oscillator 2 op 50% of hoger.'),
        done: (p) => patchOf(p, 'akkoorden').osc2Level >= 0.5,
        after: tr('Twee dezelfde golven. Het klinkt vooral harder.'),
      },
      {
        text: tr('Draai Fijn bij oscillator 2 naar een waarde tussen 6 en 20 cent, omhoog of omlaag.'),
        done: (p) => {
          const fine = Math.abs(patchOf(p, 'akkoorden').osc2Fine);
          return fine >= 6 && fine <= 20;
        },
        after: tr('De golven schuiven langs elkaar. Dat zweven maakt de klank breed.'),
      },
      {
        text: tr('Zet bij de volume-envelope de attack boven 300 ms en de release boven 700 ms.'),
        done: (p) =>
          patchOf(p, 'akkoorden').ampAttack > 0.3 && patchOf(p, 'akkoorden').ampRelease > 0.7,
        after: tr('De akkoorden komen nu zacht op en lopen in elkaar over.'),
      },
      {
        text: tr('Draai de cutoff tussen 400 Hz en 2 kHz, zodat er ruimte blijft voor de melodie.'),
        done: (p) => {
          const { cutoff } = patchOf(p, 'akkoorden');
          return cutoff >= 400 && cutoff <= 2000;
        },
        after: tr('De pad zakt naar de achtergrond, waar hij hoort.'),
      },
      listen(tr('Luister een hele loop.'), tr('Van één kale golf naar een klanktapijt, met vier knoppen.')),
    ],
    lesson:
      tr('Breedte komt van twee golven die net niet gelijk zijn. Zachtheid komt van een langzame attack.'),
  },
  {
    id: 'vibrato',
    view: 'synthesizer',
    part: 'melodie',
    title: tr('Breng een melodie tot leven'),
    steps: [
      {
        text: tr('Zet het doel van de LFO op Toonhoogte.'),
        done: (p) => patchOf(p, 'melodie').lfoTarget === 'pitch',
        after: tr('De LFO beweegt nu de toonhoogte van elke noot.'),
      },
      {
        text: tr('Zet de diepte op 40% of hoger. Overdrijf maar even.'),
        done: (p) => patchOf(p, 'melodie').lfoDepth >= 0.4,
        after: tr('Dit is te veel, en daardoor hoor je precies wat hij doet.'),
        action: playLoop,
      },
      {
        text: tr('Zet de snelheid tussen 4 en 7 Hz en breng de diepte terug tot onder 20%, maar niet op nul.'),
        done: (p) => {
          const { lfoRate, lfoDepth } = patchOf(p, 'melodie');
          return lfoRate >= 4 && lfoRate <= 7 && lfoDepth > 0.01 && lfoDepth < 0.2;
        },
        after: tr('Dit is ongeveer het vibrato van een zanger.'),
      },
      listen(tr('Luister een hele loop.'), tr('De noten zijn dezelfde, maar ze staan niet meer stil.')),
    ],
    lesson:
      tr('Zoek een effect door het te overdrijven, en draai het dan terug tot je het nog net mist als het weg is.'),
  },
  {
    id: 'samen-na-elkaar',
    view: 'vrij',
    title: tr('Tegelijk of na elkaar'),
    prepare: lay(BLOCK),
    steps: [
      listenFree(
        tr('Grondtoon en akkoord liggen in de eerste kolom. Wat in één kolom ligt, klinkt tegelijk. Luister.'),
        tr('Eén blok, zoals je op een piano alle vingers samen neerzet.'),
      ),
      {
        text: tr('Leg de akkoordtonen nu elk in een eigen kolom, zodat er nooit twee tegelijk beginnen.'),
        done: ({ now }) => {
          const counts = together(now.free, 'akkoorden');
          return Math.max(...counts) === 1 && counts.filter(Boolean).length >= 3;
        },
        after: tr('Je hebt een gebroken akkoord gemaakt.'),
      },
      listenFree(tr('Luister weer.'), tr('Dezelfde tonen, en toch beweegt het. Rust werd beweging.')),
      {
        text: tr('Verander de volgorde: haal minstens één akkoordtoon weg en zet hem in een andere kolom.'),
        done: ({ now, before }) =>
          (['a1', 'a3', 'a5', 'a7'] as const).some(
            (id) => uses(now.free, id) && now.free.grid[id] !== before.free.grid[id],
          ),
        after: tr('Hoger, lager, of door elkaar: elke volgorde wordt een ander wijsje.'),
      },
    ],
    lesson:
      tr('Een akkoord is een voorraad tonen. Jij kiest welke samen vallen en welke op elkaar wachten.'),
  },
  {
    id: 'bas-grond',
    view: 'vrij',
    title: tr('De grondtoon legt de basis'),
    prepare: lay(BLOCK),
    steps: [
      listenFree(
        tr('Helemaal onderin klinkt de grondtoon. Luister hoe vast dit staat.'),
        tr('Dit is de stevigste ligging.'),
      ),
      {
        text: tr('Haal onderin de grondtoon weg en leg de terts ervoor in de plaats.'),
        done: ({ now }) => uses(now.free, 'b3') && !uses(now.free, 'b1'),
        after: tr('Het akkoord zelf is niet veranderd, alleen de onderste toon.'),
      },
      listenFree(tr('Luister.'), tr('Het leunt nu voorover. Het wil ergens heen.')),
      {
        text: tr('Probeer onderin ook de kwint, zonder de terts en de grondtoon.'),
        done: ({ now }) => uses(now.free, 'b5') && !uses(now.free, 'b3') && !uses(now.free, 'b1'),
        after: tr('Met de kwint onderin klinkt het alsof er een slot aankomt.'),
      },
      listenFree(
        tr('Luister, en leg daarna gerust de grondtoon weer terug.'),
        tr('Eén toon onderin kleurt alles erboven.'),
      ),
    ],
    lesson: tr('Je oor bouwt vanaf de laagste toon. Verander die en het hele akkoord voelt anders.'),
  },
  {
    id: 'terts',
    view: 'vrij',
    title: tr('Eén toon maakt licht of donker'),
    prepare: lay(BLOCK),
    steps: [
      {
        text: tr('Haal de terts uit het akkoord, zodat alleen grondtonen en kwint overblijven.'),
        done: ({ now }) =>
          !uses(now.free, 'a3') &&
          !uses(now.free, 'b3') &&
          !uses(now.free, 'm3') &&
          uses(now.free, 'a5'),
        after: tr('Wat overblijft is een lege kwint.'),
      },
      listenFree(tr('Luister.'), tr('Open en stoer, maar vrolijk of droevig is het niet.')),
      {
        text: tr('Leg de terts terug.'),
        done: ({ now }) => uses(now.free, 'a3'),
        after: tr('De kleur is terug.'),
      },
      {
        text: tr('Kies een akkoord met een andere kleur: van een met een kleine m naar een zonder, of andersom.'),
        done: ({ now, before }) => thirdOf(now.free) !== thirdOf(before.free),
        after: tr('De terts ligt nu een halve toon anders ten opzichte van de grondtoon.'),
      },
      listenFree(
        tr('Wissel een paar keer tussen die twee akkoorden.'),
        tr('Majeur en mineur schelen maar één halve toon.'),
      ),
    ],
    lesson:
      tr('Grondtoon en kwint geven stevigheid. De terts bepaalt of een akkoord licht of donker is.'),
  },
  {
    id: 'vijf-vingers',
    view: 'vrij',
    title: tr('Een wijsje met vijf vingers'),
    prepare: lay(grid({ b1: 'x...x...', a1: 'x.......', a3: 'x.......', a5: 'x.......' })),
    steps: [
      {
        text: tr('Leg in de bovenste vijf rijen een wijsje van minstens drie tonen, nooit twee tegelijk.'),
        done: ({ now }) => {
          const counts = together(now.free, 'melodie');
          return Math.max(...counts) === 1 && counts.filter(Boolean).length >= 3;
        },
        after: tr('Alsof je rechterhand op vijf toetsen ligt.'),
      },
      listenFree(tr('Luister.'), tr('De linkerhand draagt, de rechterhand zingt.')),
      {
        text: tr('Druk nu op een ander akkoord, en laat het wijsje staan.'),
        done: ({ now, before }) => !sameChord(now.free.chord, before.free.chord),
        after: tr('Je hele hand is opgeschoven, met hetzelfde wijsje eronder.'),
      },
      listenFree(
        tr('Speel een paar akkoorden achter elkaar.'),
        tr('Het wijsje herken je, maar elk akkoord geeft het een ander gezicht.'),
      ),
    ],
    lesson: tr('Een simpel wijsje dat met de akkoorden meeschuift, klinkt al snel als een liedje.'),
  },
  {
    id: 'hangen',
    view: 'vrij',
    title: tr('Laat een toon hangen en oplossen'),
    prepare: lay(grid({ b1: 'x.......', a1: 'x.......', a5: 'x.......' }), { pedal: false }),
    steps: [
      {
        text: tr('Leg in de melodie de kwart op het eerste moment. Laat de terts nog weg.'),
        done: ({ now }) =>
          now.free.grid.m4[0] === 'x' && !uses(now.free, 'm3') && !uses(now.free, 'a3'),
        after: tr('De kwart hangt vlak boven de plek waar de terts hoort.'),
      },
      listenFree(tr('Luister.'), tr('Het blijft in de lucht hangen.')),
      {
        text: tr('Leg de terts in de melodie op een later moment.'),
        done: ({ now }) => now.free.grid.m4[0] === 'x' && now.free.grid.m3.indexOf('x') > 0,
        after: tr('De hangende toon mag nu zakken.'),
      },
      listenFree(tr('Luister weer.'), tr('Hoor je de zucht als de kwart naar de terts zakt?')),
      {
        text: tr('Schuif de terts naar een ander moment, zodat het wachten langer of korter duurt.'),
        done: ({ now, before }) => {
          const at = now.free.grid.m3.indexOf('x');
          return at > 0 && at < COLUMNS && at !== before.free.grid.m3.indexOf('x');
        },
        after: tr('Hoe langer het wachten, hoe groter de opluchting.'),
      },
    ],
    lesson:
      tr('Spanning is een toon die ergens anders heen wil. Jij bepaalt hoelang hij moet wachten.'),
  },
  {
    id: 'handen-samen',
    view: 'vrij',
    title: tr('Laat je handen met elkaar praten'),
    prepare: lay(BLOCK),
    steps: [
      {
        text: tr('Klik rechts bij Handen samen op "Vraag en antwoord".'),
        done: ({ now }) => now.free.duo === 'vraag',
        after: tr('De rechterhand speelt vooraan in de maat, de linkerhand erna.'),
      },
      listenFree(
        tr('Luister, en kijk in het raster hoe links het ritme van rechts overneemt.'),
        tr('Twee handen die om de beurt praten, zitten elkaar nooit in de weg.'),
      ),
      {
        text: tr('Kies nu "Spiegel".'),
        done: ({ now }) => now.free.duo === 'spiegel',
        after: tr('Nu spelen ze tegelijk, maar in tegengestelde richting.'),
      },
      listenFree(tr('Luister weer.'), tr('De handen lopen uit elkaar en weer naar elkaar toe.')),
      {
        text: tr('Verander zelf één toon in het raster. De handen blijven dan staan zoals ze zijn.'),
        done: ({ now, before }) => !now.free.duo && now.free.grid !== before.free.grid,
        after: tr('Zo maak je van een vondst iets van jezelf.'),
      },
    ],
    lesson:
      tr('Handen klinken als één geheel wanneer ze iets delen: een ritme, een richting, of de ruimte.'),
  },
  {
    id: 'zelf-stapelen',
    view: 'vrij',
    title: tr('Stapel zelf tonen op de piano'),
    steps: [
      {
        text: tr('Zet onderaan "Noten vasthouden" aan en druk op de piano drie witte toetsen in, steeds met één witte toets ertussen.'),
        done: (p) => nameOf(p) !== null,
        after: tr('Rechts lees je hoe jouw stapel heet.'),
      },
      {
        text: tr('Laat één toon los door hem nog eens aan te klikken, en druk er een vlak naast in.'),
        done: (p) => {
          // Compared with the keys as they were when this step began.
          const now = nameOf(p);
          return now !== null && !p.held.every((n) => p.heldBefore.includes(n));
        },
        after: tr('Eén vinger verschuiven, en het is een ander akkoord.'),
      },
      {
        text: tr('Leg er een vierde toon bij.'),
        done: (p) => p.held.length >= 4,
        after: tr('Meer tonen geven meer kleur, en soms wringt het. Allebei goed.'),
      },
    ],
    lesson: tr('Schuif steeds één vinger op en luister. Zo vinden pianisten hun mooiste akkoorden.'),
  },
];
