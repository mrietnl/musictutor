import type { App } from './app';
import { circuitResponseDb } from './circuit';
import { choice, el, svg } from './controls';
import { filterResponseDb } from './filter-curve';
import { LiveNote, noteLabel } from './live';
import { screen, spectrumScreen, waveScreen, screenColors } from './screens';
import { POINTS } from './signals';
import { METER_HEIGHT, type Text } from './symbols';
import type { Page, Picture, Topic } from './topic';
import { envelopeTopic } from './topic-envelope';
import { filterTopic } from './topic-filter';
import { lfoTopic } from './topic-lfo';
import { oscillatorTopic } from './topic-oscillator';
import { togetherTopic } from './topic-together';
import { vcaTopic } from './topic-vca';
import { tr } from './i18n';

const speed = ({ seconds, playSeconds }: Picture) => {
  const slower = playSeconds / seconds;
  return slower < 1.05
    ? tr('op ware snelheid')
    : tr('{0} keer vertraagd', slower < 9.5 ? slower.toFixed(1).replace('.0', '') : Math.round(slower));
};

/** Explains the electronics behind each part of the synthesizer, one step at a time. */
export function createElectronicsView(app: App) {
  const page: Page = {
    update: () => update(),
    showExample: () => {
      live.forget();
      following = false;
      update();
    },
    patch: () => app.sound.patch,
  };
  const topics = [
    oscillatorTopic,
    filterTopic,
    envelopeTopic,
    vcaTopic,
    lfoTopic,
    togetherTopic,
  ].map((make) => make(page));
  /** Every topic remembers the step you were at. */
  const at = new Map(topics.map((t) => [t, t.steps[0].id]));
  let topic: Topic = topics[0];
  let picture: Picture;
  const stepId = () => at.get(topic)!;
  const step = () => topic.steps.find((s) => s.id === stepId())!;

  /* Explanation */

  const title = el('h2');
  const text = el('p');
  const tryThis = el('p', 'try');
  const explanation = el('section', 'explain', title, text, tryThis);
  explanation.setAttribute('aria-live', 'polite');
  const explain = (t: Text) => {
    title.textContent = t.title;
    text.textContent = t.text;
    tryThis.textContent = t.tryThis;
  };

  /* Diagram */

  const board = el('div');
  let drawing: SVGSVGElement;
  const pick = (target: EventTarget | null) => {
    const chosen = (target as Element | null)?.closest<SVGGElement>('[data-part-name]');
    if (!chosen) return;
    select(chosen.classList.contains('chosen') ? null : chosen.dataset.partName!);
  };
  function select(name: string | null) {
    for (const p of drawing.querySelectorAll<SVGGElement>('[data-part-name]')) {
      const chosen = p.dataset.partName === name;
      p.classList.toggle('chosen', chosen);
      p.setAttribute('aria-pressed', String(chosen));
    }
    explain(name ? topic.parts[name] : step());
  }
  board.addEventListener('click', (e) => pick(e.target));
  board.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    pick(e.target);
  });

  function draw() {
    const { viewBox, drawing: shapes, name } = step();
    drawing = svg(
      `<svg class="circuit" viewBox="${viewBox}" role="group" aria-label="${tr('Schema: {0}', name)}">${shapes}</svg>`,
    );
    for (const p of drawing.querySelectorAll<SVGGElement>('[data-part-name]'))
      p.setAttribute('aria-label', topic.parts[p.dataset.partName!].title);
    board.replaceChildren(drawing);
  }

  /* Voltage in slow motion */

  const scope = screen(tr('Spanning'), tr('De spanning in de schakeling, vertraagd'));
  scope.element.classList.add('scope');
  const caption = el('p', 'usage');
  const LINES = {
    in: { color: 'text', width: 1.25, dash: [] },
    grens: { color: 'filter', width: 1.25, dash: [5, 5] },
    uit: { color: 'sound', width: 3, dash: [] },
  } as const;
  /** 0 to 1 within the picture. */
  let moment = 0;
  let moving = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let before = 0;
  const live = new LiveNote();
  /** The picture follows your keys instead of showing the example. */
  let following = false;
  let shownNote = 0;

  const pause = el('button');
  pause.type = 'button';
  const setMoving = (on: boolean) => {
    moving = on;
    pause.textContent = on ? tr('Zet beeld stil') : tr('Laat beeld lopen');
  };
  pause.addEventListener('click', () => setMoving(!moving));
  setMoving(moving);

  const scrub = (e: PointerEvent) => {
    const box = scope.element.getBoundingClientRect();
    moment = Math.min(0.999, Math.max(0, (e.clientX - box.left) / box.width));
  };
  scope.element.addEventListener('pointerdown', (e) => {
    scope.element.setPointerCapture(e.pointerId);
    setMoving(false);
    scrub(e);
  });
  scope.element.addEventListener('pointermove', (e) => {
    if (scope.element.hasPointerCapture(e.pointerId)) scrub(e);
  });

  function drawScope() {
    const { g, w, h } = scope.begin();
    const colors = screenColors();
    const y = (v: number) => h * 0.46 - v * h * 0.36;
    g.strokeStyle = colors.grid;
    g.beginPath();
    g.moveTo(0, y(0));
    g.lineTo(w, y(0));
    g.stroke();
    g.lineJoin = 'round';
    for (const { values, kind } of picture.lines) {
      g.strokeStyle = colors[LINES[kind].color];
      g.lineWidth = LINES[kind].width;
      g.setLineDash(LINES[kind].dash);
      g.beginPath();
      values.forEach((v, p) => g.lineTo((p / (POINTS - 1)) * w, y(v)));
      g.stroke();
    }
    g.setLineDash([]);
    const { values, kind } = picture.lines[picture.lines.length - 1];
    g.fillStyle = colors[LINES[kind].color];
    g.beginPath();
    g.arc(moment * w, y(values[Math.floor(moment * POINTS)]), 5, 0, 2 * Math.PI);
    g.fill();
  }

  function moveDiagram() {
    const p = Math.floor(moment * POINTS);
    const value = (index: string | undefined) => picture.signals[Number(index)][p];
    for (const bar of drawing.querySelectorAll<SVGElement>('[data-level]')) {
      const height = METER_HEIGHT * Math.min(1, Math.max(0, value(bar.dataset.level)));
      bar.setAttribute('height', String(height));
      bar.setAttribute('y', String(Number(bar.dataset.top) + METER_HEIGHT - height));
    }
    // The charge that went through the resistor is what the capacitor now holds.
    for (const dots of drawing.querySelectorAll<SVGElement>('[data-charges]'))
      dots.setAttribute('transform', `translate(${(value(dots.dataset.charges) - 0.5) * 40} 0)`);
    for (const shape of drawing.querySelectorAll<SVGElement>('[data-glow]'))
      shape.style.opacity = String(0.2 + 0.8 * Math.min(1, Math.max(0, value(shape.dataset.glow))));
    for (const shape of drawing.querySelectorAll<SVGElement>('[data-when]')) {
      const [index, wanted] = shape.dataset.when!.split(':');
      shape.style.display = value(index) === Number(wanted) ? '' : 'none';
    }
  }

  /** Brings the picture up to date with your keys, or back to the example. */
  function follow(seconds: number) {
    if (live.active) live.advance(seconds, app.engine.now);
    if (live.active !== following) {
      following = live.active;
      moment = 0;
      update();
    } else if (following && topic.follows(stepId()) === 'tijd') {
      picture = topic.picture(stepId(), live);
      describe();
    } else if (following && live.note !== shownNote) update();
  }

  const frame = (now: number) => {
    if (scope.element.offsetParent) {
      const seconds = (now - before) / 1000;
      if (moving) {
        follow(seconds);
        // What happens now is at the right edge; a slow picture runs from left to right.
        if (following && topic.follows(stepId()) === 'tijd') moment = 0.999;
        else moment = (moment + Math.min(0.1, seconds) / picture.playSeconds) % 1;
      }
      drawScope();
      moveDiagram();
    }
    before = now;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  /* Sound */

  const spectrum = spectrumScreen(
    () => app.engine,
    (f, rate) => {
      const { patch, circuit } = topic.experiment(stepId());
      if (circuit) return circuitResponseDb(f, circuit, rate);
      const { cutoff, resonance } = patch(app.sound.patch);
      return filterResponseDb(f, cutoff, resonance, rate);
    },
  );
  const wave = waveScreen(() => app.engine);
  const heard = el('p', 'usage');

  /* Controls */

  const knobs = el('div', 'row');
  const pictureControls = el('div', 'settings');
  for (const { controls } of topics)
    for (const c of controls) (c.place === 'klank' ? knobs : pictureControls).append(c.element);
  pictureControls.append(pause);

  function describe() {
    const note = following && topic.follows(stepId()) === 'toon';
    const words = tr('{0}{1}, {2}. Sleep om zelf te kijken.', note ? tr('Jouw noot {0}. ', noteLabel(live.note)) : '', picture.caption, speed(picture));
    if (caption.textContent !== words) caption.textContent = words;
    for (const t of drawing.querySelectorAll<SVGElement>('[data-reading]')) {
      const reading = picture.readings?.[t.dataset.reading!] ?? '';
      if (t.textContent !== reading) t.textContent = reading;
    }
  }

  function update() {
    picture = topic.picture(stepId(), following ? live : undefined);
    shownNote = live.note;
    describe();
    for (const s of drawing.querySelectorAll<SVGElement>('[data-shift]'))
      s.setAttribute('transform', `translate(0 ${picture.shifts?.[s.dataset.shift!] ?? 0})`);
    // The wire that joins a sliding contact to the wire that stays in place.
    for (const l of drawing.querySelectorAll<SVGElement>('[data-link]')) {
      const { link, x, from, to } = l.dataset;
      l.setAttribute('d', `M${x} ${Number(from) + (picture.shifts?.[link!] ?? 0)}V${to}`);
    }
    app.setExperiment(topic.experiment(stepId()));
  }

  function show() {
    for (const t of topics)
      for (const c of t.controls)
        c.element.hidden = t !== topic || !(c.steps?.includes(stepId()) ?? true);
    for (const [t, picker] of stepPickers) picker.element.hidden = t !== topic;
    spectrum.hidden = topic.screen !== 'spectrum';
    wave.hidden = topic.screen !== 'golf';
    heard.textContent = tr('{0} Aan je nummer verandert niets.', typeof topic.heard === 'string' ? topic.heard : topic.heard(stepId()));
    moment = 0;
    draw();
    select(null);
    update();
  }

  const topicPicker = choice<string>({
    label: tr('Onderdeel van de synthesizer'),
    className: 'topics',
    items: topics.map((t) => ({ id: t.id, name: t.name, content: () => t.name })),
    onChange: (id) => {
      topic = topics.find((t) => t.id === id)!;
      show();
    },
  });
  topicPicker.show(topic.id);
  const stepPickers = new Map(
    topics.map((t) => {
      const picker = choice<string>({
        label: tr('Stap bij {0}', t.name),
        items: t.steps.map(({ id, name }) => ({ id, name, content: () => name })),
        onChange: (id) => {
          at.set(t, id);
          show();
        },
      });
      picker.show(t.steps[0].id);
      return [t, picker] as const;
    }),
  );
  show();
  // The picture of the VCA follows the envelope of the part you play.
  app.onPart(update);
  app.onSound(update);

  const element = el(
    'div',
    'view electronics',
    el(
      'div',
      'settings',
      topicPicker.element,
      ...[...stepPickers.values()].map((picker) => picker.element),
    ),
    el(
      'div',
      'circuit-area',
      el(
        'div',
        'module sound',
        board,
        knobs,
        el('p', 'usage', tr('Klik op een onderdeel in het schema voor uitleg.')),
      ),
      el('div', 'circuit-side', explanation, pictureControls, scope.element, caption),
    ),
    el('div', 'circuit-heard', spectrum, wave, heard),
  );
  return {
    element,
    /** A key of the part you play goes down or up, by hand or from the loop. */
    note(note: number, on: boolean) {
      if (on) {
        live.press(note);
        // Playing always brings the picture back to life.
        if (app.view === 'elektronica') setMoving(true);
      } else live.release(note);
    },
    silence: () => live.releaseAll(),
  };
}
