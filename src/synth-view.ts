import type { App } from './app';
import { type Control, choice, el, envelopeGraph, knob, waveChoice } from './controls';
import { EXPLANATIONS, TARGET_NAMES } from './explanations';
import { filterResponseDb } from './filter-curve';
import { LFO_TARGETS, type NumericParam, type Patch, RANGES } from './patch';
import { PRESETS, type Preset } from './presets';
import { spectrumScreen, waveScreen } from './screens';
import { decimal, tr } from './i18n';

/** Shapes the sound of the active part. */
export function createSynthView(app: App) {
  /* Explanation */

  const explainTitle = el('h2');
  const explainText = el('p');
  const explainTry = el('p', 'try');
  const explanation = el('section', 'explain', explainTitle, explainText, explainTry);

  function explainPreset() {
    explainTitle.textContent = tr('Klank: {0}', app.sound.preset.name);
    explainText.textContent = app.sound.preset.hint;
    explainTry.textContent = tr('Druk op Speel af en draai aan een knop. Hier lees je wat hij doet.');
  }

  /** Shows what a control does as soon as you point at it or focus it. */
  function explains(element: HTMLElement, key: keyof Patch) {
    const show = () => {
      const e = EXPLANATIONS[key];
      explainTitle.textContent = e.title;
      explainText.textContent = e.text;
      explainTry.textContent = e.tryThis;
    };
    element.addEventListener('pointerenter', (e) => {
      // Keep the text of the knob you are dragging.
      if (e.buttons === 0) show();
    });
    element.addEventListener('focusin', show);
    return element;
  }

  /* Controls */

  const refreshers: (() => void)[] = [];

  function change<K extends keyof Patch>(key: K, value: Patch[K]) {
    app.setSound({ preset: app.sound.preset, patch: { ...app.sound.patch, [key]: value } });
    refreshStatus();
  }

  function bind<K extends keyof Patch>(key: K, control: Control<Patch[K]>) {
    refreshers.push(() => control.show(app.sound.patch[key]));
    return explains(control.element, key);
  }

  const signed = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');
  const format = {
    percent: (v: number) => `${Math.round(v * 100)}%`,
    hertz: (v: number) => (v < 1000 ? `${Math.round(v)} Hz` : `${decimal(v / 1000, 1)} kHz`),
    slow: (v: number) => `${decimal(v, 1)} Hz`,
    seconds: (v: number) => (v < 1 ? `${Math.round(v * 1000)} ms` : `${decimal(v, 1)} s`),
    decibel: (v: number) => `${Math.round(v)} dB`,
    octaves: (v: number) => `${decimal(v, 1)} oct`,
    semitones: (v: number) => signed(v),
    cents: (v: number) => `${signed(v)} ct`,
  };

  const dial = (key: NumericParam, label: string, show: (v: number) => string) =>
    bind(
      key,
      knob({
        label,
        name: EXPLANATIONS[key].title,
        range: RANGES[key],
        format: show,
        resetTo: () => app.sound.preset.patch[key],
        onChange: (v) => change(key, v),
        help: EXPLANATIONS[key].text,
      }),
    );

  const wavePicker = (key: 'osc1Wave' | 'osc2Wave' | 'lfoWave') =>
    bind(
      key,
      waveChoice(EXPLANATIONS[key].title, (w) => change(key, w)),
    );

  const section = (kind: 'sound' | 'motion', name: string, area: string, ...children: Node[]) => {
    const node = el('section', `module ${kind}`, el('h2', '', name), ...children);
    node.style.gridArea = area;
    return node;
  };
  const row = (...children: Node[]) => el('div', 'row', ...children);

  function envelope(prefix: 'filter' | 'amp') {
    const graph = envelopeGraph();
    const drawGraph = () =>
      graph.show(
        app.sound.patch[`${prefix}Attack`],
        app.sound.patch[`${prefix}Decay`],
        app.sound.patch[`${prefix}Sustain`],
        app.sound.patch[`${prefix}Release`],
      );
    refreshers.push(drawGraph);
    envelopeGraphs.push(drawGraph);
    return [
      graph.element,
      row(
        dial(`${prefix}Attack`, 'Attack', format.seconds),
        dial(`${prefix}Decay`, 'Decay', format.seconds),
        dial(`${prefix}Sustain`, 'Sustain', format.percent),
        dial(`${prefix}Release`, 'Release', format.seconds),
      ),
    ];
  }
  const envelopeGraphs: (() => void)[] = [];

  const targetPicker = bind(
    'lfoTarget',
    choice({
      label: EXPLANATIONS.lfoTarget.title,
      items: LFO_TARGETS.map((id) => ({
        id,
        name: TARGET_NAMES[id],
        content: () => TARGET_NAMES[id],
      })),
      onChange: (t) => change('lfoTarget', t),
    }),
  );

  const panel = el(
    'div',
    'panel',
    section(
      'sound',
      tr('Oscillator 1'),
      'osc1',
      wavePicker('osc1Wave'),
      row(dial('osc1Level', tr('Niveau'), format.percent)),
    ),
    section(
      'sound',
      tr('Oscillator 2'),
      'osc2',
      wavePicker('osc2Wave'),
      row(
        dial('osc2Level', tr('Niveau'), format.percent),
        dial('osc2Semitones', tr('Halve tonen'), format.semitones),
        dial('osc2Fine', tr('Fijn'), format.cents),
      ),
    ),
    section(
      'sound',
      tr('Filter'),
      'filter',
      row(
        dial('cutoff', 'Cutoff', format.hertz),
        dial('resonance', tr('Resonantie'), format.decibel),
        dial('filterEnvAmount', tr('Beweging'), format.octaves),
      ),
    ),
    section('sound', tr('Uitgang'), 'out', row(dial('volume', tr('Volume'), format.percent))),
    section(
      'motion',
      'LFO',
      'lfo',
      targetPicker,
      wavePicker('lfoWave'),
      row(dial('lfoRate', tr('Snelheid'), format.slow), dial('lfoDepth', tr('Diepte'), format.percent)),
    ),
    section('motion', tr('Filterenvelope'), 'fenv', ...envelope('filter')),
    section('motion', tr('Volume-envelope'), 'aenv', ...envelope('amp')),
  );

  /* Choosing a sound */

  const status = el('span', 'status');
  const restore = el('button', 'quiet', tr('Terugzetten'));
  restore.type = 'button';
  function refreshStatus() {
    const { preset, patch } = app.sound;
    const same = (Object.keys(patch) as (keyof Patch)[]).every(
      (k) => k === 'volume' || patch[k] === preset.patch[k],
    );
    status.textContent = same ? '' : tr('{0}, aangepast', preset.name);
    restore.hidden = same;
    envelopeGraphs.forEach((f) => f());
  }

  function render() {
    presetPicker.show(app.sound.preset.id);
    refreshers.forEach((f) => f());
    refreshStatus();
    explainPreset();
  }

  function usePreset(preset: Preset) {
    // Volume is about the balance between the parts, not about the sound.
    app.setSound({ preset, patch: { ...preset.patch, volume: app.sound.patch.volume } });
    render();
  }

  const presetPicker = choice({
    label: tr('Startklank'),
    className: 'presets',
    items: PRESETS.map((p) => ({ id: p.id, name: p.name, content: () => p.name })),
    onChange: (id) => usePreset(PRESETS.find((p) => p.id === id)!),
  });
  restore.addEventListener('click', () => usePreset(app.sound.preset));

  app.onPart(render);
  render();

  return el(
    'div',
    'view synth',
    el('div', 'settings', el('span', 'field', tr('Klank'), presetPicker.element), status, restore),
    el(
      'div',
      'top',
      waveScreen(() => app.engine),
      spectrumScreen(
        () => app.engine,
        (f, rate) => filterResponseDb(f, app.sound.patch.cutoff, app.sound.patch.resonance, rate),
      ),
      explanation,
    ),
    panel,
  );
}
