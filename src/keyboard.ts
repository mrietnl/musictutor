import { el } from './controls';
import { isBlackKey, noteName } from './notes';
import type { PartId } from './song';
import { tr } from './i18n';

/** Physical keys (by position, so the layout does not matter) and their labels. */
const KEYS: [code: string, label: string][] = [
  ['KeyA', 'A'],
  ['KeyW', 'W'],
  ['KeyS', 'S'],
  ['KeyE', 'E'],
  ['KeyD', 'D'],
  ['KeyF', 'F'],
  ['KeyT', 'T'],
  ['KeyG', 'G'],
  ['KeyY', 'Y'],
  ['KeyH', 'H'],
  ['KeyU', 'U'],
  ['KeyJ', 'J'],
  ['KeyK', 'K'],
  ['KeyO', 'O'],
  ['KeyL', 'L'],
  ['KeyP', 'P'],
  ['Semicolon', ';'],
];
const SPAN = 25;
const LOWEST = 24;
const HIGHEST = 96;
/** The playground shows five octaves at once, from C1. */
const WIDE = { base: 24, span: 61 };

/** Letters typed in a field, list or dialog are not notes. */
export const isTyping = (target: EventTarget | null) =>
  target instanceof Element &&
  !!target.closest('select, input[type="number"], input[type="text"], dialog');

export class Keyboard {
  readonly element = el('div', 'keys');
  /** Leftmost note under the letters. */
  private base = 48;
  private wide = false;
  private active = new Map<number, number>();
  private parts = new Map<number, PartId>();
  private marked: number[] = [];
  /** Which note a pressed computer key started, so an octave change cannot leave it hanging. */
  private pressed = new Map<string, number>();

  constructor(
    private press: (note: number, source: string, velocity: number) => void,
    private release: (note: number, source: string) => void,
    private onOctave: (label: string) => void,
  ) {
    this.element.setAttribute('role', 'group');
    this.element.setAttribute(
      'aria-label',
      tr('Pianotoetsen, te bespelen met de muis of met A tot en met ; op je toetsenbord'),
    );
    this.render();
    this.listenToPointer();
    this.listenToComputerKeys();
  }

  /** Counts, because the loop and you can play the same key together. */
  highlight(note: number, on: boolean, part?: PartId) {
    if (part) this.parts.set(note, part);
    else this.parts.delete(note);
    this.active.set(note, Math.max(0, (this.active.get(note) ?? 0) + (on ? 1 : -1)));
    this.paint(note);
  }

  /** Five octaves instead of two, with the letters somewhere on them. */
  setWide(wide: boolean) {
    this.wide = wide;
    this.element.classList.toggle('wide', wide);
    this.clear();
    this.render();
  }

  /** Puts a dot on these pitch classes. */
  mark(pitchClasses: number[]) {
    this.marked = pitchClasses;
    this.element.querySelectorAll<HTMLElement>('.key').forEach((key) => {
      key.classList.toggle('marked', pitchClasses.includes(Number(key.dataset.note) % 12));
    });
  }

  shift(octaves: number) {
    this.moveTo(this.base + octaves * 12);
  }

  /** Puts this C at the left end. */
  moveTo(base: number) {
    const [low, high] = this.wide ? [WIDE.base, WIDE.base + WIDE.span - 1] : [LOWEST, HIGHEST];
    if (base < low || base + SPAN - 1 > high) return;
    this.base = base;
    this.render();
  }

  /** Turns every key off, for when another part takes over the keyboard. */
  clear() {
    const notes = [...this.active.keys()];
    this.active.clear();
    notes.forEach((n) => this.paint(n));
  }

  private paint(note: number) {
    const key = this.element.querySelector<HTMLElement>(`[data-note="${note}"]`);
    if (!key) return;
    const part = this.parts.get(note);
    key.classList.toggle('on', (this.active.get(note) ?? 0) > 0);
    if (part) key.dataset.part = part;
    else delete key.dataset.part;
  }

  private render() {
    const { base, span } = this.wide ? WIDE : { base: this.base, span: SPAN };
    const notes = Array.from({ length: span }, (_, i) => base + i);
    const whites = notes.filter((n) => !isBlackKey(n));
    let white = 0;
    this.element.replaceChildren(
      ...notes.map((note) => {
        const black = isBlackKey(note);
        const key = el('div', black ? 'key black' : 'key');
        key.dataset.note = String(note);
        key.style.left = `${((black ? white - 0.3 : white++) / whites.length) * 100}%`;
        key.style.width = `${((black ? 0.6 : 1) / whites.length) * 100}%`;
        const letter = KEYS[note - this.base];
        if (letter) key.append(el('kbd', '', letter[1]));
        if (note % 12 === 0) key.append(el('span', 'name', noteName(note)));
        return key;
      }),
    );
    notes.forEach((n) => this.paint(n));
    this.mark(this.marked);
    this.onOctave(tr('{0} tot {1}', noteName(this.base), noteName(this.base + SPAN - 1)));
  }

  private listenToPointer() {
    const playing = new Map<number, number>();
    const noteAt = (e: PointerEvent) => {
      const key = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.key');
      return key?.dataset.note ? Number(key.dataset.note) : null;
    };
    const change = (e: PointerEvent, next: number | null) => {
      const source = `pointer-${e.pointerId}`;
      const current = playing.get(e.pointerId) ?? null;
      if (current === next) return;
      if (current !== null) this.release(current, source);
      if (next === null) playing.delete(e.pointerId);
      else {
        playing.set(e.pointerId, next);
        this.press(next, source, 0.8);
      }
    };
    this.element.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      this.element.setPointerCapture(e.pointerId);
      change(e, noteAt(e));
    });
    this.element.addEventListener('pointermove', (e) => {
      if (this.element.hasPointerCapture(e.pointerId)) change(e, noteAt(e));
    });
    this.element.addEventListener('lostpointercapture', (e) => change(e, null));
  }

  private listenToComputerKeys() {
    window.addEventListener('keydown', (e) => {
      if (isTyping(e.target)) return;
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyZ') return this.shift(-1);
      if (e.code === 'KeyX') return this.shift(1);
      const index = KEYS.findIndex(([code]) => code === e.code);
      if (index < 0 || this.pressed.has(e.code)) return;
      const note = this.base + index;
      this.pressed.set(e.code, note);
      this.press(note, `key-${e.code}`, 0.8);
    });
    window.addEventListener('keyup', (e) => this.lift(e.code));
    // The browser sends no key-up after you switch windows.
    window.addEventListener('blur', () => [...this.pressed.keys()].forEach((c) => this.lift(c)));
  }

  private lift(code: string) {
    const note = this.pressed.get(code);
    if (note === undefined) return;
    this.pressed.delete(code);
    this.release(note, `key-${code}`);
  }
}
