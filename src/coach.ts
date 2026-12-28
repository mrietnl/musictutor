import type { App, State, ViewId } from './app';
import { sectionName } from './arrange';
import { el } from './controls';
import { LESSONS, type Lesson, type Progress } from './lessons';
import type { PartId } from './song';
import { VIEW_NAMES } from './start-view';
import { TROUBLES, type Trouble } from './trouble';
import { tr } from './i18n';

const DONE_KEY = 'musictutor.lessen';

const button = (label: string, onClick: () => void, className = '') => {
  const b = el('button', className, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
};

function loadDone(): Set<string> {
  try {
    const data = JSON.parse(localStorage.getItem(DONE_KEY) ?? '[]');
    return new Set(Array.isArray(data) ? data : []);
  } catch {
    return new Set();
  }
}

export const hasLessons = (view: ViewId) => LESSONS.some((l) => l.view === view);
export const hasTroubles = (view: ViewId) =>
  TROUBLES.some((t) => t.remedies.some((r) => r.view === view));

/** The lessons of one part and first aid, in a strip above your own work. */
export function createCoach(app: App, go: (view: ViewId, part?: PartId) => void) {
  const finished = loadDone();
  const element = el('section', 'coach');
  element.setAttribute('aria-label', tr('Lessen en hulp'));
  element.hidden = true;
  /** What to do when the song, a sound or the playing position changes. */
  /** A list belongs to one page; a lesson that has started goes along to another. */
  let isList = false;
  let onChange: () => void = () => {};
  let onHeard: (section: string | null) => void = () => {};

  app.onSong(() => onChange());
  app.onSound(() => onChange());
  app.onFree(() => onChange());
  app.onStep((position) => position && onHeard(position.section));

  const show = (...content: Node[]) => {
    element.classList.remove('lesson');
    element.replaceChildren(...content);
    element.hidden = false;
    isList = false;
  };
  const close = () => {
    onChange = () => {};
    onHeard = () => {};
    element.hidden = true;
  };
  const heading = (title: string, ...buttons: Node[]) =>
    el('div', 'coach-head', el('h2', '', title), ...buttons);

  /* Lessons */

  function showLessons() {
    close();
    const lessons = LESSONS.filter((l) => l.view === app.view);
    if (!lessons.length) return;
    show(
      heading(tr('Korte lessen'), button(tr('Sluiten'), close)),
      el(
        'div',
        'coach-actions',
        ...lessons.map((l) =>
          button(finished.has(l.id) ? `✓ ${l.title}` : l.title, () => startLesson(l), 'coach-item'),
        ),
      ),
    );
    isList = true;
  }

  function startLesson(lesson: Lesson) {
    const problem = lesson.missing?.(app.song);
    if (problem) {
      show(
        heading(lesson.title, button(tr('Alle lessen'), showLessons), button(tr('Sluiten'), close)),
        el('p', '', problem),
      );
      isList = true;
      return;
    }
    const original = app.state;
    const keep = lesson.view === 'vrij' ? tr('Houd het zo') : tr('Houd mijn nummer zo');
    app.looper.stop();
    go(lesson.view, lesson.part);
    lesson.prepare?.(app);

    let index = 0;
    let before = app.state;
    let heldBefore = app.held;
    let heard = 0;
    let sections: Progress['sections'] = [];
    let done = false;

    const count = el('span', 'coach-count');
    const text = el('p', 'coach-step');
    const after = el('p', 'coach-after');
    after.setAttribute('role', 'status');
    const actions = el('div', 'coach-actions');

    const check = () => {
      if (done) return;
      const { part } = app;
      done = lesson.steps[index].done({
        now: app.state,
        before,
        loop: app.loop,
        held: app.held,
        heldBefore,
        part,
        heard,
        sections,
      });
      if (done) render();
    };

    const enter = (next: number) => {
      index = next;
      before = app.state;
      heldBefore = app.held;
      heard = 0;
      sections = [];
      done = false;
      if (index === lesson.steps.length) return finish();
      render();
      check();
    };

    function render() {
      const step = lesson.steps[index];
      count.textContent = tr('Stap {0} van {1}', index + 1, lesson.steps.length);
      text.textContent = step.text;
      after.textContent = done ? `✓ ${step.after}` : '';
      const next = button(tr('Verder'), () => enter(index + 1), 'primary');
      const act = step.action && button(step.action.label, () => step.action!.run(app), 'primary');
      const skip = button(tr('Sla over'), () => enter(index + 1));
      actions.replaceChildren(...(done ? [next] : act ? [act, skip] : [skip]));
    }

    function finish() {
      onChange = () => {};
      onHeard = () => {};
      finished.add(lesson.id);
      try {
        localStorage.setItem(DONE_KEY, JSON.stringify([...finished]));
      } catch {
        // Only the tick marks are lost.
      }
      const result = app.state;
      const changed = !sameState(result, original);
      show(
        heading(tr('Klaar: {0}', lesson.title)),
        el('p', 'coach-step', lesson.lesson),
        el(
          'div',
          'coach-actions',
          button(changed ? keep : tr('Alle lessen'), showLessons, 'primary'),
          ...(changed
            ? [
                button(tr('Zet terug zoals het was'), () => {
                  app.setState(original);
                  showLessons();
                }),
              ]
            : []),
          button(tr('Sluiten'), close),
        ),
      );
    }

    show(
      heading(
        lesson.title,
        count,
        button(tr('Stop de les'), () => {
          if (sameState(app.state, original)) return showLessons();
          onChange = () => {};
          onHeard = () => {};
          show(
            heading(tr('Les gestopt')),
            el('p', '', tr('Wil je bewaren wat je tot nu toe hebt veranderd?')),
            el(
              'div',
              'coach-actions',
              button(keep, showLessons, 'primary'),
              button(tr('Zet terug zoals het was'), () => {
                app.setState(original);
                showLessons();
              }),
            ),
          );
        }),
      ),
      text,
      after,
      actions,
    );
    element.classList.add('lesson');
    onChange = check;
    onHeard = (section) => {
      heard++;
      if (section) {
        const last = sections.at(-1);
        if (last?.id === section) last.steps++;
        else sections.push({ id: section, steps: 1 });
      }
      check();
    };
    enter(0);
  }

  /* First aid */

  function showTroubles() {
    close();
    show(
      heading(tr('Waar loop je vast?'), button(tr('Sluiten'), close)),
      el(
        'div',
        'coach-actions',
        ...TROUBLES.map((t) => button(t.title, () => showTrouble(t), 'coach-item')),
      ),
    );
    isList = true;
  }

  function showTrouble(trouble: Trouble) {
    // Each tick is worked out from `base`, so every idea can go on and off in any order.
    let base = app.state;
    let latest = base;
    let active = trouble.remedies.map(() => false);
    const list = el('div', 'coach-groups');

    const combine = () =>
      trouble.remedies.reduce(
        (state, r, i) => (active[i] ? (r.apply(state) ?? state) : state),
        base,
      );

    const render = () => {
      const focused = list.contains(document.activeElement)
        ? (document.activeElement as HTMLInputElement).value
        : null;
      list.replaceChildren(
        ...trouble.remedies.map((remedy, i) => {
          const possible = active[i] || remedy.apply(latest) !== null;
          const input = el('input');
          input.type = 'checkbox';
          input.value = String(i);
          input.checked = active[i];
          input.disabled = !possible;
          input.addEventListener('change', () => {
            active[i] = input.checked;
            latest = combine();
            app.setState(latest);
            render();
          });
          const label = el('label', 'remedy', input, el('strong', '', VIEW_NAMES[remedy.view]));
          return el(
            'div',
            'coach-group',
            label,
            el('p', '', remedy.text),
            ...(possible
              ? []
              : [el('p', 'coach-note', tr('Dit doet je nummer al, of het past hier niet.'))]),
          );
        }),
      );
      if (focused !== null) list.querySelector<HTMLElement>(`input[value="${focused}"]`)?.focus();
    };

    const target = trouble.listen(app.song);
    const name = target ? sectionName(app.song.sections, app.song.sections.indexOf(target)) : '';
    const listen = button(
      target ? tr('Speel vanaf {0}', name) : tr('Speel af'),
      () => {
        go('opbouw');
        app.looper.stop();
        app.play(trouble.listen(app.song)?.id);
      },
      'primary',
    );
    show(
      heading(trouble.title, listen, button(tr('Andere vraag'), showTroubles), button(tr('Klaar'), close)),
      el(
        'p',
        '',
        tr('Drie ideeën. Zet ze aan en uit terwijl het nummer speelt, en houd wat je bevalt.'),
      ),
      list,
    );
    onChange = () => {
      if (sameState(app.state, latest)) return;
      // You changed something yourself: go on from there.
      base = latest = app.state;
      active = trouble.remedies.map(() => false);
      render();
    };
    render();
  }

  /** You went to another page. */
  const leave = () => {
    if (isList) close();
  };
  return { element, showLessons, showTroubles, leave };
}

const sameState = (a: State, b: State) =>
  a.song === b.song &&
  a.free === b.free &&
  (Object.keys(a.sounds) as PartId[]).every((p) => a.sounds[p] === b.sounds[p]);
