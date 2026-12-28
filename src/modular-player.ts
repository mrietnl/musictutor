import * as Tone from 'tone';
import {
  type Cable,
  FULL,
  type Rig,
  STEPS,
  ZERO_VOLTS,
  cableInto,
  isAudible,
  isTicking,
  sameCable,
  sanitizeRig,
  trackOf,
  voltsOf,
  withSecondSynth,
} from './modular';
import type { EnvelopeSpot } from './controls';
import { soon } from './engine';
import { type Hand, handModules, handName, heardAt, playable } from './modular-cables';
import { closeGaps } from './modular-channels';
import { START } from './modular-examples';
import { type Hands, loadHands, saveHands } from './modular-hands';
import {
  type Metronome,
  MetronomePlayer,
  loadMetronome,
  saveMetronome,
} from './modular-metronome';
import { CHANNELS, MODULE_IDS, type ModuleId, NOTE_ROWS, type NoteRow, TRACKS, ownerName, portOf } from './modular-modules';
import { noteToFrequency } from './notes';
import { record } from './scape-knobs';

const STORAGE_KEY = 'musictutor.modulair';
const HISTORY = 100;
/** Short glide on knob changes, so turning a knob does not click. */
const SMOOTH = 0.02;
/** Seconds that a tick stays high. */
const TICK = 0.05;
const FADE = 0.05;
/** Steps per second when it plays slowly. */
const SLOW_STEPS = 0.8;

/** Seconds that you still hear a drum or a tail after the last key, while the sequencer stands still. */
const TAIL = 2;

/** The first synth, or the second one. */
export type SynthId = '' | '2';

/** What the pictures of a synth look at. */
interface Voice {
  oscillator: Tone.Oscillator;
  lfo: Tone.LFO;
  envelope: Tone.Envelope;
  /** The last ticks that started the envelope, and when it lets go. */
  notes: { start: number; end: number }[];
  /** What goes into the filter, what comes out, and how far a voltage moves it. */
  filter: { before: Tone.FFT; after: Tone.FFT; steer: Tone.Analyser };
}

