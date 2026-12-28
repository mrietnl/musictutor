/** The second synth on the page Modulair: you play it yourself, on the keys. */
import * as Tone from 'tone';
import { SynthEngine } from './engine';
import { type Rig, SCALE, cableInto } from './modular';
import { type Patch, sanitizePatch } from './patch';
import { PRESETS } from './presets';
import { record } from './scape-knobs';

const STORAGE_KEY = 'musictutor.modulair.synth2';
/** As many notes as you can hold down at once. */
const VOICES = 8;

export interface HandSound {
  preset: string;
  patch: Patch;
  /** Whether the piano is on the screen. */
  keys: boolean;
}

/** Turns stored data into a valid sound; anything missing or wrong falls back. */
export function sanitizeHands(data: unknown): HandSound {
  const { preset, patch, keys } = record(data);
  const known = PRESETS.find((p) => p.id === preset) ?? PRESETS.find((p) => p.id === 'lead')!;
  return { preset: known.id, patch: sanitizePatch(patch, known.patch), keys: keys !== false };
}

/** The tones that go with whatever the sequencer plays, as pitch classes. */
export function fittingTones(rig: Rig): number[] {
  const shift = cableInto(rig, 'osc.toon')?.from === 'seq.toon' ? Math.round(rig.knobs.osc.stem) : 0;
  return [...new Set(SCALE.map((s) => (((s + shift) % 12) + 12) % 12))];
}

function load(): HandSound {
  try {
    return sanitizeHands(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    return sanitizeHands(null);
  }
}

export class HandSynth {
  sound = load();
  private made: SynthEngine | null = null;
  private listeners: (() => void)[] = [];

  onChange(listener: () => void) {
    this.listeners.push(listener);
  }

  /** Made when you first need it, and kept. */
  private get engine() {
    return (this.made ??= new SynthEngine(
      this.sound.patch,
      VOICES,
      new Tone.Limiter(-2).toDestination(),
    ));
  }
  /** Gets ready, so that the first note is on time. */
  prepare() {
    void this.engine;
  }
  press(note: number, velocity: number) {
    this.engine.noteOn(note, velocity);
  }
  release(note: number) {
    this.engine.noteOff(note);
  }

  set(change: Partial<HandSound>) {
    this.sound = { ...this.sound, ...change };
    if (change.patch) this.engine.setPatch(change.patch);
    this.listeners.forEach((f) => f());
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.sound));
    } catch {
      // Everything works without storage too.
    }
  }
  /** Another sound, just as loud. */
  usePreset(id: string) {
    const preset = PRESETS.find((p) => p.id === id);
    if (preset)
      this.set({ preset: id, patch: { ...preset.patch, volume: this.sound.patch.volume } });
  }
}
