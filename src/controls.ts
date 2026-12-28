import { WAVE_NAMES } from './explanations';
import { tr } from './i18n';
import { type Range, WAVES, type Wave, toPosition, toValue } from './patch';

type Child = Node | string;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

export function svg(markup: string): SVGSVGElement {
  const holder = document.createElement('div');
  holder.innerHTML = markup;
  return holder.firstElementChild as SVGSVGElement;
}

export interface Control<T> {
  element: HTMLElement;
  /** Shows a value without reporting a change. */
  show(value: T): void;
}

/** The one explanation that can be open, shared by all question marks. */
let bubble: HTMLElement | null = null;
let asked: HTMLElement | null = null;

const closeBubble = () => {
  if (bubble?.matches(':popover-open')) bubble.hidePopover();
};

function makeBubble() {
  const made = el('div', 'bubble');
  made.id = 'uitleg-bij-knop';
  // The browser closes it with Escape, or when you click somewhere else.
  made.popover = 'auto';
  made.addEventListener('toggle', (e) => {
    if ((e as ToggleEvent).newState === 'open') return;
    asked?.setAttribute('aria-expanded', 'false');
    asked?.removeAttribute('aria-describedby');
    asked = null;
  });
  // It does not move along with the page.
  addEventListener('scroll', closeBubble, { passive: true, capture: true });
  addEventListener('resize', closeBubble);
  document.body.append(made);
  return made;
}

function openBubble(mark: HTMLElement, title: string, text: string) {
  bubble ??= makeBubble();
  bubble.replaceChildren(el('strong', '', title), el('p', '', text));
  bubble.showPopover();
  const at = mark.getBoundingClientRect();
  const { width, height } = bubble.getBoundingClientRect();
  const left = at.left + at.width / 2 - width / 2;
  // Above it, so the knob itself stays in sight.
  const above = at.top - height - 6;
  bubble.style.left = `${Math.max(8, Math.min(left, document.documentElement.clientWidth - width - 8))}px`;
  bubble.style.top = `${above > 8 ? above : at.bottom + 6}px`;
  asked = mark;
  mark.setAttribute('aria-expanded', 'true');
  mark.setAttribute('aria-describedby', bubble.id);
}

/** A small button that explains a knob, for mouse, touch and keyboard. */
function questionMark(title: string, name: string, text: string) {
  const mark = el('button', 'question', '?');
  mark.type = 'button';
  mark.setAttribute('aria-label', tr('Uitleg bij {0}', name));
  mark.setAttribute('aria-expanded', 'false');
  // Pressing already closes an open bubble, so remember that it was this one.
  let wasOpen = false;
  mark.addEventListener('pointerdown', () => (wasOpen = asked === mark));
  mark.addEventListener('click', () => {
    const close = wasOpen || asked === mark;
    wasOpen = false;
    closeBubble();
    if (!close) openBubble(mark, title, text);
  });
  return mark;
}

const SWEEP = 270;

/** Point on the knob circle at a position from 0 to 1. */
function onCircle(position: number, radius: number): string {
  const angle = ((position * SWEEP - SWEEP / 2 - 90) * Math.PI) / 180;
  return `${(24 + radius * Math.cos(angle)).toFixed(2)} ${(24 + radius * Math.sin(angle)).toFixed(2)}`;
}

function arc(from: number, to: number): string {
  const [a, b] = from < to ? [from, to] : [to, from];
  return `M${onCircle(a, 20)}A20 20 0 ${(b - a) * SWEEP > 180 ? 1 : 0} 1 ${onCircle(b, 20)}`;
}

/** Drag up or down, scroll, use the arrow keys, or double-click to reset. */
export function knob(options: {
  label: string;
  /** Full name for screen readers, where the label alone is ambiguous. */
  name: string;
  range: Range;
  format: (value: number) => string;
  resetTo: () => number;
  onChange: (value: number) => void;
  /** What it does. Adds a question mark that shows this. */
  help?: string;
}): Control<number> {
  const { range } = options;
  const dial = svg(`<svg viewBox="0 0 48 48" aria-hidden="true">
    <path class="track" d="${arc(0, 1)}"/><path class="value"/>
    <circle class="cap" cx="24" cy="24" r="14.5"/><path class="pointer"/></svg>`);
  const arcPath = dial.querySelector('.value')!;
  const pointer = dial.querySelector('.pointer')!;
  const readout = el('span', 'readout');
  const element = el('div', 'knob', dial, el('span', 'label', options.label), readout);
  element.tabIndex = 0;
  element.setAttribute('role', 'slider');
  element.setAttribute('aria-label', options.name);
  element.setAttribute('aria-valuemin', '0');
  element.setAttribute('aria-valuemax', '100');

  // Two-sided ranges, such as tuning, fill from the middle.
  const origin = range.min < 0 ? toPosition(range, 0) : 0;
  let position = 0;

  const draw = (value: number) => {
    const at = toPosition(range, value);
    arcPath.setAttribute('d', arc(origin, at));
    pointer.setAttribute('d', `M${onCircle(at, 6)}L${onCircle(at, 13)}`);
    readout.textContent = options.format(value);
    element.setAttribute('aria-valuenow', String(Math.round(at * 100)));
    element.setAttribute('aria-valuetext', options.format(value));
  };
  const show = (value: number) => {
    position = toPosition(range, value);
    draw(value);
  };
  const move = (next: number) => {
    position = Math.min(1, Math.max(0, next));
    const value = toValue(range, position);
    draw(value);
    options.onChange(value);
  };
  /** Smallest useful step: one unit for stepped ranges, otherwise 1%. */
  const step = range.step ? range.step / (range.max - range.min) : 0.01;

  let lastY = 0;
  element.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    element.setPointerCapture(e.pointerId);
    lastY = e.clientY;
  });
  element.addEventListener('pointermove', (e) => {
    if (!element.hasPointerCapture(e.pointerId)) return;
    move(position + (lastY - e.clientY) / (e.shiftKey ? 900 : 180));
    lastY = e.clientY;
  });
  element.addEventListener('dblclick', () => {
    const value = options.resetTo();
    show(value);
    options.onChange(value);
  });
  element.addEventListener(
    'wheel',
    (e) => {
      // Only a knob you clicked reacts, so scrolling the page stays safe.
      if (document.activeElement !== element || e.deltaY === 0) return;
      e.preventDefault();
      move(position - Math.sign(e.deltaY) * Math.max(step, 0.02));
    },
    { passive: false },
  );
  element.addEventListener('keydown', (e) => {
    const moves: Record<string, number> = {
      ArrowUp: position + step,
      ArrowRight: position + step,
      ArrowDown: position - step,
      ArrowLeft: position - step,
      PageUp: position + 0.1,
      PageDown: position - 0.1,
      Home: 0,
      End: 1,
    };
    if (!(e.key in moves)) return;
    e.preventDefault();
    move(moves[e.key]);
  });
  if (!options.help) return { element, show };
  // Next to the knob and not inside it, so neither gets in the way of the other.
  const mark = questionMark(options.label, options.name, options.help);
  return { element: el('div', 'helped', element, mark), show };
}