/** Who decides how high something sounds. */
interface Pitch {
  cable: Tone.Gain;
  key: Tone.Signal;
  /** The note that you hear at zero volts. */
  zero: number;
  /** Until when it follows your key, if it does. */
  until: number | null;
}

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
  /** The notes of the sequencer as voltages. */
  private readonly rows: { row: NoteRow; volts: Tone.Signal }[];
  private readonly master = this.keep(new Tone.Gain(0));
  private readonly ticks: Tone.Signal[];
  /** Behind the volume of each channel: open or shut by Mute and Solo. */
  private readonly gates: Tone.Gain[];
  private release: (() => void) | null = null;
  /** What each gate is at, or on its way to. */
  private readonly targets: number[] = [];
  readonly voices: Record<SynthId, Voice>;
  /** By module: its pitch comes from its cable, or from your key. */
  private readonly pitches = new Map<string, Pitch>();
  /** What your keys play or played last, and whether a key is down. */
  private hand: Hand | null = null;
  private isDown = false;
  /** By socket: what ends when you let go of a key. */
  private readonly lets = new Map<string, (time: number) => void>();
  /** Whether the sequencer runs, and whether your hands play. */
  private open = { sequencer: false, hands: false };
  private rig: Rig | null = null;
  private tapped: Tone.ToneAudioNode | null = null;
  readonly analyser = this.keep(new Tone.Analyser('waveform', 2048));

  constructor() {
    this.master.chain(this.keep(new Tone.Limiter(-2)), Tone.getDestination());
    this.master.gain.rampTo(0.65, FADE);
    this.ticks = TRACKS.map((n) => this.output(`seq.${n}`, new Tone.Signal(0)));
    this.rows = NOTE_ROWS.map(({ row, port }) => ({ row, volts: this.output(port, new Tone.Signal(0)) }));
    this.drums();
    this.bell();
    this.voices = { '': this.voice(''), '2': this.voice('2') };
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

  /** The Toon socket of a module, which a key can take over. One volt is one octave, or 1200 cents. */
  private pitched(module: string, zero: number) {
    const cents = this.keep(new Tone.Gain(1200));
    const cable = this.input(`${module}.toon`).connect(cents);
    const key = this.keep(new Tone.Signal(0)).connect(cents);
    this.pitches.set(module, { cable, key, zero, until: null });
    return cents;
  }
  /** Gives the pitch to a key, or back to the cable. */
  private follow(pitch: Pitch, note: number | null, time: number) {
    pitch.until = note === null ? null : Infinity;
    pitch.cable.gain.cancelScheduledValues(time).setValueAtTime(note === null ? 1 : 0, time);
    pitch.key.cancelScheduledValues(time);
    pitch.key.setValueAtTime(note === null ? 0 : (note - pitch.zero) / 12, time);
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
    const volts = this.pitched('bel', ZERO_VOLTS + 24);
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
  private voice(n: SynthId): Voice {
    const { turns } = this;
    const oscillator = this.keep(new Tone.Oscillator(noteToFrequency(ZERO_VOLTS)));
    const lfo = this.keep(new Tone.LFO({ min: -FULL, max: FULL }));
    const filter = {
      before: this.keep(new Tone.FFT({ size: 1024, smoothing: 0.7 })),
      after: this.keep(new Tone.FFT({ size: 1024, smoothing: 0.7 })),
      steer: this.keep(new Tone.Analyser('waveform', 32)),
    };
    this.pitched(`osc${n}`, ZERO_VOLTS).connect(oscillator.detune);
    const motion = this.input(`osc${n}.stuur`, 0);
    motion.connect(oscillator.detune);
    oscillator.connect(this.output(`osc${n}.uit`, new Tone.Gain(0.5)));
    oscillator.start();
    turns.set(`osc${n}.stem`, (v) =>
      oscillator.frequency.rampTo(noteToFrequency(ZERO_VOLTS + v), SMOOTH),
    );
    // At most an octave. Squared, because the first bit matters most.
    turns.set(`osc${n}.beweging`, (v) => motion.gain.rampTo((v ** 2 * 1200) / FULL, SMOOTH));

    const filters = [0, 1].map(() =>
      this.keep(new Tone.BiquadFilter({ type: 'lowpass', frequency: 400, Q: 0 })),
    );
    const intoFilter = this.input(`filter${n}.in`);
    const outOfFilter = this.output(`filter${n}.uit`, new Tone.Gain(1));
    intoFilter.chain(...filters, outOfFilter);
    intoFilter.connect(filter.before);
    outOfFilter.connect(filter.after);
    const steer = this.input(`filter${n}.stuur`, 0);
    steer.connect(filter.steer);
    for (const f of filters) steer.connect(f.detune);
    turns.set(`filter${n}.cutoff`, (v) => filters.forEach((f) => f.frequency.rampTo(v, SMOOTH)));
    turns.set(`filter${n}.resonantie`, (v) => filters[1].Q.rampTo(v, SMOOTH));
    turns.set(`filter${n}.sturing`, (v) => steer.gain.rampTo(v * 1200, SMOOTH));

    const amplifier = this.output(`vca${n}.uit`, new Tone.Gain(0));
    this.input(`vca${n}.in`).connect(amplifier);
    // A VCA cannot go below closed or above fully open.
    const limits = this.keep(new Tone.WaveShaper((v) => Math.max(0, v), 1025));
    const open = this.keep(new Tone.Signal(0));
    this.input(`vca${n}.stuur`, 1 / FULL).connect(limits);
    open.connect(limits);
    limits.connect(amplifier.gain);
    turns.set(`vca${n}.open`, (v) => open.rampTo(v ** 2, SMOOTH));

    const envelope = this.keep(new Tone.Envelope({ sustain: 0, release: 0.3 }));
    const voice: Voice = { oscillator, lfo, envelope, notes: [], filter };
    envelope.connect(this.output(`env${n}.uit`, new Tone.Gain(FULL)));
    turns.set(`env${n}.attack`, (v) => (envelope.attack = v));
    turns.set(`env${n}.decay`, (v) => (envelope.decay = v));
    turns.set(`env${n}.sustain`, (v) => (envelope.sustain = v));
    turns.set(`env${n}.release`, (v) => (envelope.release = v));
    this.hits.set(`env${n}.tik`, (time, hold) => {
      // Cut short, a long attack would never be heard.
      const end = time + Math.max(hold, Number(envelope.attack) + Number(envelope.decay));
      envelope.triggerAttack(time);
      // The next tick wipes this out if it comes earlier. A key lets go by itself.
      if (envelope.sustain > 0 && Number.isFinite(end)) envelope.triggerRelease(end);
      voice.notes = [...voice.notes.slice(-1), { start: time, end }];
    });
    this.lets.set(`env${n}.tik`, (time) => {
      envelope.triggerRelease(time);
      voice.notes = voice.notes.map((note) => ({ ...note, end: Math.min(note.end, time) }));
    });

    this.outputs.set(`lfo${n}.uit`, lfo);
    lfo.start();
    turns.set(`lfo${n}.snelheid`, (v) => lfo.frequency.rampTo(v, SMOOTH));
    return voice;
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
    for (const n of ['', '2'] as const) {
      const { oscillator, lfo } = this.voices[n];
      const [fast, slow] = [rig.waves[`osc${n}`], rig.waves[`lfo${n}`]];
      if (fast && fast !== before?.waves[`osc${n}`]) oscillator.type = fast;
      if (slow && slow !== before?.waves[`lfo${n}`]) lfo.type = slow;
    }
    this.setGates(SMOOTH);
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

  /** Opens and shuts the channels. While the sequencer stands still, you only hear your hands. */
  private setGates(seconds: number) {
    const { rig, open } = this;
    if (!rig) return;
    const mine = open.hands && this.hand ? handName(this.hand) : null;
    this.gates.forEach((gate, i) => {
      const plays = open.sequencer || (mine && heardAt(rig, `mix.${CHANNELS[i]}`) === mine);
      const target = plays && isAudible(rig, i) ? 1 : 0;
      if (target === this.targets[i]) return;
      this.targets[i] = target;
      gate.gain.rampTo(target, seconds, Tone.immediate());
    });
  }
  listen(change: Partial<typeof this.open>) {
    this.open = { ...this.open, ...change };
    // Opens fast, or the start of a note would be gone.
    this.setGates(Object.values(change).includes(true) ? 0.004 : FADE);
  }
  /** Whether you can hear anything of this synth now. */
  isAwake(n: SynthId) {
    const { open, hand } = this;
    return open.sequencer || (open.hands && !!hand && handName(hand) === ownerName(`osc${n}`));
  }

  /** A key goes down: a pitch, and a tick that lasts until you let go. */
  press(hand: Hand, note: number) {
    this.hand = hand;
    this.isDown = true;
    this.listen({ hands: true });
    const time = soon();
    this.glide(note, time);
    this.hits.get(`${handModules(hand).start}.tik`)?.(time, Infinity);
  }
  /** Another pitch, without starting the note again. */
  glide(note: number, time = soon()) {
    const pitch = this.hand && this.pitches.get(handModules(this.hand).pitch ?? '');
    if (pitch) this.follow(pitch, note, time);
  }
  /** `release` is how long it still sounds, in seconds. */
  letGo(release: number) {
    this.isDown = false;
    if (!this.hand) return;
    const { start, pitch } = handModules(this.hand);
    const time = soon();
    this.lets.get(`${start}.tik`)?.(time);
    const taken = pitch && this.pitches.get(pitch);
    if (taken) taken.until = time + release;
  }

  /** How far the envelope is at this moment, or null while it rests. */
  envelopeSpot(n: SynthId): EnvelopeSpot | null {
    const { envelope, notes } = this.voices[n];
    const now = Tone.immediate();
    const note = notes.filter((n) => n.start <= now).at(-1);
    if (!note) return null;
    const level = Math.min(1, Math.max(0, envelope.getValueAtTime(now)));
    const attack = Number(envelope.attack);
    if (now < note.start + attack) return { phase: 0, part: level };
    if (level < 0.005) return null;
    const { sustain } = envelope;
    if (now >= note.end) return { phase: 3, part: 1 - Math.min(1, level / (sustain || 1)) };
    const settled = note.start + attack + Number(envelope.decay);
    if (now < settled) return { phase: 1, part: Math.min(1, (1 - level) / (1 - sustain || 1)) };
    // Nobody knows yet when you will let go of a key.
    if (!Number.isFinite(note.end)) return { phase: 2, part: 0.5 };
    return { phase: 2, part: (now - settled) / (note.end - settled) };
  }

  /** `length` is how long a step takes, in seconds. */
  step(rig: Rig, step: number, time: number, length: number) {
    for (const { row, volts } of this.rows) volts.setValueAtTime(voltsOf(rig[row][step]), time);
    rig.tracks.forEach((track, t) => {
      if (!track[step] || !isTicking(rig, t)) return;
      this.ticks[t].setValueAtTime(FULL, time);
      this.ticks[t].setValueAtTime(0, time + TICK);
      for (const cable of rig.cables) if (trackOf(cable) === t) this.start(cable.to, time, length);
    });
    // What needs no trigger goes back to its cable by itself.
    for (const { tik, pitch } of this.pitchOwners())
      if (pitch.until !== null && time > pitch.until && !cableInto(rig, tik))
        this.follow(pitch, null, time);
  }

  /** The socket that starts each module with a pitch. */
  private pitchOwners() {
    return (['bel', 'synth', 'synth2'] as const).map((hand) => {
      const { start, pitch } = handModules(hand);
      return { hand, tik: `${start}.tik`, pitch: this.pitches.get(pitch!)! };
    });
  }
  /** A tick from the sequencer. What you hold down yourself goes first. */
  private start(tik: string, time: number, length: number) {
    if (this.isDown && this.hand && tik === `${handModules(this.hand).start}.tik`) return;
    const owner = this.pitchOwners().find((o) => o.tik === tik);
    if (owner && owner.pitch.until !== null) this.follow(owner.pitch, null, time);
    this.hits.get(tik)?.(time, length);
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
  accompany(metronome: MetronomePlayer) {
    this.release = metronome.connect(this.master);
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

function load(): Rig {
  try {
    // For a while the second synth had its cables from a keyboard module.
    let text = (localStorage.getItem(STORAGE_KEY) ?? 'null')
      .replace('"keys.tik"', '"seq.5"')
      .replace('"keys.toon"', '"seq.toon"');
    // And then it shared the notes of the first.
    if (!text.includes('"notes2"'))
      text = text.replace('"seq.toon","to":"osc2.toon"', '"seq.toon2","to":"osc2.toon"');
    const stored: unknown = JSON.parse(text);
    const rig = sanitizeRig(stored);
    // From before there was a second synth, when a channel could be missing.
    const isOld = !('osc2' in record(record(stored).knobs));
    return isOld ? withSecondSynth(closeGaps(rig)) : rig;
  } catch {
    return withSecondSynth(START);
  }
}

/** The page Modulair: your rig, the clock that walks past the steps, and undo. */
export class Modular {
  rig = load();
  /** Not part of the rig: an example or undo leaves it alone. */
  metronome = loadMetronome();
  private wishes = loadHands();
  /** The keys that are down, the newest last. */
  private down: number[] = [];
  private quiet = 0;
  private keyListeners: ((hand: Hand) => void)[] = [];
  private readonly ticker = new MetronomePlayer();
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

  /** Reports every key that goes down, and what it plays. */
  onKey(listener: (hand: Hand) => void) {
    this.keyListeners.push(listener);
  }

  get playing() {
    return this.clock !== null;
  }
  /** What the scope sees, while there is something to see. */
  get analyser() {
    const { rack } = this;
    return rack && (rack.isAwake('') || rack.isAwake('2')) ? rack.analyser : null;
  }
  /** Where the envelope of a synth is now, for a picture. */
  envelopeSpot(n: SynthId) {
    return this.rack?.isAwake(n) ? this.rack.envelopeSpot(n) : null;
  }
  filter(n: SynthId) {
    return this.rack?.isAwake(n) ? this.rack.voices[n].filter : null;
  }

  /** The output that the scope shows, or `mix` for everything together. */
  tap(port: string) {
    this.tapped = portOf(port)?.side === 'uit' ? port : 'mix';
    this.rack?.tap(this.tapped);
  }

  /** Kept as long as you are on the page, so that a key sounds at once. */
  private ready(): Rack {
    if (this.rack) return this.rack;
    const rack = new Rack();
    rack.set(this.rig);
    rack.tap(this.tapped);
    this.ticker.set(this.metronome);
    rack.accompany(this.ticker);
    return (this.rack = rack);
  }
  enter() {
    this.ready();
  }
  leave() {
    this.stop();
    clearTimeout(this.quiet);
    this.down = [];
    this.rack?.close();
    this.rack = null;
  }

  /** What your keys play now: your choice, as long as you can hear it. */
  get hand(): Hand | null {
    const all = playable(this.rig);
    const { hand } = this.wishes;
    return all.includes(hand) ? hand : all.includes('synth2') ? 'synth2' : (all[0] ?? null);
  }
  /** Whether the piano is on the screen. */
  get piano() {
    return this.wishes.piano;
  }
  setHands(change: Partial<Hands>) {
    if (change.hand) this.letGoAll();
    this.wishes = { ...this.wishes, ...change };
    saveHands(this.wishes);
    this.changed();
  }

  press(note: number) {
    const { hand } = this;
    if (!hand) return;
    clearTimeout(this.quiet);
    this.down = [...this.down.filter((n) => n !== note), note];
    this.ready().press(hand, note);
    this.keyListeners.forEach((f) => f(hand));
  }
  /** The newest key sounds. Letting go of it brings back the one before. */
  letGo(note: number) {
    if (!this.down.includes(note)) return;
    const next = this.down.filter((n) => n !== note).at(-1);
    if (next === undefined) {
      this.letGoAll();
      return;
    }
    if (this.down.at(-1) === note) this.rack?.glide(next);
    this.down = this.down.filter((n) => n !== note);
  }
  private letGoAll() {
    if (!this.down.length) return;
    this.down = [];
    const { env, env2 } = this.rig.knobs;
    const tail = TAIL + Math.max(env.release, env2.release);
    this.rack?.letGo(tail);
    this.quiet = window.setTimeout(() => this.rack?.listen({ hands: false }), tail * 1000);
  }

  start() {
    if (this.playing) return;
    const rack = this.ready();
    const { ticker } = this;
    rack.listen({ sequencer: true });
    this.count = 0;
    const clock = new Tone.Clock((time) => {
      const step = this.count++ % STEPS;
      rack.step(this.rig, step, time, 1 / this.stepsPerSecond);
      ticker.step(this.metronome, step, time);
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
    this.rack?.listen({ sequencer: false });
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

  setMetronome(change: Partial<Metronome>) {
    this.metronome = { ...this.metronome, ...change };
    this.ticker.set(this.metronome);
    this.changed();
    saveMetronome(this.metronome);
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
