import type { App } from './app';
import { el } from './controls';
import { chordTones, noteNameIn, scaleOf } from './harmony';
import { isBlackKey } from './notes';
import {
  BARS,
  type DrawnPart,
  type Note,
  PART_NAMES,
  ROLL_RANGE,
  STEPS,
  STEPS_PER_BAR,
  barOf,
  notesOf,
} from './song';
import { tr } from './i18n';

const ROW = 14;
/** Milliseconds */
const DOUBLE_CLICK = 400;
const percent = (steps: number) => `${(steps / STEPS) * 100}%`;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

type Drag = {
  mode: 'move' | 'resize';
  index: number;
  from: Note;
  x: number;
  y: number;
  moved: boolean;
};

/** Piano roll of the active part. Rows inside the key and chord stand out. */
export function createRoll(app: App) {
  const names = el('div', 'roll-names');
  const rows = el('div', 'roll-rows');
  const layer = el('div', 'roll-notes');
  const head = el('div', 'playhead');
  head.hidden = true;
  const grid = el('div', 'roll-grid', rows, layer, head);
  grid.tabIndex = 0;
  grid.setAttribute('role', 'application');
  const element = el('div', 'roll', names, grid);
  const live = el('span', 'sr-only');
  live.setAttribute('role', 'status');

  let selected: number | null = null;
  let lastLength = 2;
  let drag: Drag | null = null;
  // Notes are redrawn on every press, which makes the browser's own dblclick unreliable.
  let lastPress = { index: -1, time: 0 };

  const range = () => ROLL_RANGE[app.part];
  const drawn = (): DrawnPart | null => (app.part === 'akkoorden' ? null : app.part);

  const setNotes = (part: DrawnPart, notes: Note[], remember = true) =>
    app.setLoop({ ...app.loop, [part]: notes }, remember);

  function renderRows() {
    const [low, high] = range();
    const { key } = app.song;
    const { chords } = app.loop;
    const scale = scaleOf(key);
    const tones = chords.map((c) => chordTones(key, c));
    const height = `${(high - low + 1) * ROW}px`;
    grid.style.height = height;
    names.style.height = height;
    const rowElements: Node[] = [];
    const nameElements: Node[] = [];
    for (let note = high; note >= low; note--) {
      const pc = note % 12;
      const row = el('div', scale.includes(pc) ? 'roll-row' : 'roll-row outside');
      for (let bar = 0; bar < BARS; bar++)
        row.append(el('i', tones[bar].includes(pc) ? 'tone' : ''));
      rowElements.push(row);
      const label = scale.includes(pc) ? noteNameIn(key, note) : '';
      const name = el('div', isBlackKey(note) ? 'black' : '', label);
      if (pc === key.tonic) name.classList.add('tonic');
      nameElements.push(name);
    }
    rows.replaceChildren(...rowElements);
    names.replaceChildren(...nameElements);
  }

  function renderNotes() {
    const [, high] = range();
    const { key } = app.song;
    const { chords } = app.loop;
    const scale = scaleOf(key);
    const notes = notesOf(app.song.key, app.loop, app.part);
    if (selected !== null && selected >= notes.length) selected = null;
    layer.replaceChildren(
      ...notes.map((n, i) => {
        const pc = n.note % 12;
        const fits = chordTones(key, chords[barOf(n.start)]).includes(pc)
          ? 'in-chord'
          : scale.includes(pc)
            ? 'in-scale'
            : 'outside';
        const node = el('div', `note ${fits}`, el('span', '', noteNameIn(key, n.note)), el('b'));
        if (i === selected) node.classList.add('selected');
        node.dataset.index = String(i);
        node.style.left = percent(n.start);
        node.style.width = percent(n.length);
        node.style.top = `${(high - n.note) * ROW}px`;
        return node;
      }),
    );
    grid.classList.toggle('readonly', !drawn());
    grid.setAttribute(
      'aria-label',
      drawn()
        ? tr('Pianorol {0}. Enter zet een noot, pijltjes verplaatsen, Shift met pijltjes verandert de lengte, Delete wist, komma en punt kiezen een andere noot.', PART_NAMES[app.part])
        : tr('Pianorol Akkoorden, alleen om te bekijken'),
    );
  }

  const render = () => {
    renderRows();
    renderNotes();
  };

  /** Scrolls so the notes sit in the middle. */
  function center() {
    // The bars above the roll have no scrollbar; this keeps them lined up.
    element.parentElement?.parentElement?.style.setProperty(
      '--gutter',
      `${element.offsetWidth - element.clientWidth}px`,
    );
    const [low, high] = range();
    const notes = notesOf(app.song.key, app.loop, app.part).map((n) => n.note);
    const middle = notes.length ? (Math.min(...notes) + Math.max(...notes)) / 2 : (low + high) / 2;
    element.scrollTop = (high - middle + 0.5) * ROW - element.clientHeight / 2;
  }

  /** Step and note under the pointer. */
  function locate(e: PointerEvent) {
    const box = grid.getBoundingClientRect();
    const [low, high] = range();
    return {
      step: clamp(Math.floor(((e.clientX - box.left) / box.width) * STEPS), 0, STEPS - 1),
      note: clamp(high - Math.floor((e.clientY - box.top) / ROW), low, high),
      stepWidth: box.width / STEPS,
    };
  }

  function remove(part: DrawnPart, index: number) {
    selected = null;
    setNotes(
      part,
      app.loop[part].filter((_, i) => i !== index),
    );
  }

  grid.addEventListener('pointerdown', (e) => {
    const part = drawn();
    if (!part || e.button !== 0) return;
    e.preventDefault();
    grid.focus({ preventScroll: true });
    const target = e.target as HTMLElement;
    const hit = target.closest<HTMLElement>('.note');
    let mode: Drag['mode'] = target.tagName === 'B' ? 'resize' : 'move';
    const again = hit && lastPress.index === Number(hit.dataset.index);
    if (hit && again && e.timeStamp - lastPress.time < DOUBLE_CLICK) {
      // Works for a new note too: a double click on an empty spot leaves nothing behind.
      remove(part, lastPress.index);
      lastPress = { index: -1, time: 0 };
      return;
    }
    if (hit) {
      selected = Number(hit.dataset.index);
      renderNotes();
    } else {
      const { step, note } = locate(e);
      const added = { start: step, length: Math.min(lastLength, STEPS - step), note };
      selected = app.loop[part].length;
      setNotes(part, [...app.loop[part], added]);
      // Keep dragging to the right to make the new note longer.
      mode = 'resize';
    }
    lastPress = { index: selected, time: e.timeStamp };
    const from = app.loop[part][selected];
    app.preview(part, [from.note]);
    // A new note already has its own undo step.
    drag = { mode, index: selected, from, x: e.clientX, y: e.clientY, moved: !hit };
    grid.setPointerCapture(e.pointerId);
  });

  grid.addEventListener('pointermove', (e) => {
    const part = drawn();
    if (!drag || !part || !grid.hasPointerCapture(e.pointerId)) return;
    const { stepWidth } = locate(e);
    const [low, high] = range();
    const { from, index } = drag;
    const steps = Math.round((e.clientX - drag.x) / stepWidth);
    const next =
      drag.mode === 'resize'
        ? { ...from, length: clamp(from.length + steps, 1, STEPS - from.start) }
        : {
            ...from,
            start: clamp(from.start + steps, 0, STEPS - from.length),
            note: clamp(from.note - Math.round((e.clientY - drag.y) / ROW), low, high),
          };
    const current = app.loop[part][index];
    if (
      next.start === current.start &&
      next.length === current.length &&
      next.note === current.note
    )
      return;
    if (next.note !== current.note) app.preview(part, [next.note]);
    lastLength = next.length;
    setNotes(
      part,
      app.loop[part].map((n, i) => (i === index ? next : n)),
      !drag.moved,
    );
    drag.moved = true;
    lastPress = { index: -1, time: 0 };
  });
  grid.addEventListener('lostpointercapture', () => (drag = null));

  grid.addEventListener('keydown', (e) => {
    const part = drawn();
    if (!part || e.ctrlKey || e.metaKey || e.altKey) return;
    const notes = app.loop[part];
    const say = (n: Note) =>
      (live.textContent = tr('{0}, maat {1}, stap {2}, lengte {3}', noteNameIn(app.song.key, n.note), barOf(n.start) + 1, (n.start % STEPS_PER_BAR) + 1, n.length));

    if (e.key === ',' || e.key === '.') {
      if (!notes.length) return;
      const order = notes.map((_, i) => i).sort((a, b) => notes[a].start - notes[b].start);
      const at = selected === null ? -1 : order.indexOf(selected);
      const next = e.key === '.' ? at + 1 : at < 0 ? order.length - 1 : at - 1;
      selected = order[(next + order.length) % order.length];
      renderNotes();
      app.preview(part, [notes[selected].note]);
      return say(notes[selected]);
    }
    if (e.key === 'Enter') {
      const base = selected !== null ? notes[selected] : null;
      const start = base ? Math.min(base.start + base.length, STEPS - 1) : 0;
      const [low, high] = range();
      const added = {
        start,
        length: Math.min(lastLength, STEPS - start),
        note: base?.note ?? Math.round((low + high) / 2),
      };
      selected = notes.length;
      setNotes(part, [...notes, added]);
      app.preview(part, [added.note]);
      return say(added);
    }
    if (selected === null) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      remove(part, selected);
      live.textContent = tr('Noot gewist');
      return;
    }
    const n = notes[selected];
    const [low, high] = range();
    const side = { ArrowLeft: -1, ArrowRight: 1 }[e.key] ?? 0;
    const up = { ArrowUp: 1, ArrowDown: -1 }[e.key] ?? 0;
    if (!side && !up) return;
    e.preventDefault();
    const next = e.shiftKey
      ? { ...n, length: clamp(n.length + side, 1, STEPS - n.start) }
      : {
          ...n,
          start: clamp(n.start + side, 0, STEPS - n.length),
          note: clamp(n.note + up, low, high),
        };
    lastLength = next.length;
    setNotes(
      part,
      notes.map((o, i) => (i === selected ? next : o)),
    );
    if (up) app.preview(part, [next.note]);
    say(next);
  });

  app.onSong(render);
  app.onPart(() => {
    selected = null;
    render();
    center();
  });
  app.onStep((position) => {
    head.hidden = !position || position.section !== null;
    if (position) head.style.left = percent(position.step);
  });
  render();
  return { element: el('div', 'roll-frame', element, live), center };
}
