import type { Circuit } from './circuit';
import type { LiveNote } from './live';
import { type Patch, RANGES, type Range } from './patch';
import { type Control, choice, el, knob } from './controls';
import { EXPLANATIONS } from './explanations';
import type { EnvelopeTimes } from './signals';
import type { Text } from './symbols';
import { decimal, tr } from './i18n';

/** What the page draws for the current step and knobs. */
export interface Picture {
  /** Lines in the graph, from -1 to 1 or beyond; the last one carries the dot. */
  lines: { values: Float32Array; kind: 'in' | 'uit' | 'grens' }[];
  /** What moves in the diagram, from 0 to 1 (or a number for `when`). */
  signals: Float32Array[];
  /** Real time the picture covers. */
  seconds: number;
  /** Time it takes on the screen. */
  playSeconds: number;
  /** What the lines mean. */
  caption: string;
  readings?: Record<string, string>;
  /** Vertical position of the parts that move along with a knob. */
  shifts?: Record<string, number>;
}

/** How your own sound changes while you look at a step. */
export interface Experiment {
  patch: (own: Patch) => Patch;
  circuit?: Circuit;
}

export interface TopicControl {
  element: HTMLElement;
  place: 'klank' | 'plaatje';
  /** Only for these steps; leave out for all. */
  steps?: string[];
}

export interface Topic {
  id: string;
  name: string;
  steps: (Text & { id: string; name: string; drawing: string; viewBox: string })[];
  parts: Record<string, Text>;
  controls: TopicControl[];
  /** With `live` the picture shows the key you play, otherwise an example. */
  picture(step: string, live?: LiveNote): Picture;
  /**
   * How a step follows your keys: 'toon' shows the pitch of your note in slow motion,
   * 'tijd' shows what happens now, at true speed.
   */
  follows(step: string): 'toon' | 'tijd';
  experiment(step: string): Experiment;
  /** What you hear while you play. */
  heard: string | ((step: string) => string);
  screen: 'golf' | 'spectrum';
}

/** What a topic needs from the page. */
export interface Page {
  update(): void;
  /** Shows the example, also while a note of yours is still in the picture. */
  showExample(): void;
  /** The sound of the part you are playing. */
  patch(): Patch;
}

/** Two or three digits, with the unit that fits. */
function scaled(value: number, units: [number, string][]) {
  const [size, unit] = units.find(([s]) => value >= s * 0.9995) ?? units[units.length - 1];
  const v = value / size;
  return `${decimal(v, v < 9.95 ? 1 : 0)} ${unit}`;
}
export const format = {
  ohms: (r: number) =>
    scaled(r, [
      [1e6, 'MΩ'],
      [1e3, 'kΩ'],
      [1, 'Ω'],
    ]),
  amperes: (i: number) =>
    scaled(i, [
      [1e-3, 'mA'],
      [1e-6, 'µA'],
    ]),
  hertz: (f: number) => (f < 1000 ? `${Math.round(f)} Hz` : `${decimal(f / 1000, 1)} kHz`),
  slowHertz: (f: number) => `${decimal(f, 1)} Hz`,
  seconds: (t: number) => (t < 1 ? `${Math.round(t * 1000)} ms` : `${decimal(t, 1)} s`),
  percent: (v: number) => `${Math.round(v * 100)}%`,
};

/** A knob that keeps its value in the topic. */
export function dial(options: {
  label: string;
  of: string;
  range: Range;
  start: number;
  format: (v: number) => string;
  update: () => void;
  /** What it does, behind the question mark. */
  help: string;
}): { readonly value: number; element: HTMLElement } {
  let value = options.start;
  const control = knob({
    label: options.label,
    name: tr('{0} van de {1}', options.label, options.of),
    range: options.range,
    format: options.format,
    resetTo: () => options.start,
    help: options.help,
    onChange: (v) => {
      value = v;
      options.update();
    },
  });
  control.show(value);
  return {
    get value() {
      return value;
    },
    element: control.element,
  };
}

/** A row of options that keeps its value in the topic. */
export function options<T extends string>(settings: {
  label: string;
  names: Record<T, string>;
  start: T;
  update: () => void;
}): { readonly value: T; element: HTMLElement } {
  let value = settings.start;
  const control: Control<T | null> = choice<T>({
    label: settings.label,
    items: (Object.keys(settings.names) as T[]).map((id) => ({
      id,
      name: settings.names[id],
      content: () => settings.names[id],
    })),
    onChange: (id) => {
      value = id;
      settings.update();
    },
  });
  control.show(value);
  return {
    get value() {
      return value;
    },
    element: el('span', 'field', settings.label, control.element),
  };
}

/** Slow enough to follow: at most two and a half turns of the wave each second. */
export const slowly = (turns: number) => Math.max(8, turns / 2.5);

/** Attack, decay, sustain and release, for a topic that needs an envelope of its own. */
export function envelopeDials(of: string, start: EnvelopeTimes, update: () => void) {
  const time = (label: string, range: Range, seconds: number, help: string) =>
    dial({ label, of, range, start: seconds, format: format.seconds, update, help });
  const attack = time('Attack', RANGES.ampAttack, start.attack, EXPLANATIONS.ampAttack.text);
  const decay = time('Decay', RANGES.ampDecay, start.decay, EXPLANATIONS.ampDecay.text);
  const sustain = dial({
    label: 'Sustain',
    of,
    range: RANGES.ampSustain,
    start: start.sustain,
    format: format.percent,
    update,
    help: EXPLANATIONS.ampSustain.text,
  });
  const release = time('Release', RANGES.ampRelease, start.release, EXPLANATIONS.ampRelease.text);
  return {
    attack,
    decay,
    sustain,
    release,
    get times(): EnvelopeTimes {
      return {
        attack: attack.value,
        decay: decay.value,
        sustain: sustain.value,
        release: release.value,
      };
    },
  };
}
export const onVolume = (own: Patch, times: EnvelopeTimes): Patch => ({
  ...own,
  ampAttack: times.attack,
  ampDecay: times.decay,
  ampSustain: times.sustain,
  ampRelease: times.release,
  // The filter stays open while you hold, so you hear the volume alone.
  filterSustain: 1,
});

export const GROUND: Text = {
  title: tr('Aarde'),
  text: tr('Het nulpunt van de schakeling. Alle spanningen worden ten opzichte hiervan gemeten, en de stroom loopt hierlangs terug.'),
  tryThis: tr('Je vindt dit teken in bijna elk schema, onder elk onderdeel dat aan nul zit.'),
};
export const SUPPLY: Text = {
  title: tr('Voeding'),
  text: tr('De vaste spanning waar de schakeling op draait. Hier komt alle stroom vandaan.'),
  tryThis: tr('Volg de stroom van de plus naar de aarde.'),
};
