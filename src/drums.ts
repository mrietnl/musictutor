import * as Tone from 'tone';
import type { Drum } from './rhythms';
import { renderOffline } from './offline';

const noise = (attack: number, decay: number, volume: number) =>
  new Tone.NoiseSynth({
    noise: { type: 'white' },
    envelope: { attack, decay, sustain: 0, release: 0.03 },
    volume,
  });
const drumhead = (pitchDecay: number, octaves: number, decay: number, volume: number) =>
  new Tone.MembraneSynth({
    pitchDecay,
    octaves,
    envelope: { attack: 0.001, decay, sustain: 0, release: 0.03 },
    volume,
  });

/** All drums, made from the same building blocks as the synthesizer. */
export class DrumKit {
  private output = new Tone.Gain(0.5);
  /** A sine that drops in pitch very fast. */
  private kick = new Tone.MembraneSynth({
    pitchDecay: 0.035,
    octaves: 5,
    envelope: { attack: 0.002, decay: 0.32, sustain: 0, release: 0.05 },
  });
  /** Noise through a filter, for clap and roll. */
  private clap = noise(0.002, 0.14, -8);
  private hat = noise(0.001, 0.045, -13);
  private open = noise(0.001, 0.28, -16);
  private shaker = noise(0.018, 0.05, -9);
  /** Rattling wires over a short, dull skin. */
  private snare = noise(0.001, 0.16, -9);
  private skin = drumhead(0.02, 2, 0.11, -8);
  private conga = drumhead(0.008, 1.2, 0.22, -7);
  /** A dry tick of wood. */
  private rim = new Tone.Synth({
    oscillator: { type: 'triangle' },
    envelope: { attack: 0.001, decay: 0.03, sustain: 0, release: 0.01 },
    volume: -7,
  });
  /** Overtones that do not fit together sound like metal. */
  private ride = new Tone.FMSynth({
    harmonicity: 5.4,
    modulationIndex: 18,
    envelope: { attack: 0.001, decay: 0.45, sustain: 0, release: 0.05 },
    modulationEnvelope: { attack: 0.001, decay: 0.4, sustain: 0.2, release: 0.05 },
    volume: -4,
  });

  constructor(output: Tone.InputNode) {
    const through = (source: Tone.ToneAudioNode, type: BiquadFilterType, frequency: number) =>
      source.chain(new Tone.Filter(frequency, type), this.output);
    this.output.connect(output);
    for (const drum of [this.kick, this.skin, this.conga, this.rim]) drum.connect(this.output);
    through(this.clap, 'bandpass', 1700);
    through(this.snare, 'highpass', 1800);
    through(this.hat, 'highpass', 7500);
    through(this.open, 'highpass', 7000);
    through(this.shaker, 'bandpass', 6000);
    through(this.ride, 'highpass', 2800);
  }

  play(drum: Drum, loudness: number, time: number) {
    const hits: Record<Drum, () => void> = {
      kick: () => this.kick.triggerAttackRelease('A1', 0.3, time, loudness),
      snare: () => {
        this.snare.triggerAttackRelease(0.14, time, loudness);
        this.skin.triggerAttackRelease('G3', 0.1, time, loudness);
      },
      clap: () => this.clap.triggerAttackRelease(0.12, time, loudness),
      hat: () => this.hat.triggerAttackRelease(0.04, time, loudness),
      open: () => this.open.triggerAttackRelease(0.26, time, loudness),
      rim: () => this.rim.triggerAttackRelease(1700, 0.03, time, loudness),
      shaker: () => this.shaker.triggerAttackRelease(0.06, time, loudness),
      conga: () => this.conga.triggerAttackRelease('G3', 0.2, time, loudness),
      ride: () => this.ride.triggerAttackRelease(620, 0.45, time, loudness),
    };
    hits[drum]();
  }
}

export const DRUMS: Drum[] = [
  'kick',
  'snare',
  'clap',
  'hat',
  'open',
  'rim',
  'shaker',
  'conga',
  'ride',
];
/** Long enough for the longest drum to fade out. */
const HIT = 0.7;

/** One hit of a drum, as sound. */
export const recordDrum = (drum: Drum) =>
  renderOffline(() => new DrumKit(Tone.getDestination()).play(drum, 1, 0), HIT, 2);

/**
 * Plays recordings of the drum kit. Building every hit from oscillators and noise
 * takes some ten times as many audio nodes, and slow computers start to stutter.
 */
export class DrumPlayer {
  private samples = new Map<Drum, Tone.ToneAudioBuffer>();

  constructor(private output: Tone.InputNode) {
    // Done long before the first beat: this takes a few hundredths of a second.
    for (const drum of DRUMS)
      void recordDrum(drum).then((channels) =>
        this.samples.set(drum, Tone.ToneAudioBuffer.fromArray(channels)),
      );
  }

  play(drum: Drum, loudness: number, time: number) {
    const buffer = this.samples.get(drum);
    if (!buffer) return;
    new Tone.ToneBufferSource(buffer).connect(this.output).start(time, 0, undefined, loudness);
  }
}
