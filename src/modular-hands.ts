/** Playing on the page Modulair with your own hands: what you play, and which keys fit. */
import { type Rig, SCALE, cableInto } from './modular';
import { HANDS, type Hand, handModules } from './modular-cables';
import { givesNotes } from './modular-modules';
import { record } from './scape-knobs';

const STORAGE_KEY = 'musictutor.modulair.synth2';

export interface Hands {
  /** The instrument that your keys play. */
  hand: Hand;
  /** Whether the piano is on the screen. */
  piano: boolean;
}

/** The keys that go with whatever the sequencer plays, as pitch classes. */
export function fittingTones(rig: Rig, hand: Hand | null): number[] {
  const own = hand && handModules(hand).pitch;
  if (!own) return [];
  const tuning = (module: string) =>
    module === 'osc' || module === 'osc2' ? Math.round(rig.knobs[module].stem) : 0;
  const led = ['osc', 'osc2'].find((m) => givesNotes(cableInto(rig, `${m}.toon`)?.from ?? ''));
  // A key sounds higher or lower than it looks when its own oscillator is tuned.
  const shift = (led ? tuning(led) : 0) - tuning(own);
  return [...new Set(SCALE.map((s) => (((s + shift) % 12) + 12) % 12))];
}

/** Turns stored data into valid choices; anything missing or wrong falls back. */
export function sanitizeHands(data: unknown): Hands {
  const { hand, keys } = record(data);
  return { hand: HANDS.find((h) => h === hand) ?? 'synth2', piano: keys !== false };
}
export function loadHands(): Hands {
  try {
    return sanitizeHands(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    return sanitizeHands(null);
  }
}
export function saveHands({ hand, piano }: Hands) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ hand, keys: piano }));
  } catch {
    // Everything works without storage too.
  }
}
