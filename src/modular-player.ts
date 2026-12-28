import * as Tone from 'tone';
import {
  type Cable,
  FULL,
  type Rig,
  STEPS,
  ZERO_VOLTS,
  isAudible,
  isTicking,
  sameCable,
  sanitizeRig,
  trackOf,
  voltsOf,
} from './modular';
import { type Backing, BackingPlayer, sanitizeBacking } from './modular-backing';
import type { EnvelopeSpot } from './controls';
import { START } from './modular-examples';
import { HandSynth } from './modular-hands';
import { CHANNELS, MODULE_IDS, type ModuleId, TRACKS, portOf } from './modular-modules';
import { noteToFrequency } from './notes';

const STORAGE_KEY = 'musictutor.modulair';
const BACKING_KEY = 'musictutor.modulair.mee';
const HISTORY = 100;
/** Short glide on knob changes, so turning a knob does not click. */
const SMOOTH = 0.02;
/** Seconds that a tick stays high. */
const TICK = 0.05;
const FADE = 0.05;
/** Steps per second when it plays slowly. */
const SLOW_STEPS = 0.8;

/** All modules as sound, and the cables between them. */
export class Rack {
  private readonly nodes: { dispose: () => unknown }[] = [];
  /** By socket: what a cable is plugged into, and what comes out. */
  private readonly inputs = new Map<string, Tone.Gain>();
  private readonly outputs = new Map<string, Tone.ToneAudioNode>();
  /** By socket: what a tick starts. */
  private readonly hits = new Map<string, (time: number, hold: number) => void>();
  /** By knob: what turning it does. */
  private readonly turns = new Map<string, (value: number) => void>();
  private readonly pitch = this.keep(new Tone.Signal(0));
  private readonly master = this.keep(new Tone.Gain(0));
  private readonly oscillator = this.keep(new Tone.Oscillator(noteToFrequency(ZERO_VOLTS)));
  private readonly lfo = this.keep(new Tone.LFO({ min: -FULL, max: FULL }));
  private readonly ticks: Tone.Signal[];
  /** Behind the volume of each channel: open or shut by Mute and Solo. */
  private readonly gates: Tone.Gain[];
  private release: (() => void) | null = null;
  private envelope!: Tone.Envelope;
  /** The last ticks that started the envelope, and when it lets go. */
  private notes: { start: number; end: number }[] = [];
  /** What goes into the filter, what comes out, and how far a voltage moves it. */
  readonly filter = {
    before: this.keep(new Tone.FFT({ size: 1024, smoothing: 0.7 })),
    after: this.keep(new Tone.FFT({ size: 1024, smoothing: 0.7 })),
    steer: this.keep(new Tone.Analyser('waveform', 32)),
  };
  private rig: Rig | null = null;
  private tapped: Tone.ToneAudioNode | null = null;
  readonly analyser = this.keep(new Tone.Analyser('waveform', 2048));

  constructor() {
    this.master.chain(this.keep(new Tone.Limiter(-2)), Tone.getDestination());
    this.master.gain.rampTo(0.65, FADE);
    this.ticks = TRACKS.map((n) => this.output(`seq.${n}`, new Tone.Signal(0)));
    this.outputs.set('seq.toon', this.pitch);
    this.drums();
    this.bell();
    this.voice();
    this.gates = CHANNELS.map((n) => {
      const channel = this.input(`mix.${n}`);
      const gate = this.keep(new Tone.Gain(1));
      channel.chain(gate, this.master);
      // Squared: the ear hears loudness roughly logarithmically.
      this.turns.set(`mix.kanaal${n}`, (v) => channel.gain.rampTo(v ** 2 * 1.6, SMOOTH));
      return gate;
    });
    this.outputs.set('mix', this.master);
  }

  private keep<T extends { dispose: () => unknown }>(node: T): T {
    this.nodes.push(node);
    return node;
  }
  private input(id: string, gain = 1) {
    const node = this.keep(new Tone.Gain(gain));
    this.inputs.set(id, node);
    return node;
  }
  private output<T extends Tone.ToneAudioNode>(id: string, node: T): T {
    this.outputs.set(id, node);
    return this.keep(node);
  }

  /** A volume that a tick opens and that closes by itself. */
  private burst(output: Tone.ToneAudioNode) {
    const envelope = this.keep(
      new Tone.AmplitudeEnvelope({ attack: 0.001, decay: 0.1, sustain: 0, release: 0.01 }),
    );
    envelope.connect(output);
    return envelope;
  }