let groups = 0;

/** A row of options of which one is active. */
export function choice<T extends string>(options: {
  label: string;
  items: { id: T; content: () => Child; name: string }[];
  className?: string;
  onChange: (id: T) => void;
}): Control<T | null> {
  const group = `keuze-${++groups}`;
  const element = el('div', `choice ${options.className ?? ''}`);
  element.setAttribute('role', 'radiogroup');
  element.setAttribute('aria-label', options.label);
  const inputs = options.items.map((item) => {
    const input = el('input');
    input.type = 'radio';
    input.name = group;
    input.value = item.id;
    input.setAttribute('aria-label', item.name);
    const label = el('label', '', input, el('span', '', item.content()));
    label.title = item.name;
    input.addEventListener('change', () => options.onChange(item.id));
    element.append(label);
    return input;
  });
  return {
    element,
    show: (id) => inputs.forEach((input) => (input.checked = input.value === id)),
  };
}

const WAVE_PATHS: Record<Wave, string> = {
  sine: 'M2 8C5 0 9 0 12 8S19 16 22 8',
  triangle: 'M2 8L7 2L17 14L22 8',
  sawtooth: 'M2 14L12 2V14L22 2V14',
  square: 'M2 14V2H12V14H22V2',
};

export const waveChoice = (label: string, onChange: (wave: Wave) => void) =>
  choice<Wave>({
    label,
    className: 'waves',
    items: WAVES.map((id) => ({
      id,
      name: WAVE_NAMES[id],
      content: () =>
        svg(`<svg viewBox="0 0 24 16" aria-hidden="true"><path d="${WAVE_PATHS[id]}"/></svg>`),
    })),
    onChange,
  });

export interface EnvelopeSpot {
  /** Attack, decay, sustain or release. */
  phase: 0 | 1 | 2 | 3;
  part: number;
}

/**
 * Drawing of attack, decay, sustain and release. All drawings have the same scale,
 * unless `fill` stretches this one to its full width.
 */
export function envelopeGraph(fill = false) {
  const element = svg(
    `<svg class="envelope" viewBox="0 0 200 48" preserveAspectRatio="none" aria-hidden="true"><path class="area"/><path class="line"/><path class="spot"/></svg>`,
  );
  /** The corners of the line. */
  let corners: [x: number, y: number][] = [];
  const show = (attack: number, decay: number, sustain: number, release: number) => {
    // Square root keeps short times visible next to long ones.
    const width = (seconds: number) => 4 + 51 * Math.sqrt(seconds / 5);
    const a = 2 + width(attack);
    const d = a + width(decay);
    const s = d + 26;
    const r = s + width(release);
    const y = 45 - sustain * 41;
    const line = `M2 45L${a} 4L${d} ${y}H${s}L${r} 45`;
    if (fill) element.setAttribute('viewBox', `0 0 ${r + 2} 48`);
    corners = [[2, 45], [a, 4], [d, y], [s, y], [r, 45]];
    element.querySelector('.line')!.setAttribute('d', line);
    element.querySelector('.area')!.setAttribute('d', `${line}Z`);
  };
  /** Puts a dot on the line, `part` of the way through a phase (0 is attack), or takes it away. */
  const mark = (at: EnvelopeSpot | null) => {
    const spot = element.querySelector('.spot')!;
    if (!at) return spot.removeAttribute('d');
    const [[x1, y1], [x2, y2]] = [corners[at.phase], corners[at.phase + 1]];
    spot.setAttribute('d', `M${x1 + (x2 - x1) * at.part} ${y1 + (y2 - y1) * at.part}h0`);
  };
  return { element, show, mark };
}
