import type { ViewId } from './app';
import { el } from './controls';
import type { PartView } from './start-view';

/** What a page is for, and four things you can do there. */
const GUIDES: Record<PartView, { goal: string; actions: [what: string, how: string][] }> = {
  opbouw: {
    goal: 'Hier maak je van losse loops een heel nummer.',
    actions: [
      ['Zet delen op een rij', 'Begin met een vorm of voeg een deel toe. Sleep een deel om het te verplaatsen.'],
      ['Kies wie er speelt', 'Klik in een deel de bas, akkoorden, melodie of het ritme aan of uit.'],
      ['Stel een deel bij', 'Klik een deel aan en kies de lengte, de loop, de helderheid en hoe het eindigt.'],
      ['Luister', 'Speel het hele nummer af, of herhaal één deel tot het klopt.'],
    ],
  },
  harmonie: {
    goal: 'Hier maak je een loop van vier maten, met akkoorden, bas en melodie.',
    actions: [
      ['Kies akkoorden', 'Klik een maat aan en kies een akkoord, of begin met een bekende reeks.'],
      ['Teken noten', 'Kies onderin bas of melodie en klik in het raster. Dubbelklik wist een noot.'],
      ['Vraag een voorstel', 'Laat de app een bas of melodie bedenken en pas die daarna aan.'],
      ['Maak meer loops', 'Maak een kopie en verander die, bijvoorbeeld voor je refrein.'],
    ],
  },
  synthesizer: {
    goal: 'Hier geef je de bas, de akkoorden en de melodie elk een eigen klank.',
    actions: [
      ['Kies een partij', 'Onderin kies je van welke partij je de klank verandert.'],
      ['Begin met een klank', 'Neem bijvoorbeeld Pad of Lead en werk vanaf daar verder.'],
      ['Draai aan de knoppen', 'Sleep omhoog of omlaag. Rechtsboven lees je wat een knop doet.'],
      ['Hoor en zie het', 'Speel af of speel zelf op de piano, en volg de golf en het spectrum.'],
    ],
  },
  elektronica: {
    goal: 'Hier zie je hoe een analoge synth vanbinnen werkt. Je nummer verandert er niet door.',
    actions: [
      ['Kies een onderdeel', 'Bekijk de oscillator, het filter, de envelope, de VCA of de LFO, of alles samen.'],
      ['Klik in het schema', 'Bij elk onderdeel lees je wat het doet.'],
      ['Speel een toets', 'Het schema en de grafiek volgen wat je speelt.'],
      ['Zet het beeld stil', 'Sleep door de grafiek om alles rustig te bekijken.'],
    ],
  },
  vrij: {
    goal: 'Hier probeer je van alles uit, los van je nummer.',
    actions: [
      ['Kies een patroon', 'Kies er een voor je linker- en rechterhand, of laat de app dobbelen.'],
      ['Wissel het akkoord', 'Klik op een groot akkoord of druk op een cijfertoets, ook tijdens het spelen.'],
      ['Vul zelf het raster', 'Klik vakjes aan. Wat in dezelfde kolom staat, klinkt tegelijk.'],
      ['Speel mee', 'Gebruik de piano onderin. Toetsen met een stip horen bij het akkoord.'],
    ],
  },
  soundscaping: {
    goal: 'Hier bouw je een landschap van geluid dat vanzelf doorspeelt, los van je nummer.',
    actions: [
      ['Kies een landschap', 'Neem een kant-en-klaar landschap of begin leeg, en druk op Start.'],
      ['Voeg geluiden toe', 'Zoek ze uit in de lijst. Ze klinken op willekeurige momenten.'],
      ['Vorm elk geluid', 'Draai aan de knoppen van een geluid en geef het een na-effect dat je zelf instelt.'],
      ['Kijk erbij', 'Open het beeld in een eigen venster. Het beweegt mee met wat je hoort.'],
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
  element.setAttribute('aria-label', 'Uitleg bij dit onderdeel');
  const button = el('button', 'guide-button', 'Uitleg');
  button.type = 'button';

  const show = (next: ViewId) => {
    view = next;
    button.hidden = view === 'start';
    element.hidden = view === 'start' || closed.has(view);
    button.setAttribute('aria-expanded', String(!element.hidden));
    if (view === 'start' || element.hidden) return;
    const { goal, actions } = GUIDES[view];
    const close = el('button', '', 'Sluiten');
    close.type = 'button';
    close.addEventListener('click', () => {
      toggle();
      button.focus();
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