  private drums() {
    const { turns, hits } = this;

    const kick = this.keep(new Tone.Oscillator(48, 'sine')).start();
    const kickLevel = this.burst(this.output('kick.uit', new Tone.Gain(0.9)));
    kick.connect(kickLevel);
    let low = 48;
    turns.set('kick.toon', (v) => (low = v));
    turns.set('kick.lengte', (v) => (kickLevel.decay = v));
    hits.set('kick.tik', (time) => {
      kick.frequency.setValueAtTime(low * 5, time);
      kick.frequency.exponentialRampToValueAtTime(low, time + 0.06);
      kickLevel.triggerAttack(time);
    });

    const noise = this.keep(new Tone.Noise('white')).start();

    const snareOut = this.output('snare.uit', new Tone.Gain(0.5));
    const skin = this.keep(new Tone.Oscillator(190, 'triangle')).start();
    const skinLevel = this.burst(snareOut);
    const wires = this.keep(new Tone.BiquadFilter({ type: 'highpass', frequency: 1500 }));
    const wiresLevel = this.burst(snareOut);
    skin.connect(skinLevel);
    noise.chain(wires, wiresLevel);
    turns.set('snare.toon', (v) => {
      skin.frequency.rampTo(v, SMOOTH);
      wires.frequency.rampTo(v * 8, SMOOTH);
    });
    turns.set('snare.lengte', (v) => {
      wiresLevel.decay = v;
      skinLevel.decay = v * 0.7;
    });
    hits.set('snare.tik', (time) => {
      skinLevel.triggerAttack(time);
      wiresLevel.triggerAttack(time);
    });

    const hat = this.keep(new Tone.BiquadFilter({ type: 'highpass', frequency: 7500 }));
    const hatLevel = this.burst(this.output('hihat.uit', new Tone.Gain(0.4)));
    noise.chain(hat, hatLevel);
    turns.set('hihat.toon', (v) => hat.frequency.rampTo(v, SMOOTH));
    turns.set('hihat.lengte', (v) => (hatLevel.decay = v));
    hits.set('hihat.tik', (time) => hatLevel.triggerAttack(time));
  }

  /** One sine shakes the pitch of another, which gives the overtones of metal. */
  private bell() {
    // Two octaves above the oscillator.
    const base = noteToFrequency(ZERO_VOLTS + 24);
    const volts = this.input('bel.toon', 1200);
    const tone = this.keep(new Tone.Oscillator(base, 'sine')).start();
    const shaker = this.keep(new Tone.Oscillator(base * 3.5, 'sine')).start();
    const level = this.burst(this.output('bel.uit', new Tone.Gain(0.45)));
    const depth = this.keep(new Tone.Gain(0));
    const shake = this.burst(depth);
    volts.connect(tone.detune);
    volts.connect(shaker.detune);
    shaker.connect(shake);
    depth.connect(tone.frequency);
    tone.connect(level);
    this.turns.set('bel.helder', (v) => depth.gain.rampTo(v * base * 6, SMOOTH));
    this.turns.set('bel.lengte', (v) => {
      level.decay = v;
      shake.decay = v * 0.5;
    });
    this.hits.set('bel.tik', (time) => {
      level.triggerAttack(time);
      shake.triggerAttack(time);
    });
  }

  /** The modules that together make one voice. */
  private voice() {
    const { oscillator, lfo, turns } = this;
    // One volt is one octave, or 1200 cents.
    this.input('osc.toon', 1200).connect(oscillator.detune);
    const motion = this.input('osc.stuur', 0);
    motion.connect(oscillator.detune);
    oscillator.connect(this.output('osc.uit', new Tone.Gain(0.5)));
    oscillator.start();
    turns.set('osc.stem', (v) =>
      oscillator.frequency.rampTo(noteToFrequency(ZERO_VOLTS + v), SMOOTH),
    );
    // At most an octave. Squared, because the first bit matters most.
    turns.set('osc.beweging', (v) => motion.gain.rampTo((v ** 2 * 1200) / FULL, SMOOTH));

    const filters = [0, 1].map(() =>
      this.keep(new Tone.BiquadFilter({ type: 'lowpass', frequency: 400, Q: 0 })),
    );
    const intoFilter = this.input('filter.in');
    const outOfFilter = this.output('filter.uit', new Tone.Gain(1));
    intoFilter.chain(...filters, outOfFilter);
    intoFilter.connect(this.filter.before);
    outOfFilter.connect(this.filter.after);
    const steer = this.input('filter.stuur', 0);
    steer.connect(this.filter.steer);
    for (const f of filters) steer.connect(f.detune);
    turns.set('filter.cutoff', (v) => filters.forEach((f) => f.frequency.rampTo(v, SMOOTH)));
    turns.set('filter.resonantie', (v) => filters[1].Q.rampTo(v, SMOOTH));
    turns.set('filter.sturing', (v) => steer.gain.rampTo(v * 1200, SMOOTH));

    const amplifier = this.output('vca.uit', new Tone.Gain(0));
    this.input('vca.in').connect(amplifier);
    // A VCA cannot go below closed or above fully open.
    const limits = this.keep(new Tone.WaveShaper((v) => Math.max(0, v), 1025));
    const open = this.keep(new Tone.Signal(0));
    this.input('vca.stuur', 1 / FULL).connect(limits);
    open.connect(limits);
    limits.connect(amplifier.gain);
    turns.set('vca.open', (v) => open.rampTo(v ** 2, SMOOTH));

    const envelope = this.keep(new Tone.Envelope({ sustain: 0, release: 0.3 }));
    this.envelope = envelope;
    envelope.connect(this.output('env.uit', new Tone.Gain(FULL)));
    turns.set('env.attack', (v) => (envelope.attack = v));
    turns.set('env.decay', (v) => (envelope.decay = v));
    turns.set('env.sustain', (v) => (envelope.sustain = v));
    turns.set('env.release', (v) => (envelope.release = v));
    this.hits.set('env.tik', (time, hold) => {
      // Cut short, a long attack would never be heard.
      const end = time + Math.max(hold, Number(envelope.attack) + Number(envelope.decay));
      envelope.triggerAttack(time);
      // The next tick wipes this out if it comes earlier.
      if (envelope.sustain > 0) envelope.triggerRelease(end);
      this.notes = [...this.notes.slice(-1), { start: time, end }];
    });

    this.outputs.set('lfo.uit', lfo);
    lfo.start();
    turns.set('lfo.snelheid', (v) => lfo.frequency.rampTo(v, SMOOTH));
  }

