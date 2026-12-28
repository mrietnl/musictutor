import * as Tone from 'tone';
import { type Circuit, asLowpasses } from './circuit';
import type { Heard } from './live';
import { VoiceAllocator, noteToFrequency } from './notes';
import type { Patch } from './patch';

/** Short glide on knob changes, so turning a knob does not click. */
const SMOOTH = 0.02;

/**
 * The moment for notes and knob changes played by hand: just ahead of the clock.
 * The audio thread runs up to one buffer ahead of the time we can read here. A start
 * time in the past would skip the first milliseconds of the attack, heard as a click.
 */
export function soon(): number {
  const context = Tone.getContext().rawContext;
  const buffer = 'baseLatency' in context ? context.baseLatency : 0;
  return Tone.immediate() + Math.min(0.06, Math.max(0.01, (buffer || 0) + 0.004));
}

/** One note: two oscillators -> two lowpass filters -> volume envelope. */
class Voice {
  readonly osc1 = new Tone.Oscillator(220, 'sawtooth');
  readonly osc2 = new Tone.Oscillator(220, 'sawtooth');
  readonly level1 = new Tone.Gain(0);
  readonly level2 = new Tone.Gain(0);
  /** Closed while the voice is silent, so the browser can skip its filters. */
  readonly gate = new Tone.Gain(0);
  readonly filter1 = new Tone.BiquadFilter({ type: 'lowpass', frequency: 1000, Q: 0 });
  readonly filter2 = new Tone.BiquadFilter({ type: 'lowpass', frequency: 1000, Q: 0 });
  readonly ampEnv = new Tone.AmplitudeEnvelope();
  readonly filterEnv = new Tone.Envelope();
  readonly envDepth = new Tone.Gain(0);
  private awake = false;
  private timer = 0;

  constructor(
    private output: Tone.Gain,
    lfoToPitch: Tone.Gain,
    lfoToFilter: Tone.Gain,
    opening: Tone.Gain,
  ) {
    this.osc1.chain(this.level1, this.gate);
    this.osc2.chain(this.level2, this.gate);
    this.gate.chain(this.filter1, this.filter2, this.ampEnv);
    this.filterEnv.connect(this.envDepth);
    for (const f of [this.filter1, this.filter2]) {
      this.envDepth.connect(f.detune);
      lfoToFilter.connect(f.detune);
      opening.connect(f.detune);
    }
    for (const o of [this.osc1, this.osc2]) {
      lfoToPitch.connect(o.detune);
    }
  }

  /** Switches the voice on, for a note at `time`. */
  wake(time: number) {
    clearTimeout(this.timer);
    if (this.awake) return;
    this.awake = true;
    this.ampEnv.connect(this.output);
    this.osc1.start(time);
    this.osc2.start(time);
  }

  /** Takes a voice that has faded out off the processor, which matters on slow computers. */
  sleepAfter(seconds: number) {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      this.awake = false;
      this.ampEnv.disconnect(this.output);
      this.osc1.stop();
      this.osc2.stop();
    }, seconds * 1000);
  }
}

/** The circuit from the Elektronica page, after all voices together. */
class CircuitFilter {
  private readonly filters = [0, 1].map(
    () => new Tone.BiquadFilter({ type: 'lowpass', frequency: 20000, Q: 0 }),
  );
  private readonly level = new Tone.Gain(1);
  private readonly wet = new Tone.Gain(0);

  constructor(input: Tone.Gain, output: Tone.Gain) {
    input.chain(...this.filters, this.level, this.wet, output);
  }

  set(circuit: Circuit | null, now: number) {
    this.wet.gain.rampTo(circuit ? 1 : 0, SMOOTH, now);
    if (!circuit) return;
    const { filters, gain } = asLowpasses(circuit);
    filters.forEach(({ frequency, q }, i) => {
      this.filters[i].frequency.rampTo(frequency, SMOOTH, now);
      this.filters[i].Q.rampTo(q, SMOOTH, now);
    });
    this.level.gain.rampTo(gain, SMOOTH, now);
  }
}

export class SynthEngine {
  private allocator: VoiceAllocator;
  private lfo = new Tone.LFO({ min: -1, max: 1, frequency: 3 });
  private lfoToPitch = new Tone.Gain(0);
  private lfoToFilter = new Tone.Gain(0);
  /** Opens or closes the filter for a whole section of the song. */
  private one = new Tone.Signal(1);
  private opening = new Tone.Gain(0);
  private lfoToVolume = new Tone.Gain(0);
  /** Headroom so a full chord stays below the limiter. */
  private mix = new Tone.Gain(0.22);
  private tremolo = new Tone.Gain(1);
  private master = new Tone.Gain(0);
  /** The normal way from the voices to the volume, closed while a circuit takes its place. */
  private direct = new Tone.Gain(1);
  private circuit: CircuitFilter | null = null;
  private voices: Voice[];
  private applied: Partial<Patch> = {};
  private newest: Voice | null = null;
  private newestLoudness = 1;
  private lfoMeter: Tone.Analyser | null = null;
  /** An export plans every note beforehand, so there the voices stay on. */
  private readonly live = !Tone.getContext().isOffline;
  readonly waveform = new Tone.Waveform(2048);
  readonly spectrum = new Tone.FFT({ size: 2048, smoothing: 0.75 });

