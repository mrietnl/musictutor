import { el, envelopeGraph, knob } from './controls';
import { low, tr } from './i18n';
import type { HandSynth } from './modular-hands';
import { type NumericParam, RANGES } from './patch';
import { PRESETS } from './presets';
import { decibels, hertz, milliseconds, percent } from './scape-knobs';

/** The sound of the second synth. The keys themselves are at the bottom of the page. */
export function createHandsPanel(hands: HandSynth) {
  const refreshers: (() => void)[] = [];

  const preset = el('select');
  preset.append(...PRESETS.map((p) => new Option(p.name, p.id)));
  preset.addEventListener('change', () => {
    hands.usePreset(preset.value);
    // Letters typed in a list choose from it, and here they should play.
    preset.blur();
  });
  const keys = el('button', '', tr('Pianotoetsen tonen'));
  keys.type = 'button';
  keys.addEventListener('click', () => hands.set({ keys: !hands.sound.keys }));

  const dial = (key: NumericParam, label: string, format: (v: number) => string, help?: string) => {
    let shown = NaN;
    const control = knob({
      label,
      name: `${tr('Synth 2')}, ${low(label)}`,
      range: RANGES[key],
      format,
      help,
      resetTo: () => PRESETS.find((p) => p.id === hands.sound.preset)!.patch[key],
      onChange: (v) => {
        shown = v;
        hands.set({ patch: { ...hands.sound.patch, [key]: v } });
      },
    });
    refreshers.push(() => {
      const v = hands.sound.patch[key];
      if (v !== shown) control.show(v);
      shown = v;
    });
    return control.element;
  };

  const graph = envelopeGraph(true);
  refreshers.push(() => {
    const { patch: p } = hands.sound;
    graph.show(p.ampAttack, p.ampDecay, p.ampSustain, p.ampRelease);
    preset.value = hands.sound.preset;
    keys.setAttribute('aria-pressed', String(hands.sound.keys));
  });

  const element = el(
    'section',
    'module synth-two',
    el(
      'div',
      'settings',
      el('h2', '', tr('Synth 2: speel je zelf')),
      el('label', 'field', tr('Klank'), preset),
      keys,
    ),
    el(
      'p',
      '',
      tr('Speel met A tot en met ; op je computer, met de muis of met een MIDI-keyboard. Een toets is trigger en noot tegelijk: indrukken start de klank, loslaten begint de release. Tonen met een stip passen bij de sequencer.'),
    ),
    el(
      'div',
      'two-knobs',
      dial('cutoff', 'Cutoff', hertz, tr('Tonen boven deze grens worden zachter. Lager klinkt doffer.')),
      dial('resonance', tr('Resonantie'), decibels, tr('Maakt de tonen vlak bij de cutoff harder. Veel geeft een fluitend randje.')),
      el('div', 'two-envelope motion', graph.element),
      dial('ampAttack', 'Attack', milliseconds, tr('Hoe lang het duurt tot de klank op volle sterkte is.')),
      dial('ampDecay', 'Decay', milliseconds, tr('Hoe lang de klank erover doet om naar sustain te zakken.')),
      dial('ampSustain', 'Sustain', percent, tr('Hoe hard de klank blijft zolang je de toets vasthoudt.')),
      dial('ampRelease', 'Release', milliseconds, tr('Hoe lang de klank nog uitsterft nadat je loslaat.')),
      dial('volume', tr('Volume'), percent),
    ),
  );
  const refresh = () => refreshers.forEach((f) => f());
  hands.onChange(refresh);
  refresh();
  return element;
}
