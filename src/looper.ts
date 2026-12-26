import * as Tone from 'tone';
import type { Drum } from './rhythms';
import type { Note, PartId } from './song';

/** What starts at one sixteenth, and what may keep sounding. */
export interface Moment {
  /** Everything that still sounds stops first. */
  cut?: boolean;
  /** Seconds that everything comes later than the clock, for swing. */
  late?: number;
  audible: (part: PartId) => boolean;
  notes: { part: PartId; note: Note }[];
  drums: [Drum, number][];
  /** Runs in time with the sound, to update the screen. */
  show: () => void;
}

interface Output {
  on: (part: PartId, note: number, time: number) => void;
  off: (part: PartId, note: number, time: number) => void;
  drum: (drum: Drum, loudness: number, time: number) => void;
  stopped: () => void;
}

/** The clock: asks for the next sixteenth just before it has to sound. */
export class Looper {
  private sounding: { part: PartId; note: number; stepsLeft: number }[] = [];
  private event: number | null = null;
  private bpm = 0;

  constructor(
    /** Gives the next moment, or null when the song is over. */
    private next: (time: number) => Moment | null,
    private output: Output,
  ) {}

  get playing() {
    return this.event !== null;
  }

  setBpm(bpm: number) {
    // Setting it again, even to the same value, would disturb the running clock.
    if (bpm === this.bpm) return;
    this.bpm = bpm;
    Tone.getTransport().bpm.value = bpm;
  }

  start() {
    if (this.playing) return;
    const transport = Tone.getTransport();
    this.event = transport.scheduleRepeat((time) => this.tick(time), '16n', 0);
    transport.start();
  }

  stop() {
    if (this.event === null) return;
    const transport = Tone.getTransport();
    transport.clear(this.event);
    transport.stop();
    this.event = null;
    // Tone.now() lies past every note already scheduled ahead.
    this.release(() => true, Tone.now());
    Tone.getDraw().cancel(0);
    this.output.stopped();
  }

  private release(which: (s: { part: PartId; note: number }) => boolean, time: number) {
    this.sounding = this.sounding.filter((s) => {
      if (!which(s)) return true;
      this.output.off(s.part, s.note, time);
      return false;
    });
  }

  private tick(clock: number) {
    const moment = this.next(clock);
    const time = clock + (moment?.late ?? 0);
    if (!moment) {
      this.release(() => true, time);
      Tone.getDraw().schedule(() => this.stop(), time);
      return;
    }
    if (moment.cut) this.release(() => true, time);
    for (const s of this.sounding) s.stepsLeft--;
    this.sounding = this.sounding.filter((s) => {
      if (s.stepsLeft > 0 && moment.audible(s.part)) return true;
      this.output.off(s.part, s.note, time);
      return false;
    });
    for (const { part, note } of moment.notes) {
      if (!moment.audible(part)) continue;
      // The same note may still sound if it was moved or made longer meanwhile.
      this.release((s) => s.part === part && s.note === note.note, time);
      this.output.on(part, note.note, time);
      this.sounding.push({ part, note: note.note, stepsLeft: note.length });
    }
    for (const [drum, loudness] of moment.drums) this.output.drum(drum, loudness, time);
    Tone.getDraw().schedule(() => {
      if (this.playing) moment.show();
    }, time);
  }
}