  constructor(
    private patch: Patch,
    voices: number,
    output: Tone.InputNode,
  ) {
    this.allocator = new VoiceAllocator(voices);
    this.mix.chain(this.tremolo, this.direct, this.master, output);
    this.master.fan(this.waveform, this.spectrum);
    this.lfo.fan(this.lfoToPitch, this.lfoToFilter, this.lfoToVolume);
    this.lfoToVolume.connect(this.tremolo.gain);
    this.lfo.start();
    this.one.connect(this.opening);
    this.voices = Array.from(
      { length: voices },
      () => new Voice(this.mix, this.lfoToPitch, this.lfoToFilter, this.opening),
    );
    if (!this.live) this.voices.forEach((v) => v.wake(0));
    this.setPatch(patch);
  }

  setPatch(p: Patch) {
    const now = soon();
    const changed = (...keys: (keyof Patch)[]) => keys.some((k) => p[k] !== this.applied[k]);
    this.patch = p;

    this.voices.forEach((v, i) => {
      if (changed('osc1Wave')) v.osc1.type = p.osc1Wave;
      if (changed('osc2Wave')) v.osc2.type = p.osc2Wave;
      if (changed('osc1Level')) v.level1.gain.rampTo(p.osc1Level, SMOOTH, now);
      if (changed('osc2Level')) v.level2.gain.rampTo(p.osc2Level, SMOOTH, now);
      if (changed('osc2Semitones', 'osc2Fine')) {
        const note = this.allocator.noteOf(i);
        if (note !== null) v.osc2.frequency.rampTo(this.osc2Frequency(note), SMOOTH, now);
      }
      if (changed('cutoff')) {
        v.filter1.frequency.rampTo(p.cutoff, SMOOTH, now);
        v.filter2.frequency.rampTo(p.cutoff, SMOOTH, now);
      }
      if (changed('resonance')) v.filter2.Q.rampTo(p.resonance, SMOOTH, now);
      if (changed('filterEnvAmount')) v.envDepth.gain.rampTo(p.filterEnvAmount * 1200, SMOOTH, now);
      v.filterEnv.attack = p.filterAttack;
      v.filterEnv.decay = p.filterDecay;
      v.filterEnv.sustain = p.filterSustain;
      v.filterEnv.release = p.filterRelease;
      v.ampEnv.attack = p.ampAttack;
      v.ampEnv.decay = p.ampDecay;
      v.ampEnv.sustain = p.ampSustain;
      v.ampEnv.release = p.ampRelease;
    });

    if (changed('lfoWave')) this.lfo.type = p.lfoWave;
    if (changed('lfoRate')) this.lfo.frequency.rampTo(p.lfoRate, SMOOTH, now);
    if (changed('lfoDepth', 'lfoTarget')) {
      const depth = (target: Patch['lfoTarget']) => (p.lfoTarget === target ? p.lfoDepth : 0);
      this.lfoToPitch.gain.rampTo(depth('pitch') * 200, SMOOTH, now);
      this.lfoToFilter.gain.rampTo(depth('filter') * 2400, SMOOTH, now);
      this.lfoToVolume.gain.rampTo(depth('volume') / 2, SMOOTH, now);
      this.tremolo.gain.rampTo(1 - depth('volume') / 2, SMOOTH, now);
    }
    // Squared: the ear hears loudness roughly logarithmically.
    if (changed('volume')) this.master.gain.rampTo(p.volume ** 2 * 2, SMOOTH, now);
    this.applied = { ...p };
  }

  /** Sends the sound through a circuit, or back along the normal way. */
  setCircuit(circuit: Circuit | null) {
    if (!circuit && !this.circuit) return;
    const now = soon();
    this.circuit ??= new CircuitFilter(this.tremolo, this.master);
    this.circuit.set(circuit, now);
    this.direct.gain.rampTo(circuit ? 0 : 1, SMOOTH, now);
  }

  /** Moves the filter by octaves, on top of the sound's own cutoff. */
  setOpening(octaves: number, seconds: number, time = soon()) {
    this.opening.gain.rampTo(octaves * 1200, seconds, time);
  }

  noteOn(note: number, velocity: number, time = soon()) {
    const v = this.voices[this.allocator.noteOn(note)];
    this.newest = v;
    this.newestLoudness = 0.3 + 0.7 * velocity;
    if (this.live) v.wake(time);
    v.osc1.frequency.setValueAtTime(noteToFrequency(note), time);
    v.osc2.frequency.setValueAtTime(this.osc2Frequency(note), time);
    v.gate.gain.cancelScheduledValues(time);
    v.gate.gain.setValueAtTime(1, time);
    v.filterEnv.triggerAttack(time);
    v.ampEnv.triggerAttack(time, this.newestLoudness);
  }

  /** What the newest note and the LFO are doing at this moment, for a picture. */
  get now(): Heard {
    if (!this.lfoMeter) {
      this.lfoMeter = new Tone.Analyser('waveform', 32);
      this.lfo.connect(this.lfoMeter);
    }
    const time = Tone.immediate();
    const lfo = this.lfoMeter.getValue() as Float32Array;
    return {
      // Without the loudness of the press, so the top is always 1.
      level: (this.newest?.ampEnv.getValueAtTime(time) ?? 0) / this.newestLoudness,
      filter: this.newest?.filterEnv.getValueAtTime(time) ?? 0,
      lfo: lfo[lfo.length - 1],
    };
  }

  noteOff(note: number, time = soon()) {
    const index = this.allocator.noteOff(note);
    if (index === null) return;
    const v = this.voices[index];
    v.filterEnv.triggerRelease(time);
    v.ampEnv.triggerRelease(time);
    const silent = time + this.patch.ampRelease + 0.05;
    v.gate.gain.setValueAtTime(0, silent);
    if (this.live) v.sleepAfter(silent - Tone.immediate() + 0.1);
  }

  private osc2Frequency(note: number) {
    return noteToFrequency(note + this.patch.osc2Semitones + this.patch.osc2Fine / 100);
  }
}
