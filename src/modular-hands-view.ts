/** The row above the piano on the page Modulair: which instrument your keys play. */
import { el } from './controls';
import { tr } from './i18n';
import { HANDS, handName, playable } from './modular-cables';
import type { Modular } from './modular-player';

export function createHandsBar(player: Modular) {
  const button = (label: string, onClick: () => void) => {
    const b = el('button', '', label);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  };
  const choices = HANDS.map((hand) => ({
    hand,
    chip: button(handName(hand), () => player.setHands({ hand })),
  }));
  const label = el('strong', '', tr('Je toetsen spelen'));
  const chips = el('div', 'chips', label, ...choices.map((c) => c.chip));
  chips.setAttribute('role', 'group');
  chips.setAttribute('aria-label', tr('Je toetsen spelen'));
  chips.title = tr('Je kunt alles spelen wat met de mixer verbonden is. Een drum klinkt op elke toets hetzelfde.');
  const piano = button(tr('Pianotoetsen tonen'), () => player.setHands({ piano: !player.piano }));
  const show = () => {
    const all = playable(player.rig);
    for (const { hand, chip } of choices) {
      chip.hidden = !all.includes(hand);
      chip.setAttribute('aria-pressed', String(hand === player.hand));
    }
    piano.setAttribute('aria-pressed', String(player.piano));
  };
  player.onChange(show);
  show();
  return el('div', 'hands-bar', chips, piano);
}
