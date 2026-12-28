import { el, envelopeGraph, knob, waveChoice } from './controls';
import { filterResponseDb } from './filter-curve';
import { decimal, low, tr } from './i18n';
import {
  BPM,
  type Cable,
  FULL,
  type Refusal,
  SCALE,
  STEPS,
  type Switch,
  ZERO_VOLTS,
  cableBetween,
  cableInto,
  clearSteps,
  connectedTo,
  flip,
  isAudible,
  isTicking,
  plug,
  rollSteps,
  sameCable,
  setKnob,
  setNote,
  setStep,
  trackOf,
  troubles,
  unplug,
  voltsOf,
  withSecondSynth,
} from './modular';
import {
  INSTRUMENTS,
  type Instrument,
  addInstrument,
  endName,
  handModules,
  handName,
  heardAt,
  instrumentName,
  lackOf,
  modulesInUse,
  noteStarts,
  playedBy,
  reasonOf,
  routeOf,
  usualEnd,
  verbOf,
  withoutModules,
} from './modular-cables';
import './modular.css';
import { EXAMPLES, EXAMPLE_GROUPS } from './modular-examples';
import {
  KIND_NAMES,
  MODULES,
  MODULE_IDS,
  NOTE_ROWS,
  type ModuleId,
  type ModuleKnob,
  type Port,
  SYNTH,
  SYNTH_2,
  TRACKS,
  asFirst,
  ownerName,
  portOf,
} from './modular-modules';
import type { Modular, SynthId } from './modular-player';
import { noteName } from './notes';
import { hertz } from './scape-knobs';
import { drawResponse, liveSpectrum, screen, screenColors } from './screens';

/** Complete instruments, each in one module. */
const READY = ['kick', 'snare', 'hihat', 'bel'] as const;
/** Pixels from a cable where a click still counts. */
const REACH = 9;
/** Seconds that fit in the scope when it shows something slow. */
const SLOW_SECONDS = 3;
const SLOW_POINTS = 360;
/** Milliseconds that a cable lights up when a tick runs through it. */
const FLASH = 110;
/** Milliseconds that a tick takes through a cable, also when it plays slowly. */
const TRAVEL = { normal: 160, slow: 600 };

const REFUSALS: Record<Refusal, (a: Port, b: Port) => string> = {
  'zelfde-kant': (a) =>
    a.side === 'uit'
      ? tr('Dat zijn twee uitgangen. Een kabel gaat van een uitgang naar een ingang.')
      : tr('Dat zijn twee ingangen. Een kabel gaat van een uitgang naar een ingang.'),
  'andere-soort': (a, b) =>
    tr(
      'Deze kabel is voor {0} en hier hoort {1}. Kies een aansluiting met dezelfde vorm.',
      KIND_NAMES[a.kind],
      KIND_NAMES[b.kind],
    ),
  rondje: () => tr('Zo zou het geluid in een rondje lopen. Kies een andere ingang.'),
};

