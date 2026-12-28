import type { ViewId } from './app';
import { el } from './controls';
import type { PartView } from './start-view';
import { tr } from './i18n';

/** What a page is for, and four things you can do there. */
const GUIDES: Record<PartView, { goal: string; actions: [what: string, how: string][] }> = {
  opbouw: {
    goal: tr('Hier maak je van losse loops een heel nummer.'),
    actions: [
      [tr('Zet delen op een rij'), tr('Begin met een vorm of voeg een deel toe. Sleep een deel om het te verplaatsen.')],
      [tr('Kies wie er speelt'), tr('Klik in een deel de bas, akkoorden, melodie of het ritme aan of uit.')],
      [tr('Stel een deel bij'), tr('Klik een deel aan en kies de lengte, de loop, de helderheid en hoe het eindigt.')],
      [tr('Luister'), tr('Speel het hele nummer af, of herhaal één deel tot het klopt.')],
    ],
  },
  harmonie: {
    goal: tr('Hier maak je een loop van vier maten, met akkoorden, bas en melodie.'),
    actions: [
      [tr('Kies akkoorden'), tr('Klik een maat aan en kies een akkoord, of begin met een bekende reeks.')],
      [tr('Teken noten'), tr('Kies onderin bas of melodie en klik in het raster. Dubbelklik wist een noot.')],
      [tr('Vraag een voorstel'), tr('Laat de app een bas of melodie bedenken en pas die daarna aan.')],
      [tr('Maak meer loops'), tr('Maak een kopie en verander die, bijvoorbeeld voor je refrein.')],
    ],
  },
  synthesizer: {
    goal: tr('Hier geef je de bas, de akkoorden en de melodie elk een eigen klank.'),
    actions: [
      [tr('Kies een partij'), tr('Onderin kies je van welke partij je de klank verandert.')],
      [tr('Begin met een klank'), tr('Neem bijvoorbeeld Pad of Lead en werk vanaf daar verder.')],
      [tr('Draai aan de knoppen'), tr('Sleep omhoog of omlaag. Rechtsboven lees je wat een knop doet.')],
      [tr('Hoor en zie het'), tr('Speel af of speel zelf op de piano, en volg de golf en het spectrum.')],
    ],
  },
  elektronica: {
    goal: tr('Hier zie je hoe een analoge synth vanbinnen werkt. Je nummer verandert er niet door.'),
    actions: [
      [tr('Kies een onderdeel'), tr('Bekijk de oscillator, het filter, de envelope, de VCA of de LFO, of alles samen.')],
      [tr('Klik in het schema'), tr('Bij elk onderdeel lees je wat het doet.')],
      [tr('Speel een toets'), tr('Het schema en de grafiek volgen wat je speelt.')],
      [tr('Zet het beeld stil'), tr('Sleep door de grafiek om alles rustig te bekijken.')],
    ],
  },
  vrij: {
    goal: tr('Hier probeer je van alles uit, los van je nummer.'),
    actions: [
      [tr('Kies een patroon'), tr('Kies er een voor je linker- en rechterhand, of laat de app dobbelen.')],
      [tr('Wissel het akkoord'), tr('Klik op een groot akkoord of druk op een cijfertoets, ook tijdens het spelen.')],
      [tr('Vul zelf het raster'), tr('Klik vakjes aan. Wat in dezelfde kolom staat, klinkt tegelijk.')],
      [tr('Speel mee'), tr('Gebruik de piano onderin. Toetsen met een stip horen bij het akkoord.')],
    ],
  },
  soundscaping: {
    goal: tr('Hier bouw je een landschap van geluid dat vanzelf doorspeelt, los van je nummer.'),
    actions: [
      [tr('Kies een landschap'), tr('Neem een kant-en-klaar landschap of begin leeg, en druk op Start.')],
      [tr('Voeg geluiden toe'), tr('Zoek ze uit in de lijst. Ze klinken op willekeurige momenten.')],
      [tr('Vorm elk geluid'), tr('Draai aan de knoppen van een geluid en geef het een na-effect dat je zelf instelt.')],
      [tr('Kijk erbij'), tr('Open het beeld in een eigen venster. Het beweegt mee met wat je hoort.')],
    ],
  },
  modulair: {
    goal: tr('De sequencer zegt wanneer iets begint. Het instrument maakt de klank. De kabel verbindt die twee.'),
    actions: [
      [tr('Zet stappen aan'), tr('Klik vakjes aan en druk op Start. Elk spoor geeft een trigger op de stappen die aanstaan.')],
      [tr('Klik op een kabel'), tr('Je leest waarom die er zit. De pijlen wijzen waar het signaal heen gaat. Haal hem los en hoor wat er verandert.')],
      [tr('Voeg een instrument toe'), tr('Een drum is één vak. Een synth is één instrument uit losse onderdelen, met een kader eromheen.')],
      [tr('Speel zelf mee'), tr('Kies onderaan welk instrument je toetsen spelen, met A tot en met ;, de muis of een MIDI-keyboard. Een toets met een stip past bij de noten van de sequencer.')],
      [tr('Neem een voorbeeld'), tr('Ze gaan van één drum naar een heel samenspel. Bij Zelf verbinden leg je alle kabels zelf.')],
    ],
  },
};

const STORAGE_KEY = 'musictutor.uitleg';

function loadClosed(): Set<unknown> {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return new Set(Array.isArray(data) ? data : []);
  } catch {
    return new Set();
  }
}

/** A short explanation above each page. It stays open until you close it there. */
export function createGuide() {
  const closed = loadClosed();
  let view: ViewId = 'start';
  const element = el('section', 'guide');
  element.setAttribute('aria-label', tr('Uitleg bij dit onderdeel'));
  const button = el('button', 'guide-button', tr('Uitleg'));
  button.type = 'button';

  const show = (next: ViewId) => {
    view = next;
    button.hidden = view === 'start';
    element.hidden = view === 'start' || closed.has(view);
    button.setAttribute('aria-expanded', String(!element.hidden));
    if (view === 'start' || element.hidden) return;
    const { goal, actions } = GUIDES[view];
    const close = el('button', '', tr('Sluiten'));
    close.type = 'button';
    close.addEventListener('click', () => {
      toggle();
      button.focus();
      // Shows where the explanation went.
      button.classList.remove('found');
      void button.offsetWidth;
      button.classList.add('found');
    });
    element.replaceChildren(
      el('div', 'guide-head', el('h2', '', goal), close),
      el('ul', '', ...actions.map(([what, how]) => el('li', '', el('strong', '', what), how))),
    );
  };
  function toggle() {
    if (!closed.delete(view)) closed.add(view);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...closed]));
    } catch {
      // The explanation then opens again next time.
    }
    show(view);
  }
  button.addEventListener('click', toggle);
  return { element, button, show };
}
