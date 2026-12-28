import * as Tone from 'tone';
import { createBus } from './band';
import {
  type Layer,
  type Library,
  type Scape,
  layerOf,
  makeLayer,
  nextWait,
  onBeat,
  sanitizeLibrary,
  scapeOf,
  varied,
  withScape,
} from './scape';
import { isCharacter, soundOf } from './scape-catalog';
import { EFFECT_IDS, type EffectId } from './scape-effects';
import { EffectNode } from './scape-nodes';
import { Renderer } from './scape-render';
import { type Values, rateOf } from './scape-sounds';
import { type Backing, BackingPlayer, loadBacking, looseTempo, saveBacking } from './modular-backing';

const STORAGE_KEY = 'musictutor.soundscape';
const BACKING_KEY = 'musictutor.soundscape.mee';
/** Sixteenths in a bar. */
const STEPS = 16;
const HISTORY = 100;
/** Hits of one sound that may overlap; after that the oldest makes room. */
const OVERLAP = 3;
/** Milliseconds a knob has to rest before you hear the result. */
const REST = 160;

function load(): Library {
  try {
    return sanitizeLibrary(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    // Damaged data, or a private window that refuses storage.
    return sanitizeLibrary(null);
  }
}

/** One hit, as chance made it. */
export interface Hit {
  sound: string;
  values: Values;
  /** From -1 (left) to 1 (right). */
  pan: number;
  seconds: number;
}

/** One sound: its hits -> its own effect -> volume -> the landscape, and partly the room. */
class Channel {
  private readonly input = new Tone.Gain(1);
  private readonly volume = new Tone.Gain(0);
  private readonly room = new Tone.Gain(0);
  private effect: EffectNode | null = null;
  private ringing: Tone.ToneBufferSource[] = [];
  /** Goes up at every silence, so a sound that is still being computed knows it is too late. */
  silences = 0;
  /** When the last hit on the beat started. */
  private last = 0;

  constructor(output: Tone.ToneAudioNode, room: Tone.ToneAudioNode) {
    this.input.connect(this.volume);
    this.volume.connect(output);
    this.volume.connect(this.room);
    this.room.connect(room);
  }

  show({ values, effect, settings }: Layer) {
    this.volume.gain.rampTo(values.volume ** 2, 0.03);
    this.room.gain.rampTo(values.ruimte ** 2 * 1.6, 0.03);
    const wanted = { ...settings, mix: values.effect };
    if ((this.effect?.id ?? null) !== effect) this.use(effect, wanted);
    this.effect?.set(wanted);
  }

  private use(id: EffectId | null, settings: Values) {
    this.input.disconnect();
    this.effect?.dispose();
    this.effect = id && new EffectNode(id, settings);
    if (this.effect) this.input.chain(this.effect.input);
    (this.effect?.output ?? this.input).connect(this.volume);
  }

  /** Starts on the beat if there is one, and tells how many seconds that takes. */
  play(samples: Float32Array, rate: number, pan: number, beat: number) {
    const now = Tone.now();
    // Two hits on the same beat would only be louder.
    const time = beat ? onBeat(Math.max(now, this.last + 15 / beat), beat) : now;
    this.last = time;
    while (this.ringing.length >= OVERLAP) this.ringing.shift()!.stop(time);
    const buffer = Tone.getContext().createBuffer(1, samples.length, rate);
    buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
    const panner = new Tone.Panner(pan);
    const source = new Tone.ToneBufferSource(new Tone.ToneAudioBuffer(buffer));
    source.fadeOut = 0.3;
    source.chain(panner, this.input);
    source.onended = () => {
      this.ringing = this.ringing.filter((s) => s !== source);
      source.dispose();
      panner.dispose();
    };
    this.ringing.push(source);
    source.start(time);
    return time - now;
  }

  silence() {
    this.silences++;
    this.ringing.forEach((source) => source.stop());
    this.ringing = [];
  }
}

/** The audio nodes, made when you first hear something, so other pages do not carry them. */
class Mixer {
  readonly spectrum = new Tone.FFT({ size: 8192, smoothing: 0.75 });
  private readonly output = createBus();
  /** Everything together, before the effects of the landscape. */
  private readonly sum = new Tone.Gain(1);
  private readonly reverb = new Tone.Reverb({ decay: 5, preDelay: 0.03 });
  private readonly roomTone = new Tone.Filter({ type: 'lowpass', rolloff: -12 });
  private readonly roomLevel = new Tone.Gain(1);
  private readonly channels = new Map<string, Channel>();
  private readonly renderer = new Renderer();
  private rack: EffectNode[] = [];
  private wired = '';
  private roomTimer = 0;
  private roomLength = 5;

  constructor(scape: Scape) {
    this.reverb.chain(this.roomTone, this.roomLevel, this.sum);
    this.sum.connect(this.output);
    this.output.connect(this.spectrum);
    this.show(scape);
  }

  show(scape: Scape) {
    for (const layer of scape.layers) this.channels.get(layer.sound)?.show(layer);
    this.showRack(scape);
    const { lengte, helder, sterkte } = scape.room;
    this.roomTone.frequency.rampTo(helder, 0.05);
    this.roomLevel.gain.rampTo(sterkte, 0.05);
    if (lengte !== this.roomLength) {
      this.roomLength = lengte;
      // A new room takes work to compute, so wait until the knob rests.
      clearTimeout(this.roomTimer);
      this.roomTimer = window.setTimeout(() => (this.reverb.decay = lengte), 250);
    }
  }

  /** Only effects that are on take part, so the others cost nothing. */
  private showRack({ effects }: Scape) {
    const active = EFFECT_IDS.filter((id) => effects[id].on);
    if (active.join() !== this.wired) {
      this.wired = active.join();
      const old = this.rack;
      this.rack = active.map(
        (id) => old.find((e) => e.id === id) ?? new EffectNode(id, effects[id].values),
      );
      this.sum.disconnect();
      old.forEach((e) => e.output.disconnect());
      let last: Tone.ToneAudioNode = this.sum;
      for (const effect of this.rack) {
        last.connect(effect.input);
        last = effect.output;
      }
      last.connect(this.output);
      old.filter((e) => !this.rack.includes(e)).forEach((e) => e.dispose());
    }
    this.rack.forEach((e) => e.set(effects[e.id].values));
  }

  /** Next to the landscape, so its effects leave this alone. */
  accompany(backing: BackingPlayer) {
    backing.connect(this.output);
  }

  /** Computes a hit and plays it, unless it was silenced in the meantime. */
  async play(layer: Layer, values: Values, beat: number): Promise<Hit | null> {
    const { id, family, shape, level, base } = soundOf(layer.sound);
    const rate = rateOf(family, Tone.getContext().sampleRate);
    let channel = this.channels.get(id);
    if (!channel) {
      channel = new Channel(this.sum, this.reverb);
      this.channels.set(id, channel);
    }
    channel.show(layer);
    const { silences } = channel;
    const samples = await this.renderer.render({
      sound: { family, shape, level },
      values: { ...base, ...values },
      rate,
    });
    if (silences !== channel.silences) return null;
    const pan = (Math.random() * 2 - 1) * values.breedte;
    const wait = channel.play(samples, rate, pan, beat);
    // The picture and the lights move when you hear it, not before.
    if (wait > 0.02) await new Promise((done) => setTimeout(done, wait * 1000));
    if (silences !== channel.silences) return null;
    return { sound: id, values, pan, seconds: samples.length / rate };
  }

  silence(sound: string) {
    this.channels.get(sound)?.silence();
  }

  silenceAll() {
    this.channels.forEach((channel) => channel.silence());
  }
}

/** The soundscape: your landscapes, and the chance that plays them. */
export class Soundscape {
  library = load();
  playing = false;
  /** Not part of a landscape: another landscape or undo leaves it alone. */
  backing = loadBacking(BACKING_KEY);
  private band: BackingPlayer | null = null;
  private clock: { ticks: Tone.Clock; tempo: number } | null = null;
  private mixer: Mixer | null = null;
  /** Until the next hit by chance, for each sound. */
  private waiting = new Map<string, number>();
  /** When this landscape began, in seconds. */
  private begun = 0;
  /** Until you hear the knob you are turning. */
  private resting = new Map<string, number>();
  private undoStack: Library[] = [];
  private lastChange = { what: '', at: 0 };
  private listeners: (() => void)[] = [];
  private hitListeners: ((hit: Hit) => void)[] = [];

  get scape() {
    return scapeOf(this.library);
  }

  onChange(listener: () => void) {
    this.listeners.push(listener);
  }
  /** Reports every hit, with the values that chance gave it. */
  onHit(listener: (hit: Hit) => void) {
    this.hitListeners.push(listener);
  }

  get spectrum() {
    return this.mixer?.spectrum ?? null;
  }

  /* Playing */

  start() {
    this.playing = true;
    this.keepTime();
    this.begin();
    this.changed();
  }

  /** One sound right away, so you know it runs; chance decides which and does the rest. */
  private begin() {
    this.begun = performance.now() / 1000;
    const active = this.scape.layers.filter((l) => l.on);
    active.forEach((l) => this.plan(l.sound));
    if (active.length) this.hit(active[Math.floor(Math.random() * active.length)].sound);
  }

  stop() {
    this.playing = false;
    this.keepTime();
    this.forget();
    this.mixer?.silenceAll();
    this.changed();
  }

  /** The tempo of what plays along: that of the landscape, if it has one. */
  get tempo() {
    return this.scape.beat || looseTempo(this.backing);
  }

  setBacking(change: Partial<Backing>) {
    this.backing = { ...this.backing, ...change };
    this.band?.set(this.backing);
    this.keepTime();
    saveBacking(BACKING_KEY, this.backing);
    this.changed();
  }

  /** Starts, stops or restarts what plays along, but only if something has to change. */
  private keepTime() {
    const { metronome, style } = this.backing;
    const tempo = this.playing && (metronome || style !== 'uit') ? this.tempo : 0;
    if (tempo === (this.clock?.tempo ?? 0)) return;
    this.clock?.ticks.dispose();
    this.clock = null;
    if (!tempo) return;
    this.mixer ??= new Mixer(this.scape);
    if (!this.band) {
      this.band = new BackingPlayer();
      this.mixer.accompany(this.band);
      this.band.set(this.backing);
    }
    const { band } = this;
    let count = 0;
    const ticks = new Tone.Clock((time) => band.step(this.backing, count++ % STEPS, time), tempo / 15);
    // On the same beat that the sounds wait for.
    ticks.start(onBeat(Tone.now() + 0.05, tempo));
    this.clock = { ticks, tempo };
  }

  private forget() {
    for (const timers of [this.waiting, this.resting]) {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    }
  }

  /** Draws a new waiting time. Chance has no memory, so this can happen at any moment. */
  private plan(sound: string) {
    clearTimeout(this.waiting.get(sound));
    const layer = layerOf(this.scape, sound);
    if (!this.playing || !layer?.on) return;
    const next = () => {
      this.hit(sound);
      this.plan(sound);
    };
    const wait = nextWait(layer.values.elke, this.scape, performance.now() / 1000 - this.begun);
    this.waiting.set(sound, window.setTimeout(next, wait * 1000));
  }

  /** Plays a sound once with chance applied, also when it is not in the landscape. */
  hit(sound: string) {
    const layer = layerOf(this.scape, sound) ?? makeLayer(sound);
    const beat = this.playing ? this.scape.beat : 0;
    void this.sound(layer, varied(sound, layer.values), beat);
  }

  private async sound(layer: Layer, values: Values, beat = 0) {
    this.mixer ??= new Mixer(this.scape);
    const hit = await this.mixer.play(layer, values, beat);
    if (hit) this.hitListeners.forEach((f) => f(hit));
  }

  /** Lets you hear exactly what the knobs say, in place of what this sound was doing. */
  tryOut(sound: string) {
    clearTimeout(this.resting.get(sound));
    const play = () => {
      const layer = layerOf(this.scape, sound);
      if (!layer) return;
      this.mixer?.silence(sound);
      void this.sound(layer, layer.values);
    };
    this.resting.set(sound, window.setTimeout(play, REST));
  }

  /* Changing */

  /** `what` names the change: turning on at the same knob is one step for undo. */
  private set(next: Library, what: string) {
    if (next === this.library) return;
    const now = Date.now();
    if (!what || what !== this.lastChange.what || now - this.lastChange.at > 1000) {
      this.undoStack.push(this.library);
      if (this.undoStack.length > HISTORY) this.undoStack.shift();
    }
    this.lastChange = { what, at: now };
    this.show(next);
  }

  /** Another landscape, or another list of landscapes. */
  setLibrary(next: Library) {
    this.set(next, '');
  }

  change(next: Scape, what = '') {
    if (next !== this.scape) this.set(withScape(this.library, next), what);
  }

  turn(next: Scape, sound: string, key: string) {
    this.change(next, `${sound} ${key}`);
    // These already change what sounds, so only try them in silence.
    const live = ['volume', 'ruimte'].includes(key);
    if (isCharacter(sound, key) || (live && !this.playing)) this.tryOut(sound);
  }

  /** A knob of the effect on one sound. You hear it live, or once if nothing plays. */
  turnEffect(next: Scape, sound: string, key: string) {
    this.change(next, `${sound} na-effect ${key}`);
    if (!this.playing) this.tryOut(sound);
  }

  get canUndo() {
    return this.undoStack.length > 0;
  }
  undo() {
    const previous = this.undoStack.pop();
    this.lastChange = { what: '', at: 0 };
    if (previous) this.show(previous);
  }

  private show(next: Library) {
    const before = this.library;
    const was = this.scape;
    this.library = next;
    const is = this.scape;
    this.mixer?.show(is);
    this.keepTime();
    if (next.current !== before.current) {
      this.forget();
      this.mixer?.silenceAll();
      if (this.playing) this.begin();
    } else if (is !== was) {
      for (const sound of new Set([...was.layers, ...is.layers].map((l) => l.sound))) {
        const [a, b] = [layerOf(was, sound), layerOf(is, sound)];
        const tempo = a?.values.elke !== b?.values.elke || is.busy !== was.busy || is.flow !== was.flow;
        if (tempo || a?.on !== b?.on) this.plan(sound);
        if (a?.on && !b?.on) this.mixer?.silence(sound);
      }
    }
    this.changed();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // The soundscape works without storage too.
    }
  }

  private changed() {
    this.listeners.forEach((f) => f());
  }
}