  /** Follows your knobs and cables, touching only what changed. */
  set(rig: Rig) {
    const before = this.rig;
    this.rig = rig;
    const turn = (module: ModuleId, name: string, value: number) => {
      if (value !== before?.knobs[module][name]) this.turns.get(`${module}.${name}`)?.(value);
    };
    for (const m of MODULE_IDS)
      for (const [name, value] of Object.entries(rig.knobs[m])) turn(m, name, value);
    if (rig.waves.osc && rig.waves.osc !== before?.waves.osc) this.oscillator.type = rig.waves.osc;
    if (rig.waves.lfo && rig.waves.lfo !== before?.waves.lfo) this.lfo.type = rig.waves.lfo;
    this.gates.forEach((gate, i) => {
      const open = isAudible(rig, i);
      if (!before || open !== isAudible(before, i)) gate.gain.rampTo(open ? 1 : 0, SMOOTH);
    });
    const old = before?.cables ?? [];
    if (rig.cables === old) return;
    /** The cables of one list that the other does not have, where sound or voltage flows. */
    const only = (list: Cable[], other: Cable[]) =>
      list
        .filter((c) => !other.some((o) => sameCable(o, c)))
        .flatMap((c) => {
          const [from, to] = [this.outputs.get(c.from), this.inputs.get(c.to)];
          // Ticks go through step() and have no input here.
          return from && to ? [{ from, to }] : [];
        });
    for (const { from, to } of only(old, rig.cables)) from.disconnect(to);
    for (const { from, to } of only(rig.cables, old)) from.connect(to);
  }

  /** How far the envelope is at this moment, or null while it rests. */
  get envelopeSpot(): EnvelopeSpot | null {
    const now = Tone.immediate();
    const note = this.notes.filter((n) => n.start <= now).at(-1);
    if (!note) return null;
    const { envelope } = this;
    const level = Math.min(1, Math.max(0, envelope.getValueAtTime(now)));
    const attack = Number(envelope.attack);
    if (now < note.start + attack) return { phase: 0, part: level };
    if (level < 0.005) return null;
    const { sustain } = envelope;
    if (now >= note.end) return { phase: 3, part: 1 - Math.min(1, level / (sustain || 1)) };
    const settled = note.start + attack + Number(envelope.decay);
    if (now < settled) return { phase: 1, part: Math.min(1, (1 - level) / (1 - sustain || 1)) };
    return { phase: 2, part: (now - settled) / (note.end - settled) };
  }

  /** `length` is how long a step takes, in seconds. */
  step(rig: Rig, step: number, time: number, length: number) {
    this.pitch.setValueAtTime(voltsOf(rig.notes[step]), time);
    rig.tracks.forEach((track, t) => {
      if (!track[step] || !isTicking(rig, t)) return;
      this.ticks[t].setValueAtTime(FULL, time);
      this.ticks[t].setValueAtTime(0, time + TICK);
      for (const cable of rig.cables) if (trackOf(cable) === t) this.hits.get(cable.to)?.(time, length);
    });
  }

  /** Lets the scope look at what comes out of a socket. */
  tap(port: string) {
    const node = this.outputs.get(port) ?? null;
    if (node === this.tapped) return;
    this.tapped?.disconnect(this.analyser);
    node?.connect(this.analyser);
    this.tapped = node;
  }

