export const noteToFrequency = (note: number) => 440 * 2 ** ((note - 69) / 12);

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const noteName = (note: number) => `${NAMES[note % 12]}${Math.floor(note / 12) - 1}`;
export const isBlackKey = (note: number) => NAMES[note % 12].length > 1;

/** Picks a voice for each note; takes over the oldest note when all are in use. */
export class VoiceAllocator {
  private voices: { note: number | null; held: boolean; age: number }[];
  private clock = 0;

  constructor(count: number) {
    this.voices = Array.from({ length: count }, () => ({ note: null, held: false, age: 0 }));
  }

  noteOn(note: number): number {
    const same = this.voices.findIndex((v) => v.note === note);
    const index = same >= 0 ? same : this.oldest();
    this.voices[index] = { note, held: true, age: ++this.clock };
    return index;
  }

  noteOff(note: number): number | null {
    const index = this.voices.findIndex((v) => v.note === note && v.held);
    if (index < 0) return null;
    this.voices[index].held = false;
    this.voices[index].age = ++this.clock;
    return index;
  }

  noteOf(index: number): number | null {
    return this.voices[index].note;
  }

  /** Released voices go first, oldest first. */
  private oldest(): number {
    let best = 0;
    this.voices.forEach((v, i) => {
      const b = this.voices[best];
      if (v.held !== b.held ? !v.held : v.age < b.age) best = i;
    });
    return best;
  }
}

/**
 * Tracks who holds which note (mouse, keyboard, MIDI), so a note only stops
 * when nobody holds it any more. Also handles "vasthouden" and the MIDI pedal.
 */
export class NoteHold {
  private holders = new Map<number, Set<string>>();
  private latched = false;
  private pedal = false;

  constructor(
    private on: (note: number, velocity: number) => void,
    private off: (note: number) => void,
  ) {}

  press(note: number, source: string, velocity: number) {
    const set = this.holders.get(note) ?? new Set<string>();
    if (this.latched && set.has('latch')) {
      // Second press on a latched note lets it go.
      this.holders.delete(note);
      this.off(note);
      return;
    }
    set.add(source);
    if (this.latched) set.add('latch');
    this.holders.set(note, set);
    this.on(note, velocity);
  }

  release(note: number, source: string) {
    const set = this.holders.get(note);
    if (!set?.delete(source)) return;
    if (this.pedal) set.add('pedal');
    this.stopIfFree(note);
  }

  setLatch(active: boolean) {
    this.latched = active;
    if (!active) this.releaseSource('latch');
  }

  setPedal(active: boolean) {
    this.pedal = active;
    if (!active) this.releaseSource('pedal');
  }

  /** Releases everything held by sources that start with this prefix. */
  releaseSource(prefix: string) {
    for (const [note, set] of [...this.holders]) {
      for (const s of [...set]) if (s.startsWith(prefix)) set.delete(s);
      this.stopIfFree(note);
    }
  }

  private stopIfFree(note: number) {
    if (this.holders.get(note)?.size === 0) {
      this.holders.delete(note);
      this.off(note);
    }
  }
}
