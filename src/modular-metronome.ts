/** The metronome on the page Modulair. It ticks along without any cable. */
import * as Tone from 'tone';
import { record } from './scape-knobs';

const STORAGE_KEY = 'musictutor.modulair.mee';

export interface Metronome {
  metronome: boolean;
  /** From 0 to 1. */
  volume: number;
}
export const SILENT: Metronome = { metronome: false, volume: 0.7 };

/** Turns stored data into valid settings; anything missing or wrong falls back. */
export function sanitizeMetronome(data: unknown): Metronome {
  const { metronome, volume } = record(data);
  return {
    metronome: metronome === true,
    volume:
      typeof volume === 'number' && Number.isFinite(volume)
        ? Math.min(1, Math.max(0, volume))
        : SILENT.volume,
  };
}

export function loadMetronome(): Metronome {
  try {
    return sanitizeMetronome(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    return SILENT;
  }
}

export function saveMetronome(m: Metronome) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(m));
  } catch {
    // Everything works without storage too.
  }
}

/** Whether it ticks at a step: high on the first beat, and lower on the other three. */
export const tickAt = (step: number): 'hoog' | 'laag' | null =>
  step % 4 ? null : step === 0 ? 'hoog' : 'laag';

export class MetronomePlayer {
  private readonly level = new Tone.Gain(0);
  private readonly click = new Tone.Synth({
    oscillator: { type: 'triangle' },
    envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.01 },
    volume: -4,
  }).connect(this.level);

  /** Plays through this output until you call what it returns. */
  connect(output: Tone.InputNode) {
    this.level.connect(output);
    return () => void this.level.disconnect(output);
  }

  set(m: Metronome) {
    this.level.gain.rampTo(m.volume ** 2 * 1.4, 0.02);
  }

  step(m: Metronome, step: number, time: number) {
    const tick = m.metronome ? tickAt(step) : null;
    if (tick) this.click.triggerAttackRelease(tick === 'hoog' ? 2000 : 1300, 0.05, time);
  }
}
