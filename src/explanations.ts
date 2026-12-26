import type { LfoTarget, Patch, Wave } from './patch';

export interface Explanation {
  title: string;
  text: string;
  tryThis: string;
}

const envelope = (what: string) => ({
  attack: `Hoe lang het duurt voordat ${what} na het indrukken zijn hoogste punt bereikt.`,
  decay: `Hoe snel ${what} na die piek zakt naar het sustainniveau.`,
  sustain: `Het niveau waarop ${what} blijft zolang je de toets vasthoudt. Dit is een hoogte, geen tijd.`,
  release: `Hoe lang ${what} erover doet om weg te zakken nadat je de toets loslaat.`,
});
const amp = envelope('het volume');
const filter = envelope('het filter');

export const EXPLANATIONS: Record<keyof Patch, Explanation> = {
  osc1Wave: {
    title: 'Golfvorm',
    text: 'De golfvorm is de ruwe grondstof van je klank. Een sinus heeft alleen de grondtoon, een zaagtand zit vol boventonen.',
    tryThis: 'Loop de vier vormen langs en kijk hoeveel pieken er rechts in het spectrum bijkomen.',
  },
  osc1Level: {
    title: 'Niveau oscillator 1',
    text: 'Hoe hard de eerste oscillator in de mix zit.',
    tryThis: 'Zet hem op nul, dan hoor je wat oscillator 2 alleen doet.',
  },
  osc2Wave: {
    title: 'Golfvorm oscillator 2',
    text: 'Een tweede golf naast de eerste maakt de klank voller. Een andere vorm voegt andere boventonen toe.',
    tryThis: 'Combineer een zaagtand op 1 met een blokgolf op 2.',
  },
  osc2Level: {
    title: 'Niveau oscillator 2',
    text: 'Hoe hard de tweede oscillator meeklinkt. Op nul hoor je alleen oscillator 1.',
    tryThis: 'Draai hem langzaam open terwijl het voorbeeld speelt.',
  },
  osc2Semitones: {
    title: 'Toonhoogte oscillator 2',
    text: 'Verschuift oscillator 2 in halve tonen. Twaalf halve tonen is een octaaf.',
    tryThis: 'Zet hem op −12 voor een zwaardere bas, of op +7 voor een kwint.',
  },
  osc2Fine: {
    title: 'Fijnstemming',
    text: 'Stemt oscillator 2 een klein beetje naast oscillator 1. De twee golven zweven dan langs elkaar.',
    tryThis: 'Zet beide op zaagtand, niveau gelijk, en draai naar +10 cent.',
  },
  cutoff: {
    title: 'Cutoff',
    text: 'Het filter laat alles onder deze frequentie door en dempt wat erboven ligt. Lager klinkt doffer, hoger klinkt helderder.',
    tryThis:
      'Draai van laag naar hoog terwijl het voorbeeld speelt. Zo laat je een refrein openbloeien.',
  },
  resonance: {
    title: 'Resonantie',
    text: 'Versterkt de tonen vlak bij de cutoff. Je ziet de curve daar een piek krijgen.',
    tryThis: 'Zet hem op 15 dB en beweeg daarna de cutoff. Dat is het bekende zingende filter.',
  },
  filterEnvAmount: {
    title: 'Filterbeweging',
    text: 'Hoe ver de filterenvelope het filter bij elke noot opent. Op nul doet de filterenvelope niets.',
    tryThis:
      'Zet de cutoff laag en deze knop op 3 octaven. Elke noot krijgt nu een duidelijke aanslag.',
  },
  filterAttack: {
    title: 'Filter: attack',
    text: filter.attack,
    tryThis: 'Een lange attack geeft een klank die langzaam opengaat.',
  },
  filterDecay: {
    title: 'Filter: decay',
    text: filter.decay,
    tryThis: 'Kort geeft een plukkerige aanslag, lang een vloeiende.',
  },
  filterSustain: {
    title: 'Filter: sustain',
    text: filter.sustain,
    tryThis: 'Op nul blijft alleen de aanslag helder.',
  },
  filterRelease: {
    title: 'Filter: release',
    text: filter.release,
    tryThis: 'Je hoort dit alleen als de release van het volume ook lang genoeg is.',
  },
  ampAttack: {
    title: 'Volume: attack',
    text: amp.attack,
    tryThis: 'Kort voor een bas of pluck, een halve seconde of meer voor een pad.',
  },
  ampDecay: {
    title: 'Volume: decay',
    text: amp.decay,
    tryThis: 'Zet sustain op nul en speel met deze knop. Je maakt dan een pluck.',
  },
  ampSustain: {
    title: 'Volume: sustain',
    text: amp.sustain,
    tryThis: 'Op nul sterft de noot uit, ook als je de toets vasthoudt.',
  },
  ampRelease: {
    title: 'Volume: release',
    text: amp.release,
    tryThis: 'Maak hem lang en speel akkoorden. Ze lopen nu in elkaar over.',
  },
  lfoTarget: {
    title: 'Doel van de LFO',
    text: 'Een LFO is een langzame golf die je niet hoort, maar die aan een knop draait. Hier kies je aan welke.',
    tryThis: 'Toonhoogte geeft vibrato, volume geeft tremolo, filter geeft een wah.',
  },
  lfoWave: {
    title: 'Vorm van de LFO',
    text: 'De vorm van de beweging. Een sinus golft vloeiend, een blokgolf springt heen en weer.',
    tryThis: 'Zet het doel op toonhoogte en kies de blokgolf. Dat klinkt als een sirene.',
  },
  lfoRate: {
    title: 'Snelheid van de LFO',
    text: 'Hoeveel keer per seconde de beweging heen en weer gaat.',
    tryThis: 'Ongeveer 0,3 Hz ademt, 5 tot 6 Hz klinkt als vibrato.',
  },
  lfoDepth: {
    title: 'Diepte van de LFO',
    text: 'Hoe sterk de LFO aan zijn doel trekt. Op nul doet hij niets.',
    tryThis: 'Begin bij nul en stop zodra je de beweging net hoort. Dat is vaak genoeg.',
  },
  volume: {
    title: 'Volume',
    text: 'Het volume van het geheel. Het verandert niets aan de klank zelf.',
    tryThis: 'Zet twee klanken even hard voordat je ze vergelijkt. Harder lijkt al snel beter.',
  },
};

export const WAVE_NAMES: Record<Wave, string> = {
  sine: 'Sinus',
  triangle: 'Driehoek',
  sawtooth: 'Zaagtand',
  square: 'Blokgolf',
};

export const TARGET_NAMES: Record<LfoTarget, string> = {
  filter: 'Filter',
  pitch: 'Toonhoogte',
  volume: 'Volume',
};
