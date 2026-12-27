import * as Tone from 'tone';
import type { EffectId } from './scape-effects';
import type { Values } from './scape-sounds';

const SMOOTH = 0.04;

/** The part of an effect that makes the changed sound. */
interface Wet {
  /** In order; the first gets the sound, the last gives it back. */
  chain: Tone.ToneAudioNode[];
  /** Also part of the effect, but outside the chain. */
  side?: Tone.ToneAudioNode[];
  set(values: Values): void;
  /** For effects that replace the sound instead of adding to it. */
  replaces?: boolean;
}

/** A curve to bend the wave with, only computed again when it changes. */
function shaper(oversample: OverSampleType, curve: (x: number, amount: number) => number) {
  const node = new Tone.WaveShaper();
  node.oversample = oversample;
  let shown = NaN;
  const set = (amount: number) => {
    if (amount === shown) return;
    shown = amount;
    node.setMap((x) => curve(x, amount), 4096);
  };
  return { node, set };
}

const MAKE: Record<EffectId, () => Wet> = {
  filter: () => {
    const low = new Tone.Filter({ type: 'highpass', rolloff: -24 });
    const high = new Tone.Filter({ type: 'lowpass', rolloff: -24 });
    return {
      chain: [low, high],
      replaces: true,
      set: ({ onder, boven }) => {
        low.frequency.rampTo(onder, SMOOTH);
        // Never let the two close on each other completely.
        high.frequency.rampTo(Math.max(boven, onder * 1.3), SMOOTH);
      },
    };
  },
  vervorming: () => {
    const { node, set } = shaper('2x', (x, drive) => Math.tanh(x * drive) / drive ** 0.6);
    const tone = new Tone.Filter({ type: 'lowpass', rolloff: -12 });
    return {
      chain: [node, tone],
      replaces: true,
      set: ({ drive, toon }) => {
        set(drive);
        tone.frequency.rampTo(toon, SMOOTH);
      },
    };
  },
  lofi: () => {
    // The sounds are soft, so the stairs only span the lower part of the range.
    const { node, set } = shaper('none', (x, steps) => {
      const size = 0.35 / Math.round(steps);
      return Math.round(x / size) * size;
    });
    const tone = new Tone.Filter({ type: 'lowpass', rolloff: -12 });
    return {
      chain: [node, tone],
      replaces: true,
      set: ({ trappen, toon }) => {
        set(trappen);
        tone.frequency.rampTo(toon, SMOOTH);
      },
    };
  },
  robot: () => {
    const ring = new Tone.Gain(0);
    const oscillator = new Tone.Oscillator(140, 'sine').connect(ring.gain).start();
    const lfo = new Tone.LFO({ frequency: 0.23, min: -1, max: 1 }).start();
    const depth = new Tone.Gain(0).connect(oscillator.detune);
    lfo.connect(depth);
    return {
      chain: [ring],
      side: [oscillator, lfo, depth],
      replaces: true,
      set: ({ toon, zwerven }) => {
        oscillator.frequency.rampTo(toon, SMOOTH);
        depth.gain.rampTo(zwerven * 1200, SMOOTH);
      },
    };
  },
  chorus: () => {
    const chorus = new Tone.Chorus({ delayTime: 9, feedback: 0.15, wet: 1 }).start();
    return {
      chain: [chorus],
      set: ({ snelheid, diepte }) => {
        chorus.frequency.rampTo(snelheid, SMOOTH);
        chorus.depth = diepte;
      },
    };
  },
  phaser: () => {
    const phaser = new Tone.Phaser({ baseFrequency: 220, stages: 6, Q: 1.5, wet: 1 });
    return {
      chain: [phaser],
      set: ({ snelheid, diepte }) => {
        phaser.frequency.rampTo(snelheid, SMOOTH);
        phaser.octaves = 0.5 + diepte * 5;
      },
    };
  },
  tremolo: () => {
    const tremolo = new Tone.Tremolo({ depth: 1, wet: 1 }).start();
    return {
      chain: [tremolo],
      replaces: true,
      set: ({ snelheid, zwaaien }) => {
        tremolo.frequency.rampTo(snelheid, SMOOTH);
        tremolo.spread = zwaaien * 180;
      },
    };
  },
  echo: () => {
    const input = new Tone.Gain(1);
    const delay = new Tone.Delay({ maxDelay: 2 });
    const tone = new Tone.Filter({ type: 'lowpass', frequency: 3200, rolloff: -12 });
    const again = new Tone.Gain(0);
    delay.chain(tone, again, delay);
    return {
      chain: [input, delay],
      side: [tone, again],
      set: ({ tijd, herhaling }) => {
        delay.delayTime.rampTo(tijd, 0.2);
        again.gain.rampTo(herhaling, SMOOTH);
      },
    };
  },
};

/** One effect between an input and an output, with the untouched sound next to it. */
export class EffectNode {
  readonly input = new Tone.Gain(1);
  readonly output = new Tone.Gain(1);
  private readonly dry = new Tone.Gain(1);
  private readonly wet = new Tone.Gain(0);
  private readonly effect: Wet;

  constructor(
    readonly id: EffectId,
    values: Values,
  ) {
    this.effect = MAKE[id]();
    this.input.chain(this.dry, this.output);
    this.input.chain(...this.effect.chain, this.wet, this.output);
    this.set(values);
  }

  set(values: Values) {
    const { mix } = values;
    this.effect.set(values);
    this.wet.gain.rampTo(mix, SMOOTH);
    this.dry.gain.rampTo(this.effect.replaces ? 1 - mix : 1 - mix * 0.4, SMOOTH);
  }

  dispose() {
    const { chain, side = [] } = this.effect;
    for (const node of [this.input, ...side, ...chain, this.dry, this.wet, this.output])
      node.dispose();
  }
}