const button = (label: string, onClick: () => void, className = '') => {
  const b = el('button', className, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
};
const volts = (v: number, digits: number) => `${decimal(v, digits)} V`;

type Point = { x: number; y: number };

const NS = 'http://www.w3.org/2000/svg';

/** The drawn cables, on top of the modules. */
class Wires {
  readonly element = document.createElementNS(NS, 'svg');
  private readonly groups = new Map<string, SVGGElement>();

  constructor() {
    this.element.setAttribute('class', 'cables');
    this.element.setAttribute('aria-hidden', 'true');
  }

  /** Leaves an output downwards and enters an input from above, or a mixer channel from the side. */
  static curve(a: Point, b: Point, end: 'boven' | 'zij' | 'los') {
    const slack = Math.min(80, 24 + Math.hypot(b.x - a.x, b.y - a.y) * 0.22);
    const x = end === 'zij' ? b.x - slack : b.x;
    const y = end === 'boven' ? b.y - slack : b.y;
    return `M${a.x} ${a.y}C${a.x} ${a.y + slack} ${x} ${y} ${b.x} ${b.y}`;
  }

  /** Shows exactly these cables. */
  show(cables: { id: string; className: string; d: string; verb: string }[]) {
    const wanted = new Set(cables.map((c) => c.id));
    for (const [id, group] of this.groups)
      if (!wanted.has(id)) {
        group.remove();
        this.groups.delete(id);
      }
    for (const { id, className, d, verb } of cables) {
      const group = this.groups.get(id) ?? this.add(id);
      group.setAttribute('class', className);
      const [edge, core, flow, arrows, label] = group.children as unknown as [
        SVGPathElement,
        SVGPathElement,
        SVGPathElement,
        SVGPathElement,
        SVGTextElement,
      ];
      edge.setAttribute('d', d);
      if (core.getAttribute('d') !== d) {
        core.setAttribute('d', d);
        flow.setAttribute('d', d);
        arrows.setAttribute('d', arrowsOn(core));
      }
      label.textContent = verb;
      if (!verb) continue;
      const { x, y } = core.getPointAtLength(core.getTotalLength() * 0.55);
      label.setAttribute('x', String(x));
      label.setAttribute('y', String(y + 4));
    }
  }

  get(id: string) {
    return this.groups.get(id);
  }

  /** Sends a dot through the cable, from the output to the input. */
  pulse(id: string, duration: number) {
    const group = this.groups.get(id);
    const d = group?.children[1].getAttribute('d');
    if (!group || !d || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const dot = document.createElementNS(NS, 'circle');
    dot.setAttribute('class', 'pulse');
    dot.setAttribute('r', '7');
    dot.style.offsetPath = `path('${d}')`;
    group.append(dot);
    const run = dot.animate([{ offsetDistance: '0%' }, { offsetDistance: '100%' }], { duration });
    run.onfinish = run.oncancel = () => dot.remove();
  }

  /** The cable at this place, if there is one. */
  near(x: number, y: number) {
    let best = { id: '', distance: REACH };
    for (const [id, group] of this.groups) {
      const path = group.children[1] as SVGPathElement;
      const length = path.getTotalLength();
      for (let at = 0; at <= length; at += 4) {
        const p = path.getPointAtLength(at);
        const distance = Math.hypot(p.x - x, p.y - y);
        if (distance < best.distance) best = { id, distance };
      }
    }
    return best.id;
  }

  private add(id: string) {
    const group = document.createElementNS(NS, 'g');
    for (const name of ['edge', 'core', 'flow', 'arrows']) {
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('class', name);
      group.append(path);
    }
    group.append(document.createElementNS(NS, 'text'));
    this.element.append(group);
    this.groups.set(id, group);
    return group;
  }
}
/** Arrowheads along a path, one of them right before the end. */
function arrowsOn(path: SVGPathElement): string {
  const length = path.getTotalLength();
  // Never in the middle, where the word on the cable is.
  const places = [length - 20, ...(length > 110 ? [length * 0.28] : []), ...(length > 420 ? [length * 0.78] : [])];
  return places
    .filter((at) => at > 12)
    .map((at) => {
      const [a, b] = [path.getPointAtLength(at - 5), path.getPointAtLength(at + 5)];
      const size = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const [dx, dy] = [((b.x - a.x) / size) * 6, ((b.y - a.y) / size) * 6];
      const [x, y] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
      return `M${x + dx} ${y + dy}L${x - dx - dy} ${y - dy + dx}L${x - dx + dy} ${y - dy - dx}Z`;
    })
    .join('');
}
const wireId = (c: Cable) => `${c.from} ${c.to}`;

/** A step sequencer, a few modules, and the cables between them. */
export function createModularView(player: Modular) {
  /** Everything that follows a change of the rig. */
  const refreshers: (() => void)[] = [];
  /** The modules in the rack: those with a cable, and those you put there. */
  let placed = new Set<ModuleId>();

  /* The bar on top */

  const play = button(tr('Start'), () => (player.playing ? player.stop() : player.start()), 'play');
  const tempo = el('input');
  tempo.type = 'number';
  tempo.min = String(BPM.min);
  tempo.max = String(BPM.max);
  tempo.addEventListener('change', () => {
    const wanted = Math.round(tempo.valueAsNumber);
    if (Number.isFinite(wanted)) {
      const bpm = Math.min(BPM.max, Math.max(BPM.min, wanted));
      player.change({ ...player.rig, bpm });
    }
    tempo.value = String(player.rig.bpm);
    // The letters on the keyboard are for playing again.
    tempo.blur();
  });
  const slow = button(tr('Vertraagd'), () => {
    player.setSlow(!player.slow);
    if (player.slow) player.start();
  });
  slow.title = tr('Speelt stap voor stap, en vertelt onder de vakjes wat er gebeurt.');
  const dice = button(tr('Dobbel stappen'), () => player.change(rollSteps(player.rig)));
  dice.title = tr('Nieuwe stappen en noten. De kabels en knoppen blijven zoals ze zijn.');
  const clear = button(tr('Wis stappen'), () => player.change(clearSteps(player.rig)));
  const pull = button(tr('Alle kabels los'), () => player.change({ ...player.rig, cables: [] }));
  const back = button(tr('Stap terug'), () => player.undo());
  refreshers.push(() => {
    play.textContent = player.playing ? tr('Stop') : tr('Start');
    play.classList.toggle('playing', player.playing);
    slow.setAttribute('aria-pressed', String(player.slow));
    if (document.activeElement !== tempo) tempo.value = String(player.rig.bpm);
    back.disabled = !player.canUndo;
    pull.disabled = !player.rig.cables.length;
  });

  /* What plays along */

  const metronome = button(tr('Metronoom'), () =>
    player.setMetronome({ metronome: !player.metronome.metronome }),
  );
  metronome.title = tr('Tikt op elke tel. De eerste tel van de maat klinkt hoger.');
  const loudness = el('input');
  loudness.type = 'range';
  loudness.min = '0';
  loudness.max = '1';
  loudness.step = '0.05';
  loudness.addEventListener('input', () => player.setMetronome({ volume: loudness.valueAsNumber }));
  const backing = el(
    'section',
    'settings backing',
    el('h2', '', tr('Speelt mee')),
    metronome,
    el('label', 'field', tr('Volume'), loudness),
    el('p', '', tr('Dit staat los van je kabels en sporen. Je hoort het zodra je op Start drukt.')),
  );
  refreshers.push(() => {
    metronome.setAttribute('aria-pressed', String(player.metronome.metronome));
    loudness.value = String(player.metronome.volume);
  });

  /* Examples, with what there is to hear and to try */

  const note = el('p', 'example-note');
  note.hidden = true;
  const examples = EXAMPLES.map(({ name, group, text, tip, rig }) => {
    const chip = button(name, () => {
      placed = new Set();
      // Your own synth stays as you left it.
      player.change(withSecondSynth(rig, player.rig));
      choose('seq');
      note.replaceChildren(el('strong', '', name), ` ${text} `, tr('Probeer: {0}', tip));
      note.hidden = false;
      for (const other of examples)
        other.chip.setAttribute('aria-pressed', String(other.chip === chip));
    });
    chip.setAttribute('aria-pressed', 'false');
    chip.title = text;
    return { group, chip };
  });
  const examplePanel = el(
    'div',
    'example-groups',
    ...Object.entries(EXAMPLE_GROUPS).map(([group, name]) =>
      el(
        'section',
        '',
        el('h3', '', name),
        el('div', 'chips', ...examples.filter((e) => e.group === group).map((e) => e.chip)),
      ),
    ),
  );

  /* Sockets. You drag a cable, or click both ends. */

  const jacks = new Map<string, HTMLButtonElement>();
  /** The loose end in your hand. */
  let held: {
    /** Where the other end is. */
    port: Port;
    /** The cable you took it from. */
    lifted: Cable | null;
    /** The socket you picked it up at. */
    picked: string;
    x: number;
    y: number;
  } | null = null;
  let refusal = '';
  const status = el('p', 'modular-status');
  status.setAttribute('role', 'status');

  const showStatus = () => {
    const text = held
      ? tr(
          'Je hebt een kabel voor {0} vast. Klik op een aansluiting die oplicht, of ernaast om hem los te laten.',
          KIND_NAMES[held.port.kind],
        )
      : refusal ||
        troubles(player.rig)[0] ||
        tr('Alles is goed verbonden. Klik op een kabel of een module om te lezen wat die doet.');
    if (status.textContent !== text) status.textContent = text;
  };

  const hold = (next: typeof held) => {
    held = next;
    element.classList.toggle('holding', !!held);
    for (const [id, jack] of jacks)
      jack.classList.toggle(
        'fits',
        !!held && typeof cableBetween(held.port, portOf(id)!) !== 'string',
      );
    showStatus();
    drawCables();
  };

  /** Takes the end of the cable in this input, or a new cable. */
  const take = (id: string, x: number, y: number) => {
    refusal = '';
    const lifted = cableInto(player.rig, id) ?? null;
    hold({ port: portOf(lifted ? lifted.from : id)!, lifted, picked: id, x, y });
  };

  /** Puts the loose end into a socket, or lets it go. */
  const drop = (id: string | null) => {
    if (!held) return;
    const { port, lifted, picked } = held;
    let message = '';
    if (id !== picked) {
      const without = lifted ? unplug(player.rig, lifted) : player.rig;
      const next = id ? plug(without, port.id, id) : without;
      if (typeof next === 'string') message = REFUSALS[next](port, portOf(id!)!);
      else player.change(next);
    }
    refusal = message;
    hold(null);
  };

  const makeJack = (id: string) => {
    const port = portOf(id)!;
    const jack = el(
      'button',
      `jack ${port.kind} ${port.side}`,
      el('i'),
      el('span', '', port.label),
    );
    jack.type = 'button';
    jack.dataset.port = id;
    jack.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      // Anywhere else, a press lets the cable go.
      e.stopPropagation();
      const cable = port.side === 'in' ? cableInto(player.rig, id) : undefined;
      choose(port.module, port.side === 'uit' ? id : undefined, cable && wireId(cable));
      if (held) drop(id);
      else take(id, e.clientX, e.clientY);
    });
    // With the keyboard: Enter on both ends.
    jack.addEventListener('click', (e) => {
      if (e.detail !== 0) return;
      const { left, top } = jack.getBoundingClientRect();
      if (held) drop(id);
      else take(id, left, top - 20);
    });
    const name = fullName(port.module);
    const about =
      port.side === 'uit'
        ? tr('{0}, uitgang {1}, {2}', name, port.label, KIND_NAMES[port.kind])
        : tr('{0}, ingang {1}, {2}', name, port.label, KIND_NAMES[port.kind]);
    refreshers.push(() => {
      const others = connectedTo(player.rig, id);
      jack.classList.toggle('used', others.length > 0);
      jack.setAttribute(
        'aria-label',
        `${about}, ${others.length ? tr('verbonden met {0}', others.join(', ')) : tr('geen kabel')}`,
      );
    });
    jacks.set(id, jack);
    return jack;
  };
  const jackRow = (module: ModuleId, side: Port['side']) =>
    el(
      'div',
      `jacks ${side}`,
      ...MODULES[module].ports.filter((p) => p.side === side).map((p) => makeJack(p.id)),
    );

  window.addEventListener('pointermove', (e) => {
    if (!held) return;
    held.x = e.clientX;
    held.y = e.clientY;
    drawCables();
  });
  window.addEventListener('pointerup', (e) => {
    if (!held) return;
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.jack');
    const id = over?.dataset.port ?? null;
    // Let go where you picked it up: that was a click, and the cable stays in your hand.
    if (id !== held.picked) drop(id);
  });
  window.addEventListener('pointercancel', () => {
    if (held) hold(null);
  });
  window.addEventListener('pointerdown', () => drop(null));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && held) hold(null);
  });

  /* Modules */

  /** Both synths have the same modules, and a screen reader does not see the frame. */
  const fullName = (module: ModuleId) =>
    SYNTH_2.includes(module) ? `Synth 2, ${low(MODULES[module].name)}` : MODULES[module].name;

  const makeKnob = (module: ModuleId, spec: ModuleKnob, owner = fullName(module)) => {
    const { key: name, label, help } = spec;
    let shown = NaN;
    const control = knob({
      label,
      name: `${owner}, ${low(label)}`,
      range: spec.range,
      help,
      format: spec.format,
      resetTo: () => spec.start,
      onChange: (v) => {
        // Showing this again would undo the small steps between two whole numbers.
        shown = v;
        player.change(setKnob(player.rig, module, name, v), `${module} ${name}`);
      },
    });
    refreshers.push(() => {
      const v = player.rig.knobs[module][name];
      if (v !== shown) control.show(v);
      shown = v;
    });
    return control.element;
  };

  const cards = new Map<ModuleId, HTMLElement>();
  const card = (module: ModuleId, className: string, ...children: Node[]) => {
    const section = el('section', `module rack-${asFirst(module)} ${className}`, ...children);
    section.setAttribute('aria-label', fullName(module));
    section.addEventListener('pointerdown', () => choose(module));
    refreshers.push(() => (section.hidden = !placed.has(module)));
    section.addEventListener('focusin', () => {
      if (chosen !== module) choose(module);
    });
    cards.set(module, section);
    return section;
  };

  /** Takes a module out of the rack. */
  const away = (module: ModuleId) => {
    const b = button('×', () => {
      placed.delete(module);
      const next = withoutModules(player.rig, [module]);
      if (next.cables.length === player.rig.cables.length) refresh();
      else player.change(next);
    }, 'rack-away');
    b.title = tr('{0} weghalen', fullName(module));
    b.setAttribute('aria-label', b.title);
    // It is about to disappear, so do not choose it first.
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    return b;
  };

  /** The envelope as a line, with a dot that shows how far it is. */
  const envelopePicture = (n: SynthId) => {
    const graph = envelopeGraph(true);
    refreshers.push(() => {
      const { attack, decay, sustain, release } = player.rig.knobs[`env${n}` as const];
      graph.show(attack, decay, sustain, release);
    });
    const follow = () => {
      if (graph.element.getClientRects().length) graph.mark(player.envelopeSpot(n));
      requestAnimationFrame(follow);
    };
    requestAnimationFrame(follow);
    return graph.element;
  };

  /** What goes into the filter as a line, what comes out filled in, and the cutoff. */
  const filterPicture = (n: SynthId) =>
    liveSpectrum(
      tr('Spectrum en cutoff'),
      tr('De tonen van laag naar hoog, voor en na het filter, met de cutoff erin'),
      () => player.filter(n)?.after ?? null,
      (frame) => {
        const { g, w, h, x, trace, colors } = frame;
        const { cutoff, resonantie } = player.rig.knobs[`filter${n}` as const];
        const live = player.filter(n);
        if (live) {
          g.strokeStyle = colors.text;
          g.lineWidth = 1;
          g.globalAlpha = 0.6;
          g.beginPath();
          trace(live.before);
          g.stroke();
          g.globalAlpha = 1;
        }
        // An envelope or LFO in Sturing moves the cutoff, and then the line moves along.
        const cents = live ? (live.steer.getValue() as Float32Array).at(-1)! : 0;
        const now = Math.min(20000, Math.max(20, cutoff * 2 ** (cents / 1200)));
        drawResponse(frame, (f) => filterResponseDb(f, now, resonantie, live?.after.context.sampleRate ?? 48000));
        const at = Math.min(w - 1, Math.max(1, x(now)));
        g.setLineDash([4, 3]);
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(at, 22);
        g.lineTo(at, h);
        g.stroke();
        g.setLineDash([]);
        g.fillStyle = colors.filter;
        g.textAlign = at > w / 2 ? 'right' : 'left';
        g.fillText(hertz(now), at + (at > w / 2 ? -5 : 5), 33);
        g.textAlign = 'left';
      },
    );

  const makeModule = (module: ModuleId) => {
    const { name, wave, knobs } = MODULES[module];
    const kind = asFirst(module);
    const n: SynthId = kind === module ? '' : '2';
    const parts: Node[] = [
      el('div', 'rack-head', el('h2', '', name), jackRow(module, 'in'), away(module)),
      ...(kind === 'env' ? [envelopePicture(n)] : []),
      ...(kind === 'filter' ? [filterPicture(n)] : []),
      el('div', 'row', ...knobs.map((spec) => makeKnob(module, spec))),
    ];
    if (wave) {
      const waves = waveChoice(tr('{0}, golfvorm', fullName(module)), (w) =>
        player.change({ ...player.rig, waves: { ...player.rig.waves, [module]: w } }),
      );
      refreshers.push(() => waves.show(player.rig.waves[module] ?? wave));
      parts.push(waves.element);
    }
    parts.push(jackRow(module, 'uit'));
    return card(module, kind === 'env' || kind === 'lfo' ? 'motion' : '', ...parts);
  };

  /** Mute and Solo, for a mixer channel or a track of the sequencer. */
  const switches = (
    owner: string,
    index: number,
    [mute, solo]: [[what: Switch, title: string], [what: Switch, title: string]],
  ) => {
    const toggle = (className: 'mute' | 'solo', label: string, [what, title]: [Switch, string]) => {
      const b = button(label, () => player.change(flip(player.rig, what, index)), className);
      b.title = title;
      b.setAttribute('aria-label', `${owner}, ${label}`);
      refreshers.push(() => b.setAttribute('aria-pressed', String(player.rig[what][index])));
      return b;
    };
    return el('div', 'switches', toggle('mute', 'Mute', mute), toggle('solo', 'Solo', solo));
  };

  /** What stands for each instrument on the screen, by its name. */
  const owners = new Map<string, HTMLElement>();
  /** The channels where you hear an instrument, looking the same as in the mixer, and whether you play it. */
  const channelMarks = (name: string) => {
    const marks = el('span', 'on-channel');
    refreshers.push(() => {
      const channels = MODULES.mix.ports.filter((p) => heardAt(player.rig, p.id) === name);
      const numbers = channels.map((p) => {
        const mark = el('b', 'channel-mark', p.label);
        mark.title = tr('Mixer, kanaal {0}', p.label);
        return mark;
      });
      const { hand } = player;
      const isYours = hand && handName(hand) === name;
      marks.replaceChildren(...numbers, ...(isYours ? [el('span', 'your-hands', tr('jij speelt'))] : []));
    });
    return marks;
  };

  const mixer = card(
    'mix',
    '',
    el('h2', '', MODULES.mix.name),
    el('p', 'mix-role', tr('Hierna komen je speakers.')),
    ...MODULES.mix.ports.map((port, i) => {
      const heard = el('span');
      const channel = el(
        'div',
        'channel',
        el('strong', 'channel-name', el('b', 'channel-mark', port.label), heard),
        makeJack(port.id),
        makeKnob('mix', MODULES.mix.knobs[i], tr('Mixer, kanaal {0}', port.label)),
        switches(tr('Mixer, kanaal {0}', port.label), i, [
          ['mute', tr('Zet dit kanaal stil.')],
          ['solo', tr('Je hoort alleen dit kanaal, en andere kanalen met Solo aan.')],
        ]),
      );
      refreshers.push(() => {
        const isFree = !cableInto(player.rig, port.id);
        heard.textContent = heardAt(player.rig, port.id) || tr('vrij|kanaal');
        channel.classList.toggle('unused', isFree);
        channel.classList.toggle('silent', !isFree && !isAudible(player.rig, i));
      });
      // The instrument lights up together with its channel.
      const link = (isLit: boolean) => {
        const name = heardAt(player.rig, port.id);
        for (const [owner, frame] of owners) frame.classList.toggle('linked', isLit && owner === name);
      };
      for (const event of ['pointerenter', 'focusin']) channel.addEventListener(event, () => link(true));
      for (const event of ['pointerleave', 'focusout']) channel.addEventListener(event, () => link(false));
      return channel;
    }),
  );

  /* The sequencer */

  /** Everything that lights up at a step. */
  const columns: HTMLElement[][] = Array.from({ length: STEPS }, () => []);
  let painting: { track: number; on: boolean } | null = null;
  window.addEventListener('pointerup', () => (painting = null));
  window.addEventListener('pointercancel', () => (painting = null));

  /** What a row does, and to which instruments. */
  const rowName = (busy: string, free: string, port: string, ...extra: Node[]) => {
    const what = el('span');
    const target = el('strong', 'track-target');
    const element = el('div', 'track-name', el('div', '', what, target), ...extra);
    refreshers.push(() => {
      const names = playedBy(player.rig, port);
      what.textContent = names.length ? busy : free;
      target.textContent = names.length ? names.join(' + ') : tr('geen kabel');
      element.classList.toggle('unused', !names.length);
    });
    return element;
  };

  const trackRow = (track: number) => {
    const n = TRACKS[track];
    const set = (step: number, on: boolean) =>
      player.change(setStep(player.rig, track, step, on), `stappen ${track} ${on}`);
    const spots = Array.from({ length: STEPS }, (_, step) => {
      const spot = el('button', 'seq-step');
      spot.type = 'button';
      spot.setAttribute('aria-label', tr('Spoor {0}, stap {1}', n, step + 1));
      const isOn = () => player.rig.tracks[track][step];
      spot.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        painting = { track, on: !isOn() };
        set(step, painting.on);
      });
      spot.addEventListener('pointerenter', () => {
        if (painting?.track === track) set(step, painting.on);
      });
      spot.addEventListener('click', (e) => {
        if (e.detail === 0) set(step, !isOn());
      });
      columns[step].push(spot);
      refreshers.push(() => {
        spot.setAttribute('aria-pressed', String(isOn()));
        const isUsed = connectedTo(player.rig, `seq.${n}`).length > 0;
        spot.classList.toggle('unused', !isUsed || !isTicking(player.rig, track));
      });
      return spot;
    });
    const trackSwitches = switches(tr('Spoor {0}', n), track, [
      ['trackMute', tr('Dit spoor start niets.')],
      ['trackSolo', tr('Alleen dit spoor start iets, en andere sporen met Solo aan.')],
    ]);
    const name = rowName(tr('Spoor {0} start', n), tr('Spoor {0}', n), `seq.${n}`, trackSwitches);
    return [name, ...spots];
  };

  /** A name and sixteen notes. */
  const noteRow = ({ row, port }: (typeof NOTE_ROWS)[number]) => {
    const setPitch = (step: number, degree: number) =>
      player.change(setNote(player.rig, step, degree, row), row);
    const pitches = Array.from({ length: STEPS }, (_, step) => {
      const bar = el('i');
      const name = el('span');
      const slider = el('div', 'seq-pitch', bar, name, el('i', 'kind-mark'));
      slider.tabIndex = 0;
      slider.setAttribute('role', 'slider');
      slider.setAttribute('aria-label', tr('{0}, stap {1}', portOf(port)!.label, step + 1));
      slider.setAttribute('aria-valuemin', '0');
      slider.setAttribute('aria-valuemax', String(SCALE.length - 1));
      slider.addEventListener('keydown', (e) => {
        const now = player.rig[row][step];
        const moves: Record<string, number> = {
          ArrowUp: now + 1,
          ArrowRight: now + 1,
          ArrowDown: now - 1,
          ArrowLeft: now - 1,
          Home: 0,
          End: SCALE.length - 1,
        };
        if (!(e.key in moves)) return;
        e.preventDefault();
        setPitch(step, moves[e.key]);
      });
      columns[step].push(slider);
      refreshers.push(() => {
        const degree = player.rig[row][step];
        const note = noteName(ZERO_VOLTS + SCALE[degree]);
        const starts = noteStarts(player.rig, step, port);
        const text = [
          `${note}, ${volts(voltsOf(degree), 2)}`,
          starts === null ? '' : starts ? tr('met trigger') : tr('zonder trigger'),
        ]
          .filter(Boolean)
          .join(', ');
        slider.classList.toggle('starts', starts === true);
        slider.classList.toggle('waits', starts === false);
        bar.style.height = `${((degree + 1) / SCALE.length) * 100}%`;
        name.textContent = note;
        slider.title = text;
        slider.setAttribute('aria-valuenow', String(degree));
        slider.setAttribute('aria-valuetext', text);
      });
      return slider;
    });
    // Drag through the row to draw a melody.
    const pitchRow = el('div', 'seq-pitches', ...pitches);
    const drawPitch = (e: PointerEvent) => {
      const step = pitches.findIndex((p) => e.clientX < p.getBoundingClientRect().right);
      const { top, height } = pitches[0].getBoundingClientRect();
      const degree = Math.ceil((1 - (e.clientY - top) / height) * SCALE.length) - 1;
      setPitch(step < 0 ? STEPS - 1 : step, degree);
    };
    pitchRow.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      pitchRow.setPointerCapture(e.pointerId);
      drawPitch(e);
    });
    pitchRow.addEventListener('pointermove', (e) => {
      if (pitchRow.hasPointerCapture(e.pointerId)) drawPitch(e);
    });

    refreshers.push(() =>
      pitchRow.classList.toggle('unused', !connectedTo(player.rig, port).length),
    );
    return [rowName(tr('Noten voor'), portOf(port)!.label, port), pitchRow];
  };

  /** Tells what the sequencer does, and step by step when it plays slowly. */
  const story = el('p', 'seq-story');
  const tell = (step: number | null) => {
    const { rig } = player;
    let text = tr('Zet Vertraagd aan en lees hier bij elke stap wat er gebeurt.');
    if (step !== null && player.slow) {
      const started = TRACKS.filter((_, t) => rig.tracks[t][step] && isTicking(rig, t)).flatMap((n) =>
        playedBy(rig, `seq.${n}`),
      );
      const heard = NOTE_ROWS.flatMap(({ row, port }) => {
        const names = playedBy(rig, port).filter((name) => started.includes(name));
        return names.length ? [{ names, note: noteName(ZERO_VOLTS + SCALE[rig[row][step]]) }] : [];
      });
      // With two melodies you want to know which note is whose.
      const all = heard.map(({ names, note }) => (heard.length > 1 ? `${note} (${names.join(' + ')})` : note));
      const note = all.length ? tr('De noot is {0}.', all.join(', ')) : '';
      text = [
        started.length
          ? tr('Stap {0}: de sequencer start {1}.', step + 1, [...new Set(started)].join(' + '))
          : tr('Stap {0}: geen vakje aan, dus er begint niets.', step + 1),
        note,
      ].join(' ');
    }
    if (story.textContent !== text) story.textContent = text;
  };
  tell(null);

  /** Triggers and notes each have their own part, marked with the shape of their sockets. */
  const seqPart = (kind: 'tik' | 'stuur', title: string, text: string, ...rows: Node[]) =>
    el(
      'section',
      `seq-part ${kind}`,
      el('h3', '', el('i', 'kind-mark'), title),
      el('p', '', text),
      el('div', 'seq-grid', ...rows),
    );

  const sequencer = card(
    'seq',
    '',
    el('h2', '', tr('Sequencer: zegt wanneer iets begint en hoe hoog het klinkt')),
    seqPart(
      'tik',
      tr('Triggers: wanneer begint het?'),
      tr('Elk vakje is een moment. Staat het aan, dan gaat er een trigger door de kabel en begint het instrument dat links staat.'),
      ...TRACKS.flatMap((_, track) => trackRow(track)),
    ),
    seqPart(
      'stuur',
      tr('Noten: hoe hoog klinkt het?'),
      tr('Een noot is geen trigger en start zelf niets. Een ruitje in het vakje betekent: hier komt ook een trigger, dus deze noot begint. Zonder ruitje hoor je de noot alleen als er al iets klinkt.'),
      ...NOTE_ROWS.flatMap(noteRow),
    ),
    story,
    jackRow('seq', 'uit'),
  );

  /* What the chosen module does, and what comes out of it */

  let chosen: ModuleId | null = null;
  let watched = '';
  /** The cable you clicked. */
  let marked = '';
  const explain = el('div', 'explain');
  const wiring = el('div', 'wiring');
  const scope = screen('', tr('Wat er nu uit de gekozen module komt'));
  const caption = scope.element.querySelector('figcaption')!;
  /** The last seconds of a voltage, oldest first. */
  const history = new Float32Array(SLOW_POINTS);
  let last = 0;

  function choose(module: ModuleId, port?: string, cable = '') {
    marked = cable;
    const { name, text, tip, ports } = MODULES[module];
    const out = port ?? ports.find((p) => p.side === 'uit')?.id ?? 'mix';
    if (out !== watched) {
      watched = out;
      history.fill(0);
      player.tap(out);
    }
    if (module === chosen) {
      showWiring();
      drawCables();
      return;
    }
    chosen = module;
    explain.replaceChildren(
      el('h2', '', name),
      el('p', '', text),
      el('p', 'try', tr('Probeer: {0}', tip)),
    );
    for (const [id, section] of cards) section.classList.toggle('chosen', id === module);
    showWiring();
    drawCables();
  }

  /** Every socket of the chosen module: where its cable goes and why, or what is missing. */
  let wired = '';
  function showWiring() {
    if (!chosen) return;
    const { rig } = player;
    const state = [chosen, marked, ...rig.cables.map(wireId)].join('|');
    if (state === wired) return;
    wired = state;
    const rows = MODULES[chosen].ports.flatMap((spec) => {
      const port = portOf(spec.id)!;
      const cables = rig.cables.filter((c) => c.from === port.id || c.to === port.id);
      if (!cables.length) {
        // An empty mixer channel or track says nothing new after the first one.
        const { ports } = MODULES[port.module];
        const first = ports.find(
          (p) =>
            p.kind === port.kind &&
            !rig.cables.some((c) => c.from === p.id || c.to === p.id),
        );
        if (port.module === 'mix' || (port.module === 'seq' && first?.id !== port.id)) return [];
        const title = el('strong', '', port.label);
        const end = usualEnd(rig, port.id);
        const connect =
          end &&
          button(tr('Verbind met {0}', endName(end)), () => {
            const next = plug(player.rig, port.id, end);
            if (typeof next !== 'string') player.change(next);
          });
        return [el('div', 'wire-row empty', title, el('p', '', lackOf(port)), ...(connect ? [connect] : []))];
      }
      return cables.map((cable) => {
        const kind = portOf(cable.from)!.kind;
        const row = el(
          'div',
          `wire-row ${kind}`,
          el('strong', '', routeOf(cable)),
          el('p', '', reasonOf(cable)),
          button(tr('Haal los'), () => player.change(unplug(player.rig, cable))),
        );
        row.classList.toggle('marked', wireId(cable) === marked);
        return row;
      });
    });
    wiring.replaceChildren(el('h3', '', tr('Waarom deze kabels?')), ...rows);
  }

  /** The wave of a sound, from a rising zero crossing, so the picture stands still. */
  const waveNow = (data: Float32Array) => {
    const half = data.length / 2;
    let start = 0;
    while (start < half && !(data[start] < 0 && data[start + 1] >= 0)) start++;
    return data.subarray(start % half, (start % half) + half);
  };
  /** Moves the picture of a voltage along. */
  const follow = (data: Float32Array | undefined) => {
    const now = performance.now();
    const passed = Math.min(SLOW_SECONDS, (now - last) / 1000);
    const points = Math.floor((passed / SLOW_SECONDS) * SLOW_POINTS);
    if (!points) return;
    last = now;
    history.copyWithin(0, points);
    history.fill(data ? data[data.length - 1] : 0, SLOW_POINTS - points);
  };

  const drawScope = () => {
    const { g, w, h } = scope.begin();
    const colors = screenColors();
    const port = portOf(watched);
    const sounds = !port || port.kind === 'geluid';
    g.strokeStyle = colors.grid;
    g.beginPath();
    g.moveTo(0, h / 2);
    g.lineTo(w, h / 2);
    g.stroke();

    const data = player.analyser?.getValue() as Float32Array | undefined;
    if (!sounds) follow(data);
    const line = sounds ? data && waveNow(data) : history;
    const top = sounds ? 1 : FULL;
    if (line) {
      g.strokeStyle = sounds ? colors.sound : colors.filter;
      g.lineWidth = 1.75;
      g.lineJoin = 'round';
      g.beginPath();
      line.forEach((v, i) => {
        const height = Math.max(-1.1, Math.min(1.1, v / top)) * 0.42;
        g.lineTo((i / (line.length - 1)) * w, h / 2 - height * h);
      });
      g.stroke();
    }

    const { name } = MODULES[port?.module ?? 'mix'];
    const label = port?.module === 'seq' ? `${name}, ${low(port.label)}` : name;
    const text = sounds ? label : `${label}: ${volts(history[SLOW_POINTS - 1], 1)}`;
    if (caption.textContent !== text) caption.textContent = text;
  };
  const frame = () => {
    if (scope.element.offsetParent) drawScope();
    requestAnimationFrame(frame);
  };

  /* Cables, drawn over everything */

  const wires = new Wires();

  /** A frame around instruments, which says what one instrument is. */
  const frameOf = (className: string, title: (string | Node)[], text: string, content: Node[]) => {
    const frame = el(
      'section',
      `rack-frame ${className}`,
      el('h2', '', ...title),
      el('p', '', text),
      ...content,
    );
    const inside = [...cards].filter(([, section]) => frame.contains(section)).map(([m]) => m);
    refreshers.push(() => (frame.hidden = !inside.some((m) => placed.has(m))));
    return frame;
  };
  const ready = frameOf(
    'ready',
    [tr('Kant-en-klare instrumenten')],
    tr('Elk vak hieronder is één instrument.'),
    [el('div', 'rack-modules', ...READY.map(makeModule))],
  );
  for (const m of READY) {
    cards.get(m)!.querySelector('h2')!.append(channelMarks(ownerName(m)));
    owners.set(ownerName(m), cards.get(m)!);
  }
  const synth = frameOf(
    'synth',
    ['Synth 1', channelMarks('Synth 1')],
    tr('Alle onderdelen in dit kader maken samen één klank. Los van elkaar zijn ze geen instrument.'),
    [el('div', 'rack-modules', ...SYNTH.map(makeModule))],
  );

  const synth2 = frameOf(
    'synth',
    ['Synth 2', channelMarks('Synth 2')],
    tr('Dezelfde onderdelen als synth 1, voor een tweede klank met een eigen spoor in de sequencer.'),
    [el('div', 'rack-modules', ...SYNTH_2.map(makeModule))],
  );
  owners.set('Synth 1', synth).set('Synth 2', synth2);

  /* What you can still add */

  const addChip = (label: string, isThere: () => boolean, add: () => void) => {
    const chip = button(label, add);
    refreshers.push(() => (chip.hidden = isThere()));
    return chip;
  };
  const addable = (id: Instrument) => (id === 'synth' ? SYNTH : [id]);
  const more = el(
    'div',
    'chips',
    ...INSTRUMENTS.map((id) =>
      addChip(
        instrumentName(id),
        () => addable(id).some((m) => placed.has(m)),
        () => {
          player.change(addInstrument(player.rig, id));
          choose(id === 'synth' ? 'env' : id);
        },
      ),
    ),
  );
  more.append(
    addChip(
      'Synth 2',
      () => SYNTH_2.some((m) => placed.has(m)),
      () => {
        player.change(withSecondSynth(player.rig));
        choose('env2');
      },
    ),
  );
  const partsOf = (modules: readonly ModuleId[]) =>
    el(
      'div',
      'chips',
      ...modules.map((m) =>
        addChip(
          MODULES[m].name,
          () => placed.has(m),
          () => {
            placed.add(m);
            refresh();
            choose(m);
          },
        ),
      ),
    );
  /** A row of things to add, as long as there are any. */
  const shelfRow = (label: string, chips: HTMLElement, isUseful: () => boolean) => {
    const row = el('div', 'shelf-row', el('span', '', label), chips);
    refreshers.push(() => (row.hidden = !isUseful()));
    return row;
  };
  for (const [frame, modules] of [[synth, SYNTH], [synth2, SYNTH_2]] as const)
    frame.append(
      shelfRow(
        tr('Onderdeel erbij:'),
        partsOf(modules),
        () => modules.some((m) => placed.has(m)) && !modules.every((m) => placed.has(m)),
      ),
    );
  const shelf = shelfRow(tr('Instrument erbij:'), more, () =>
    [...INSTRUMENTS.map(addable), SYNTH_2].some((list) => !list.some((m) => placed.has(m))),
  );
  shelf.classList.add('shelf');
  const rack = el(
    'div',
    'rack',
    sequencer,
    el('div', 'rack-parts', ready, synth, synth2, shelf),
    mixer,
    wires.element,
  );
  // A click on a cable, but not where the cable hangs over something you can use.
  rack.addEventListener('pointerdown', (e) => {
    if (held || (e.target as Element).closest('button, input, label, .knob, .seq-grid')) return;
    const { left, top } = wires.element.getBoundingClientRect();
    const id = wires.near(e.clientX - left, e.clientY - top);
    const cable = player.rig.cables.find((c) => wireId(c) === id);
    if (!cable) return;
    const [from, to] = [portOf(cable.from)!.module, portOf(cable.to)!.module];
    choose(to === 'mix' ? from : to, undefined, id);
  });
  const side = el('aside', 'rack-side', scope.element, explain, wiring);

  function drawCables() {
    if (!rack.offsetParent) return;
    const origin = wires.element.getBoundingClientRect();
    const middle = (id: string): Point => {
      const hole = jacks.get(id)!.firstElementChild!.getBoundingClientRect();
      return {
        x: hole.left + hole.width / 2 - origin.left,
        y: hole.top + hole.height / 2 - origin.top,
      };
    };
    const endAt = (id: string) => (portOf(id)!.module === 'mix' ? 'zij' : 'boven');
    /** Only the cables of the module you look at stand out. */
    const isNear = (c: Cable) =>
      marked
        ? wireId(c) === marked
        : portOf(c.from)!.module === chosen || portOf(c.to)!.module === chosen;
    const shown = player.rig.cables
      .filter((c) => !held?.lifted || !sameCable(held.lifted, c))
      .map((c) => ({
        id: wireId(c),
        className: `cable ${portOf(c.from)!.kind} ${isNear(c) ? 'near' : ''} ${wireId(c) === marked ? 'marked' : ''}`,
        d: Wires.curve(middle(c.from), middle(c.to), endAt(c.to)),
        verb: isNear(c) ? verbOf(c) : '',
      }));
    if (held) {
      const { port, x, y } = held;
      const hand = { x: x - origin.left, y: y - origin.top };
      const fixed = middle(port.id);
      shown.push({
        id: 'los',
        className: `cable loose ${port.kind}`,
        verb: '',
        d:
          port.side === 'uit'
            ? Wires.curve(fixed, hand, 'los')
            : Wires.curve(hand, fixed, endAt(port.id)),
      });
    }
    wires.show(shown);
  }
  new ResizeObserver(() => drawCables()).observe(rack);

  /* Following the steps */

  /** Shows the triggers that go through these cables now. */
  const light = (started: Cable[], travel: number) => {
    flash(started.flatMap((c) => [wires.get(wireId(c)), cards.get(portOf(c.to)!.module)]));
    for (const c of started) wires.pulse(wireId(c), travel);
  };
  const flash = (lit: (Element | undefined)[]) => {
    lit.forEach((e) => e?.classList.add('hit'));
    window.setTimeout(() => lit.forEach((e) => e?.classList.remove('hit')), FLASH);
  };
  player.onKey((hand) => flash([cards.get(handModules(hand).start)]));
  player.onStep((step) => {
    columns.forEach((column, i) =>
      column.forEach((cell) => cell.classList.toggle('now', i === step)),
    );
    tell(step);
    if (step === null) return;
    const { rig } = player;
    const started = rig.cables.filter(
      (c) => rig.tracks[trackOf(c)]?.[step] && isTicking(rig, trackOf(c)),
    );
    light(started, player.slow ? TRAVEL.slow : TRAVEL.normal);
  });

  const element = el(
    'div',
    'view modular',
    el(
      'div',
      'settings modular-bar',
      play,
      slow,
      el('label', 'field', tr('Tempo'), tempo),
      dice,
      clear,
      pull,
      back,
    ),
    examplePanel,
    note,
    backing,
    status,
    el('div', 'workbench', rack, side),
  );

  function refresh() {
    refusal = '';
    // What you unplug stays in the rack. Without any cable you can choose from everything.
    const isNew = !placed.size;
    for (const m of modulesInUse(player.rig)) placed.add(m);
    const isYours = (m: ModuleId) => m === 'seq' || m === 'mix' || SYNTH_2.includes(m);
    if (isNew && [...placed].every(isYours)) for (const m of MODULE_IDS) placed.add(m);
    placed.add('seq').add('mix');
    if (chosen && !placed.has(chosen)) choose('seq');
    if (!player.rig.cables.some((c) => wireId(c) === marked)) marked = '';
    refreshers.forEach((f) => f());
    showStatus();
    showWiring();
    if (!player.playing || !player.slow) tell(null);
    rack.classList.toggle('playing', player.playing);
    drawCables();
  }
  player.onChange(refresh);
  choose('seq');
  refresh();
  requestAnimationFrame(frame);
  return element;
}
