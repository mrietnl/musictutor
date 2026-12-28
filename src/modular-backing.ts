/** What plays along: a metronome in Modulair, and in Soundscaping a rhythm section too. */
import * as Tone from 'tone';
import { DrumPlayer } from './drums';
import { type Drum, type StyleId, STYLES, STYLE_IDS, drumsAt } from './rhythms';
import { record } from './scape-knobs';

/** The steps are all equally long, so only rhythms that play straight fit. */
export const BACKING_STYLES = STYLE_IDS.filter((id) => !STYLES[id].swing);

export interface Backing {
  metronome: boolean;
  style: StyleId | 'uit';
  amount: 'licht' | 'vol';
  /** From 0 to 1. */
  volume: number;
}
export const SILENT: Backing = { metronome: false, style: 'uit', amount: 'vol', volume: 0.7 };

/** Turns stored data into valid settings; anything missing or wrong falls back. */
export function sanitizeBacking(data: unknown): Backing {
  const { metronome, style, amount, volume } = record(data);
  return {
    metronome: metronome === true,
    style: BACKING_STYLES.find((id) => id === style) ?? SILENT.style,
    amount: amount === 'licht' ? 'licht' : 'vol',
    volume:
      typeof volume === 'number' && Number.isFinite(volume)
        ? Math.min(1, Math.max(0, volume))
        : SILENT.volume,
  };
}

/** What you chose, kept for each page on its own. */
export function loadBacking(storageKey: string): Backing {
  try {
    return sanitizeBacking(JSON.parse(localStorage.getItem(storageKey) ?? 'null'));
  } catch {
    return sanitizeBacking(null);
  }
}

export function saveBacking(storageKey: string, b: Backing) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(b));
  } catch {
    // Everything works without storage too.
  }
}

/** Beats a minute for sounds that follow no beat: that of the style, or a calm tick. */
export const looseTempo = ({ style }: Backing) => (style === 'uit' ? 90 : STYLES[style].bpm);

/** The drums at a step, and whether the metronome ticks: high on the first beat. */
export function backingAt(b: Backing, step: number): { tick: 'hoog' | 'laag' | null; drums: [Drum, number][] } {
  return {
    tick: b.metronome && step % 4 === 0 ? (step === 0 ? 'hoog' : 'laag') : null,
    drums: b.style === 'uit' ? [] : drumsAt(b.style, b.amount, step),
  };
}

/** Lives as long as the page, because the drums are recorded once. */
export class BackingPlayer {
  private readonly level = new Tone.Gain(0);
  private readonly drums: DrumPlayer | null;
  private readonly click = new Tone.Synth({
    oscillator: { type: 'triangle' },
    envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.01 },
    volume: -4,
  }).connect(this.level);

  /** Without a rhythm section there are no drums to record. */
  constructor(hasRhythm = true) {
    this.drums = hasRhythm ? new DrumPlayer(this.level) : null;
  }

  /** Plays through this output until you call what it returns. */
  connect(output: Tone.InputNode) {
    this.level.connect(output);
    return () => void this.level.disconnect(output);
  }

  set(b: Backing) {
    this.level.gain.rampTo(b.volume ** 2 * 1.4, 0.02);
  }

  step(b: Backing, step: number, time: number) {
    const { tick, drums } = backingAt(b, step);
    if (tick) this.click.triggerAttackRelease(tick === 'hoog' ? 2000 : 1300, 0.05, time);
    for (const [drum, loudness] of drums) this.drums?.play(drum, loudness, time);
  }
}