  /** Lets something else play through the same output. */
  accompany(backing: BackingPlayer) {
    this.release = backing.connect(this.master);
  }

  close() {
    this.master.gain.rampTo(0, FADE);
    window.setTimeout(
      () => {
        this.release?.();
        this.nodes.forEach((n) => n.dispose());
      },
      FADE * 1000 + 150,
    );
  }
}

function loadBacking(): Backing {
  try {
    return sanitizeBacking(JSON.parse(localStorage.getItem(BACKING_KEY) ?? 'null'));
  } catch {
    return sanitizeBacking(null);
  }
}

function load(): Rig {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? sanitizeRig(JSON.parse(stored)) : START;
  } catch {
    return START;
  }
}

/** The page Modulair: your rig, the clock that walks past the steps, and undo. */
export class Modular {
  rig = load();
  /** Not part of the rig: an example or undo leaves it alone. */
  backing = loadBacking();
  /** The second synth, for your own hands. */
  readonly hands = new HandSynth();
  private band: BackingPlayer | null = null;
  private rack: Rack | null = null;
  private clock: Tone.Clock | null = null;
  private count = 0;
  private tapped = 'mix';
  private undoStack: Rig[] = [];
  private lastChange = { what: '', at: 0 };
  private listeners: (() => void)[] = [];
  private stepListeners: ((step: number | null) => void)[] = [];

  onChange(listener: () => void) {
    this.listeners.push(listener);
  }
  /** Reports every step at the moment you hear it, and null when it stops. */
  onStep(listener: (step: number | null) => void) {
    this.stepListeners.push(listener);
  }

  get playing() {
    return this.clock !== null;
  }
  get analyser() {
    return this.rack?.analyser ?? null;
  }

  /** Where the envelope is now, for a picture. */
  get envelopeSpot() {
    return this.rack?.envelopeSpot ?? null;
  }
  get filter() {
    return this.rack?.filter ?? null;
  }

  /** The output that the scope shows, or `mix` for everything together. */
  tap(port: string) {
    this.tapped = portOf(port)?.side === 'uit' ? port : 'mix';
    this.rack?.tap(this.tapped);
  }

  start() {
    if (this.playing) return;
    const rack = new Rack();
    rack.set(this.rig);
    rack.tap(this.tapped);
    this.rack = rack;
    const band = (this.band ??= new BackingPlayer());
    band.set(this.backing);
    rack.accompany(band);
    this.count = 0;
    const clock = new Tone.Clock((time) => {
      const step = this.count++ % STEPS;
      rack.step(this.rig, step, time, 1 / this.stepsPerSecond);
      band.step(this.backing, step, time);
      Tone.getDraw().schedule(() => {
        if (this.clock === clock) this.stepListeners.forEach((f) => f(step));
      }, time);
    }, this.stepsPerSecond);
    this.clock = clock;
    // A moment for the knobs to get to their places.
    clock.start('+0.05');
    this.changed();
  }

  stop() {
    if (!this.clock) return;
    this.clock.dispose();
    this.clock = null;
    this.rack?.close();
    this.rack = null;
    this.stepListeners.forEach((f) => f(null));
    this.changed();
  }

  private get stepsPerSecond() {
    return this.slow ? SLOW_STEPS : (this.rig.bpm / 60) * 4;
  }

  /** So slow that you can follow what happens at every step. */
  slow = false;
  setSlow(slow: boolean) {
    this.slow = slow;
    if (this.clock) this.clock.frequency.value = this.stepsPerSecond;
    this.changed();
  }

  setBacking(change: Partial<Backing>) {
    this.backing = { ...this.backing, ...change };
    this.band?.set(this.backing);
    this.changed();
    try {
      localStorage.setItem(BACKING_KEY, JSON.stringify(this.backing));
    } catch {
      // Everything works without storage too.
    }
  }

  /** `what` names the change: turning on at the same knob is one step for undo. */
  change(next: Rig, what = '') {
    if (next === this.rig) return;
    const now = Date.now();
    if (!what || what !== this.lastChange.what || now - this.lastChange.at > 1000) {
      this.undoStack.push(this.rig);
      if (this.undoStack.length > HISTORY) this.undoStack.shift();
    }
    this.lastChange = { what, at: now };
    this.show(next);
  }

  get canUndo() {
    return this.undoStack.length > 0;
  }
  undo() {
    const previous = this.undoStack.pop();
    this.lastChange.what = '';
    if (previous) this.show(previous);
  }

  private show(next: Rig) {
    const otherTempo = next.bpm !== this.rig.bpm;
    this.rig = next;
    if (otherTempo && this.clock) this.clock.frequency.value = this.stepsPerSecond;
    this.rack?.set(next);
    this.changed();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Everything works without storage too.
    }
  }

  private changed() {
    this.listeners.forEach((f) => f());
  }
}
