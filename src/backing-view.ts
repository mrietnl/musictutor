import { choice, el } from './controls';
import { tr } from './i18n';
import { BACKING_STYLES, type Backing } from './modular-backing';
import { STYLES } from './rhythms';

/** The strip with the metronome, and the rhythm section on a page that has one. */
export function createBackingStrip(
  now: () => Backing,
  change: (change: Partial<Backing>) => void,
  /** What to know about it on this page. */
  explanation: () => string,
  hasRhythm = true,
) {
  const metronome = el('button', '', tr('Metronoom'));
  metronome.type = 'button';
  metronome.title = tr('Tikt op elke tel. De eerste tel van de maat klinkt hoger.');
  metronome.addEventListener('click', () => change({ metronome: !now().metronome }));
  const style = el('select');
  style.append(
    new Option(tr('Uit'), 'uit'),
    ...BACKING_STYLES.map(
      (id) => new Option(tr('{0} (rond {1})', STYLES[id].name, STYLES[id].bpm), id),
    ),
  );
  style.addEventListener('change', () => change({ style: style.value as Backing['style'] }));
  const amount = choice<Backing['amount']>({
    label: tr('Hoeveel de ritmesectie speelt'),
    items: [
      { id: 'licht', content: () => tr('Licht'), name: tr('Licht') },
      { id: 'vol', content: () => tr('Vol'), name: tr('Vol') },
    ],
    onChange: (id) => change({ amount: id }),
  });
  const loudness = el('input');
  loudness.type = 'range';
  loudness.min = '0';
  loudness.max = '1';
  loudness.step = '0.05';
  loudness.addEventListener('input', () => change({ volume: loudness.valueAsNumber }));
  const text = el('p');
  const element = el(
    'section',
    'settings backing',
    el('h2', '', tr('Speelt mee')),
    metronome,
    ...(hasRhythm ? [el('label', 'field', tr('Ritmesectie'), style), amount.element] : []),
    el('label', 'field', tr('Volume'), loudness),
    text,
  );
  const refresh = () => {
    const b = now();
    metronome.setAttribute('aria-pressed', String(b.metronome));
    style.value = b.style;
    amount.show(b.amount);
    amount.element.hidden = b.style === 'uit';
    loudness.value = String(b.volume);
    text.textContent = explanation();
  };
  return { element, refresh };
}
