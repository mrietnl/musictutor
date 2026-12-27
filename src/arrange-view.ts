import type { App } from './app';
import {
  BRIGHTNESS,
  ENDINGS,
  FORMS,
  KINDS,
  KIND_NAMES,
  KIND_TEXT,
  LENGTHS,
  MAX_SECTIONS,
  RHYTHMS,
  type Section,
  type SectionKind,
  advise,
  copyOf,
  energy,
  insertAfter,
  loopLetter,
  makeSection,
  move,
  sectionName,
  seconds,
  totalBars,
  update,
} from './arrange';
import { choice, el } from './controls';
import { chordName } from './harmony';
import { BPM_RANGE, PARTS, PART_NAMES } from './song';
import type { Rhythm } from './rhythms';
import { stylePicker } from './style-picker';
import { low, tr } from './i18n';

const TALLEST = 92;
const NEXT_RHYTHM: Record<Rhythm, Rhythm> = { uit: 'licht', licht: 'vol', vol: 'uit' };

const button = (label: string, onClick: () => void, className = '') => {
  const b = el('button', className, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
};
const choices = <T extends string>(
  label: string,
  names: Record<T, string>,
  onChange: (id: T) => void,
) =>
  choice<T>({
    label,
    items: (Object.keys(names) as T[]).map((id) => ({
      id,
      name: names[id],
      content: () => names[id],
    })),
    onChange,
  });
const field = (label: string, ...children: Node[]) => el('span', 'field', label, ...children);

/** A list that performs an action and then shows its title again. */
function actionList(title: string, options: string[], onPick: (index: number) => void) {
  const list = el('select');
  list.setAttribute('aria-label', title);
  const first = new Option(`${title}…`, '');
  first.disabled = true;
  list.append(first, ...options.map((name, i) => new Option(name, String(i))));
  list.value = '';
  list.addEventListener('change', () => {
    onPick(Number(list.value));
    list.value = '';
  });
  return list;
}

const clock = (total: number) => {
  const s = Math.round(total);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** The whole song as blocks on a time line. */
export function createArrangeView(app: App, onEditLoop: (loop: number) => void) {
  let selected = app.song.sections[0].id;

  const index = () => {
    const i = app.song.sections.findIndex((s) => s.id === selected);
    return i < 0 ? 0 : i;
  };
  const current = () => app.song.sections[index()];
  const setSections = (sections: Section[], remember = true) =>
    app.setSong({ ...app.song, sections }, remember);
  const change = (changes: Partial<Section>) =>
    setSections(update(app.song.sections, current().id, changes));
  const select = (id: string) => {
    selected = id;
    render();
  };

  /* Form, length and tempo */

  const form = actionList(
    tr('Begin met een vorm'),
    FORMS.map((f) => f.name),
    (i) => {
      // A form uses loops A and B; with one loop, everything plays that one.
      const last = app.song.loops.length - 1;
      const sections = FORMS[i].make().map((s) => ({ ...s, loop: Math.min(s.loop, last) }));
      selected = sections[0].id;
      setSections(sections);
    },
  );
  const add = actionList(
    tr('Voeg een deel toe'),
    KINDS.map((k) => KIND_NAMES[k]),
    (i) => {
      const fresh = makeSection(KINDS[i]);
      const section = { ...fresh, loop: Math.min(fresh.loop, app.song.loops.length - 1) };
      const at = index();
      selected = section.id;
      setSections(insertAfter(app.song.sections, at, section));
    },
  );
  const length = el('strong');
  const bpm = el('input');
  bpm.type = 'number';
  bpm.min = String(BPM_RANGE.min);
  bpm.max = String(BPM_RANGE.max);
  bpm.addEventListener('change', () => {
    const value = Math.round(Number(bpm.value)) || app.song.bpm;
    const next = Math.min(BPM_RANGE.max, Math.max(BPM_RANGE.min, value));
    if (next !== app.song.bpm) app.setSong({ ...app.song, bpm: next });
    bpm.value = String(next);
  });
  const style = stylePicker(app);
  const settings = el(
    'div',
    'settings',
    form,
    add,
    el('label', 'field', 'Tempo', bpm),
    el('label', 'field', tr('Ritme'), style.select),
    length,
  );

  /* Time line */

  const track = el('div', 'track');
  const head = el('div', 'playhead');
  head.hidden = true;
  const labels = el(
    'div',
    'track-labels',
    el('span', 'energy', tr('Energie')),
    ...PARTS.map((p) => el('span', '', PART_NAMES[p])),
    el('span', '', tr('Ritme')),
  );
  const timeline = el('div', 'timeline', labels, track);

  function cell(
    section: Section,
    name: string,
    key: string,
    label: string,
    on: boolean,
    act: () => void,
  ) {
    const node = button(label, act, `cell${on ? ' on' : ''}`);
    node.dataset.focus = `${section.id} ${key}`;
    node.setAttribute('aria-label', `${name}: ${key}`);
    return node;
  }

  function renderTrack() {
    const { sections } = app.song;
    const focus = (document.activeElement as HTMLElement | null)?.dataset?.focus;
    const columns = sections.map((s, i) => {
      const name = sectionName(sections, i);
      const bar = el('span', 'level');
      bar.style.height = `${12 + (energy(s) / 10) * (TALLEST - 12)}px`;
      if (s.brightness === 'oplopend') bar.classList.add('rising');
      const block = el(
        'button',
        'block',
        el('span', 'levels', bar),
        el('strong', '', name),
        el('small', '', tr('{0} maten · {1}', s.bars, loopLetter(s.loop))),
      );
      block.type = 'button';
      block.dataset.focus = `${s.id} block`;
      block.dataset.index = String(i);
      block.setAttribute('aria-pressed', String(s.id === current().id));
      // Mouse and touch select on press; this is for the keyboard.
      block.addEventListener('click', () => select(s.id));
      const set = (changes: Partial<Section>) => {
        selected = s.id;
        setSections(update(app.song.sections, s.id, changes));
      };
      const cells = PARTS.map((p) => {
        const node = cell(s, name, PART_NAMES[p], '', s.layers[p], () =>
          set({ layers: { ...s.layers, [p]: !s.layers[p] } }),
        );
        node.setAttribute('aria-pressed', String(s.layers[p]));
        return node;
      });
      const rhythm = cell(
        s,
        name,
        tr('Ritme'),
        s.rhythm === 'uit' ? '' : RHYTHMS[s.rhythm],
        s.rhythm !== 'uit',
        () => set({ rhythm: NEXT_RHYTHM[s.rhythm] }),
      );
      rhythm.classList.add(s.rhythm);
      rhythm.setAttribute('aria-label', tr('{0}: ritme {1}', name, low(RHYTHMS[s.rhythm])));
      const column = el('div', 'column', block, ...cells, rhythm);
      column.dataset.id = s.id;
      column.style.flexGrow = String(s.bars);
      return column;
    });
    track.replaceChildren(...columns, head);
    if (focus)
      track.querySelector<HTMLElement>(`[data-focus="${focus}"]`)?.focus({ preventScroll: true });
  }

  // Drag a block sideways to move the section.
  let drag: { id: string; x: number; moving: boolean } | null = null;
  track.addEventListener('pointerdown', (e) => {
    const block = (e.target as HTMLElement).closest<HTMLElement>('.block');
    if (!block || e.button !== 0) return;
    const id = app.song.sections[Number(block.dataset.index)].id;
    drag = { id, x: e.clientX, moving: false };
    if (id !== current().id) select(id);
  });
  track.addEventListener('pointermove', (e) => {
    if (!drag || !(e.buttons & 1)) return;
    if (!drag.moving) {
      if (Math.abs(e.clientX - drag.x) < 8) return;
      drag.moving = true;
      track.setPointerCapture(e.pointerId);
      track.classList.add('dragging');
      app.remember(app.song);
    }
    const { id } = drag;
    const { sections } = app.song;
    const from = sections.findIndex((s) => s.id === id);
    const middles = [...track.querySelectorAll<HTMLElement>('.column')].map((c) => {
      const box = c.getBoundingClientRect();
      return box.left + box.width / 2;
    });
    // Count the others that lie to the left of the pointer.
    const to = middles.filter((x, i) => i !== from && x < e.clientX).length;
    if (to !== from) setSections(move(sections, from, to), false);
  });
  const drop = () => {
    drag = null;
    track.classList.remove('dragging');
  };
  window.addEventListener('pointerup', drop);
  window.addEventListener('pointercancel', drop);

  app.onStep((position) => {
    const column =
      position?.section &&
      track.querySelector<HTMLElement>(`.column[data-id="${position.section}"]`);
    head.hidden = !column;
    track.querySelectorAll('.column.now').forEach((c) => c !== column && c.classList.remove('now'));
    if (!column) return;
    column.classList.add('now');
    head.style.left = `${column.offsetLeft + position.progress * column.offsetWidth}px`;
  });

  /* The selected section */

  const kind = el('select');
  kind.setAttribute('aria-label', tr('Soort deel'));
  kind.append(...KINDS.map((k) => new Option(KIND_NAMES[k], k)));
  kind.addEventListener('change', () => change({ kind: kind.value as SectionKind }));
  const loops = el('span', 'field');
  const bars = choice<string>({
    label: tr('Aantal maten'),
    items: LENGTHS.map((n) => ({ id: String(n), name: tr('{0} maten', n), content: () => String(n) })),
    onChange: (v) => change({ bars: Number(v) }),
  });
  const brightness = choices(tr('Helderheid'), BRIGHTNESS, (v) => change({ brightness: v }));
  const ending = choices(tr('Laatste maat'), ENDINGS, (v) => change({ ending: v }));
  const from = button(tr('Speel vanaf hier'), () => {
    app.play(current().id);
  });
  const step = (by: number) => {
    const i = index();
    selected = current().id;
    setSections(move(app.song.sections, i, i + by));
  };
  const earlier = button(tr('Eerder'), () => step(-1));
  const later = button(tr('Later'), () => step(1));
  const copy = button(tr('Kopie'), () => {
    const duplicate = copyOf(current());
    const at = index();
    selected = duplicate.id;
    setSections(insertAfter(app.song.sections, at, duplicate));
  });
  const remove = button(tr('Wissen'), () => {
    const { sections } = app.song;
    const i = index();
    const rest = sections.filter((_, n) => n !== i);
    selected = rest[Math.min(i, rest.length - 1)].id;
    setSections(rest);
  });
  const editor = el(
    'section',
    'editor',
    el('div', 'fields', field(tr('Deel'), kind), field(tr('Maten'), bars.element), loops),
    el('div', 'fields', field(tr('Helderheid'), brightness.element)),
    el('div', 'fields', field(tr('Laatste maat'), ending.element)),
    el('div', 'fields', from, earlier, later, copy, remove),
  );

  function renderLoops(section: Section) {
    const { key, loops: all } = app.song;
    const names = (i: number) => all[i].chords.map((c) => chordName(key, c)).join(' ');
    const picker = choice<string>({
      label: tr('Loop'),
      items: all.map((_, i) => ({
        id: String(i),
        name: tr('Loop {0}: {1}', loopLetter(i), names(i)),
        content: () => loopLetter(i),
      })),
      onChange: (v) => {
        change({ loop: Number(v) });
        loops.querySelector<HTMLElement>('input:checked')?.focus();
      },
    });
    picker.show(String(section.loop));
    loops.replaceChildren(
      tr('Loop'),
      picker.element,
      button(tr('{0} bewerken', names(section.loop)), () => onEditLoop(section.loop), 'quiet'),
    );
  }

  /* Explanation and advice */

  const title = el('h2');
  const text = el('p');
  const advice = el('p');
  const fix = button('', () => {
    const { sections, loops: all } = app.song;
    const found = advise(sections, index(), all.length).fix;
    if (found) setSections(found.apply(sections));
  });
  const explanation = el('section', 'explain', title, text, advice, fix);
  explanation.setAttribute('aria-live', 'polite');

  function render() {
    const { sections, bpm: tempo } = app.song;
    const i = index();
    const section = sections[i];
    selected = section.id;
    const total = totalBars(sections);
    length.textContent = tr('{0} maten, {1}', total, clock(seconds(total, tempo)));
    bpm.value = String(tempo);
    style.show();
    add.disabled = copy.disabled = sections.length >= MAX_SECTIONS;
    renderTrack();

    kind.value = section.kind;
    bars.show(String(section.bars));
    brightness.show(section.brightness);
    ending.show(section.ending);
    renderLoops(section);
    earlier.disabled = i === 0;
    later.disabled = i === sections.length - 1;
    remove.disabled = sections.length === 1;

    const found = advise(sections, i, app.song.loops.length);
    title.textContent = sectionName(sections, i);
    text.textContent = KIND_TEXT[section.kind];
    advice.textContent = found.text;
    advice.className = found.fix ? 'advice' : '';
    fix.hidden = !found.fix;
    fix.textContent = found.fix?.label ?? '';
  }

  app.onSong(render);
  render();
  return el(
    'div',
    'view arrange',
    settings,
    timeline,
    el('div', 'chord-area', editor, explanation),
  );
}
