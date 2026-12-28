/** Playing on the page Modulair with your own hands: which keys fit, and the piano on the screen. */
import { type Rig, SCALE, cableInto } from './modular';
import { record } from './scape-knobs';

const STORAGE_KEY = 'musictutor.modulair.synth2';

/** The keys that go with whatever the sequencer plays, as pitch classes. */
export function fittingTones(rig: Rig): number[] {
  const tuning = (osc: 'osc' | 'osc2', from: string) =>
    cableInto(rig, `${osc}.toon`)?.from === from ? Math.round(rig.knobs[osc].stem) : 0;
  // A key sounds higher or lower than it looks when its own oscillator is tuned.
  const shift = tuning('osc', 'seq.toon') - tuning('osc2', 'keys.toon');
  return [...new Set(SCALE.map((s) => (((s + shift) % 12) + 12) % 12))];
}

/** Whether you want to see the piano. */
export function loadPiano(): boolean {
  try {
    return record(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')).keys !== false;
  } catch {
    return true;
  }
}
export function savePiano(keys: boolean) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ keys }));
  } catch {
    // Everything works without storage too.
  }
}
