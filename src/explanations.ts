import type { LfoTarget, Patch, Wave } from './patch';
import { tr } from './i18n';

export interface Explanation {
  title: string;
  text: string;
  tryThis: string;
}

const envelope = (what: string) => ({
  attack: tr('Hoe lang het duurt voordat {0} na het indrukken zijn hoogste punt bereikt.', what),
  decay: tr('Hoe snel {0} na die piek zakt naar het sustainniveau.', what),
  sustain: tr('Het niveau waarop {0} blijft zolang je de toets vasthoudt. Dit is een hoogte, geen tijd.', what),
  release: tr('Hoe lang {0} erover doet om weg te zakken nadat je de toets loslaat.', what),
});
const amp = envelope(tr('het volume'));
const filter = envelope(tr('het filter'));

export const EXPLANATIONS: Record<keyof Patch, Explanation> = {
  osc1Wave: {
    title: tr('Golfvorm'),
    text: tr('De golfvorm is de ruwe grondstof van je klank. Een sinus heeft alleen de grondtoon, een zaagtand zit vol boventonen.'),
    tryThis: tr('Loop de vier vormen langs en kijk hoeveel pieken er rechts in het spectrum bijkomen.'),
  },
  osc1Level: {
    title: tr('Niveau oscillator 1'),
    text: tr('Hoe hard de eerste oscillator in de mix zit.'),
    tryThis: tr('Zet hem op nul, dan hoor je wat oscillator 2 alleen doet.'),
  },
  osc2Wave: {
    title: tr('Golfvorm oscillator 2'),
    text: tr('Een tweede golf naast de eerste maakt de klank voller. Een andere vorm voegt andere boventonen toe.'),
    tryThis: tr('Combineer een zaagtand op 1 met een blokgolf op 2.'),
  },
  osc2Level: {
    title: tr('Niveau oscillator 2'),
    text: tr('Hoe hard de tweede oscillator meeklinkt. Op nul hoor je alleen oscillator 1.'),
    tryThis: tr('Draai hem langzaam open terwijl het voorbeeld speelt.'),
  },
  osc2Semitones: {
    title: tr('Toonhoogte oscillator 2'),
    text: tr('Verschuift oscillator 2 in halve tonen. Twaalf halve tonen is een octaaf.'),
    tryThis: tr('Zet hem op −12 voor een zwaardere bas, of op +7 voor een kwint.'),
  },
  osc2Fine: {
    title: tr('Fijnstemming'),
    text: tr('Stemt oscillator 2 een klein beetje naast oscillator 1. De twee golven zweven dan langs elkaar.'),
    tryThis: tr('Zet beide op zaagtand, niveau gelijk, en draai naar +10 cent.'),
  },
  cutoff: {
    title: 'Cutoff',
    text: tr('Het filter laat alles onder deze frequentie door en dempt wat erboven ligt. Lager klinkt doffer, hoger klinkt helderder.'),
    tryThis:
      tr('Draai van laag naar hoog terwijl het voorbeeld speelt. Zo laat je een refrein openbloeien.'),
  },
  resonance: {
    title: tr('Resonantie'),
    text: tr('Versterkt de tonen vlak bij de cutoff. Je ziet de curve daar een piek krijgen.'),
    tryThis: tr('Zet hem op 15 dB en beweeg daarna de cutoff. Dat is het bekende zingende filter.'),
  },
  filterEnvAmount: {
    title: tr('Filterbeweging'),
    text: tr('Hoe ver de filterenvelope het filter bij elke noot opent. Op nul doet de filterenvelope niets.'),
    tryThis:
      tr('Zet de cutoff laag en deze knop op 3 octaven. Elke noot krijgt nu een duidelijke aanslag.'),
  },
  filterAttack: {
    title: tr('Filter: attack'),
    text: filter.attack,
    tryThis: tr('Een lange attack geeft een klank die langzaam opengaat.'),
  },
  filterDecay: {
    title: tr('Filter: decay'),
    text: filter.decay,
    tryThis: tr('Kort geeft een plukkerige aanslag, lang een vloeiende.'),
  },
  filterSustain: {
    title: tr('Filter: sustain'),
    text: filter.sustain,
    tryThis: tr('Op nul blijft alleen de aanslag helder.'),
  },
  filterRelease: {
    title: tr('Filter: release'),
    text: filter.release,
    tryThis: tr('Je hoort dit alleen als de release van het volume ook lang genoeg is.'),
  },
  ampAttack: {
    title: tr('Volume: attack'),
    text: amp.attack,
    tryThis: tr('Kort voor een bas of pluck, een halve seconde of meer voor een pad.'),
  },
  ampDecay: {
    title: tr('Volume: decay'),
    text: amp.decay,
    tryThis: tr('Zet sustain op nul en speel met deze knop. Je maakt dan een pluck.'),
  },
  ampSustain: {
    title: tr('Volume: sustain'),
    text: amp.sustain,
    tryThis: tr('Op nul sterft de noot uit, ook als je de toets vasthoudt.'),
  },
  ampRelease: {
    title: tr('Volume: release'),
    text: amp.release,
    tryThis: tr('Maak hem lang en speel akkoorden. Ze lopen nu in elkaar over.'),
  },
  lfoTarget: {
    title: tr('Doel van de LFO'),
    text: tr('Een LFO is een langzame golf die je niet hoort, maar die aan een knop draait. Hier kies je aan welke.'),
    tryThis: tr('Toonhoogte geeft vibrato, volume geeft tremolo, filter geeft een wah.'),
  },
  lfoWave: {
    title: tr('Vorm van de LFO'),
    text: tr('De vorm van de beweging. Een sinus golft vloeiend, een blokgolf springt heen en weer.'),
    tryThis: tr('Zet het doel op toonhoogte en kies de blokgolf. Dat klinkt als een sirene.'),
  },
  lfoRate: {
    title: tr('Snelheid van de LFO'),
    text: tr('Hoeveel keer per seconde de beweging heen en weer gaat.'),
    tryThis: tr('Ongeveer 0,3 Hz ademt, 5 tot 6 Hz klinkt als vibrato.'),
  },
  lfoDepth: {
    title: tr('Diepte van de LFO'),
    text: tr('Hoe sterk de LFO aan zijn doel trekt. Op nul doet hij niets.'),
    tryThis: tr('Begin bij nul en stop zodra je de beweging net hoort. Dat is vaak genoeg.'),
  },
  volume: {
    title: tr('Volume'),
    text: tr('Het volume van het geheel. Het verandert niets aan de klank zelf.'),
    tryThis: tr('Zet twee klanken even hard voordat je ze vergelijkt. Harder lijkt al snel beter.'),
  },
};

export const WAVE_NAMES: Record<Wave, string> = {
  sine: tr('Sinus'),
  triangle: tr('Driehoek'),
  sawtooth: tr('Zaagtand'),
  square: tr('Blokgolf'),
};

export const TARGET_NAMES: Record<LfoTarget, string> = {
  filter: tr('Filter'),
  pitch: tr('Toonhoogte'),
  volume: tr('Volume'),
};
