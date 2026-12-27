import * as Tone from 'tone';
import type { Experiment } from './topic';
import { Band, VELOCITY, perPart } from './band';
import type { SynthEngine } from './engine';
import {
  COLUMN_STEPS,
  type Free,
  PIANO,
  notesAt,
  ringingAt,
  sanitizeFree,
  vary,
  nextBar,
} from './free';
import { type Chord, sameChord, voiceChords } from './harmony';
import { Looper, type Moment } from './looper';
import { type Section, sectionStep } from './arrange';
import { type Patch, sanitizePatch } from './patch';
import { type StyleId, drumsAt, swingAt } from './rhythms';
import { PRESETS, type Preset } from './presets';
import {
  type Loop,
  PARTS,
  type PartId,
  STEPS,
  STEPS_PER_BAR,
  type Song,
  notesOf,
  sanitizeSong,
} from './song';
import { tr } from './i18n';

export type ViewId =
  | 'start'
  | 'opbouw'
  | 'harmonie'
  | 'synthesizer'
  | 'elektronica'
  | 'vrij'
  | 'soundscaping'
  | 'modulair';

/** Where the music is. */
export interface Position {
  /** Sixteenth within the loop. */
  step: number;
  /** Null while only the loop plays. */
  section: string | null;
  /** 0 to 1 within the section. */
  progress: number;
}

export interface Sound {
  preset: Preset;
  patch: Patch;
}

/** Everything you can change. */
export interface State {
  song: Song;
  sounds: Record<PartId, Sound>;
  free: Free;
}

interface Snapshot {
  song: Song;
  sounds?: Record<PartId, Sound>;
  title?: string;
}

const cleanTitle = (title: string) => title.trim().slice(0, 60) || tr('Mijn nummer');

const STORAGE_KEY = 'musictutor.nummer';
const FREE_KEY = 'musictutor.speelveld';
/** The first version stored one loose sound here. */
const OLD_SOUND_KEY = 'musictutor.klank';
const DEFAULT_PRESET: Record<PartId, string> = { bas: 'bas', akkoorden: 'pad', melodie: 'lead' };
const HISTORY = 100;

function read(key: string): Record<string, unknown> | null {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null');
    return typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
}

function loadSound(data: unknown, part: PartId): Sound {
  const { preset: id, patch } = (data ?? {}) as Record<string, unknown>;
  const preset =
    PRESETS.find((p) => p.id === id) ?? PRESETS.find((p) => p.id === DEFAULT_PRESET[part])!;
  return { preset, patch: sanitizePatch(patch, preset.patch) };
}

/** The song, its three sounds, and everything that plays them. */
export class App {
  song: Song;
  title = tr('Mijn nummer');
  sounds: Record<PartId, Sound>;
  private readonly band: Band;
  readonly engines: Record<PartId, SynthEngine>;
  readonly audible: Record<PartId, boolean> = perPart(() => true);
  /** The part you hear when you play, and see in the piano roll and the synthesizer. */
  part: PartId = 'melodie';
  view: ViewId = 'start';
  /** The playground, which stands apart from the song. */
  free: Free;
  /** The keys you hold down yourself. */
  held: number[] = [];
  /** The loop you see and edit under Harmonie. */
  loopIndex = 0;
  /** Drums along with the loop under Harmonie. */
  rhythm = false;
  /** Under Opbouw: stay in the section that is playing. */
  repeatSection = false;
  /** On the pages about sound: only hear the part you are shaping. */
  solo = true;
  readonly looper: Looper;

  private cursor = { section: '', index: 0, step: 0 };
  private opened = '';
  private experiment: Experiment | null = null;
  /** In the playground: stop after one bar. */
  private once = false;
  /** In the playground: the harmony changed, so what still sounds has to stop. */
  private cut = false;
  private freeStack: Free[] = [];
  private freeListeners: (() => void)[] = [];
  private undoStack: Snapshot[] = [];
  private redoStack: Snapshot[] = [];
  private songListeners: (() => void)[] = [];
  private partListeners: (() => void)[] = [];
  private soundListeners: (() => void)[] = [];
  private stepListeners: ((position: Position | null) => void)[] = [];
  private previewed: { part: PartId; notes: number[]; timer: number } | null = null;

  constructor(private onLoopNote: (part: PartId, note: number, on: boolean) => void) {
    const stored = read(STORAGE_KEY);
    this.song = sanitizeSong(stored?.song);
    if (typeof stored?.title === 'string') this.title = cleanTitle(stored.title);
    const sounds = (stored?.sounds ?? {}) as Record<string, unknown>;
    if (!stored) {
      const old = read(OLD_SOUND_KEY);
      const part: PartId =
        old?.preset === 'bas' ? 'bas' : old?.preset === 'pad' ? 'akkoorden' : 'melodie';
      if (old) sounds[part] = old;
    }
    this.sounds = perPart((p) => loadSound(sounds[p], p));
    this.free = sanitizeFree(read(FREE_KEY));

    this.band = new Band(perPart((p) => this.sounds[p].patch));
    this.engines = this.band.engines;

    this.looper = new Looper((time) => this.next(time), {
      on: (part, note, time) => {
        this.engines[part].noteOn(note, VELOCITY, time);
        Tone.getDraw().schedule(() => this.onLoopNote(part, note, true), time);
      },
      off: (part, note, time) => {
        this.engines[part].noteOff(note, time);
        Tone.getDraw().schedule(() => this.onLoopNote(part, note, false), time);
      },
      drum: (drum, loudness, time) => this.band.drums.play(drum, loudness, time),
      stopped: () => {
        for (const part of PARTS) this.engines[part].setOpening(0, 0.05);
        this.stepListeners.forEach((f) => f(null));
      },
    });
    this.looper.setBpm(this.song.bpm);
  }

  /* Playing */

  /** Starts the song at a section, or the loop you are working on. */
  play(section?: string, step = 0) {
    this.stopPreview();
    this.once = false;
    this.cursor = { section: section ?? this.song.sections[0].id, index: 0, step };
    this.opened = '';
    this.looper.start();
  }

  private next(time: number): Moment | null {
    if (this.view === 'vrij') return this.nextInFree();
    return this.view === 'opbouw' ? this.nextInSong(time) : this.nextInLoop();
  }

  private nextInFree(): Moment | null {
    const { cursor } = this;
    if (cursor.step >= STEPS_PER_BAR) {
      if (this.once) return null;
      cursor.step = 0;
      this.setFree(nextBar(this.free, ++cursor.index), false);
    }
    const step = cursor.step++;
    const { cut } = this;
    const { style, rhythm } = this.free;
    this.cut = false;
    return {
      cut,
      audible: (part) => this.isAudible(part),
      notes: [
        // A new chord takes over what still rings, without waiting for the next bar.
        ...(cut ? ringingAt(this.free, step) : []),
        ...(step % COLUMN_STEPS === 0 ? notesAt(this.free, step / COLUMN_STEPS) : []),
      ],
      drums: style && !this.once ? drumsAt(style, rhythm, step) : [],
      late: style ? this.lateness(style, step) : 0,
      show: () => this.stepListeners.forEach((f) => f({ step, section: null, progress: 0 })),
    };
  }

  private nextInLoop(): Moment {
    const step = this.cursor.step % STEPS;
    this.cursor.step = step + 1;
    return {
      audible: (part) => this.isAudible(part),
      notes: this.startingAt(this.loop, step),
      drums:
        this.view === 'harmonie' && this.rhythm
          ? drumsAt(this.song.style, 'vol', step % STEPS_PER_BAR)
          : [],
      late: this.lateness(this.song.style, step),
      show: () => this.stepListeners.forEach((f) => f({ step, section: null, progress: 0 })),
    };
  }

  private nextInSong(time: number): Moment | null {
    const { sections } = this.song;
    const { cursor } = this;
    let index = sections.findIndex((s) => s.id === cursor.section);
    if (index < 0) {
      // The section was removed while it played: go on with what took its place.
      index = cursor.index;
      cursor.step = 0;
    } else if (cursor.step >= sections[index].bars * STEPS_PER_BAR) {
      cursor.step = 0;
      if (!this.repeatSection) index++;
    }
    if (index >= sections.length) return null;
    const section = sections[index];
    const { step } = cursor;
    this.cursor = { section: section.id, index, step: step + 1 };

    const length = section.bars * STEPS_PER_BAR;
    this.openFilters(section, step / length, time);
    const { audible, drums } = sectionStep(section, step, this.song.style);
    return {
      audible,
      notes: this.startingAt(this.song.loops[section.loop], step % STEPS),
      drums,
      late: this.lateness(this.song.style, step),
      show: () =>
        this.stepListeners.forEach((f) =>
          f({ step: step % STEPS, section: section.id, progress: step / length }),
        ),
    };
  }

  /** Swing at one sixteenth, in seconds. */
  private lateness(style: StyleId, step: number) {
    return (swingAt(style, step) * 60) / this.bpm / 4;
  }

  private get bpm() {
    return this.view === 'vrij' ? this.free.bpm : this.song.bpm;
  }

  private startingAt(loop: Loop, step: number) {
    return PARTS.flatMap((part) =>
      notesOf(this.song.key, loop, part)
        .filter((n) => n.start === step)
        .map((note) => ({ part, note })),
    );
  }

  /** Sets the brightness of a section once, also when you change it halfway. */
  private openFilters(section: Section, progress: number, time: number) {
    const wanted = `${section.id} ${section.brightness} ${section.bars}`;
    if (progress > 0 && wanted === this.opened) return;
    this.opened = wanted;
    this.band.openFor(section, this.song.bpm, progress, time);
  }

  /** Switches page, with the sounds and the tempo that belong there. */
  setView(view: ViewId) {
    // The song, the loop, the playground and the soundscape each have their own place in time.
    const own = (v: ViewId) =>
      v === 'harmonie' || v === 'synthesizer' || v === 'elektronica' ? 'loop' : v;
    if (own(view) !== own(this.view)) {
      this.looper.stop();
      this.stopPreview();
    }
    this.view = view;
    this.applySounds();
    this.applyTempo();
  }

  private applySounds() {
    const piano = this.view === 'vrij' && !this.free.ownSounds;
    const experiment = this.view === 'elektronica' ? this.experiment : null;
    for (const part of PARTS) {
      const { patch } = this.sounds[part];
      this.engines[part].setPatch(piano ? PIANO : experiment ? experiment.patch(patch) : patch);
      this.engines[part].setCircuit(experiment?.circuit ?? null);
    }
  }

  /** What the page Elektronica does to your sounds. It only sounds there and is never saved. */
  setExperiment(experiment: Experiment) {
    this.experiment = experiment;
    if (this.view === 'elektronica') this.applySounds();
  }

  private applyTempo() {
    this.looper.setBpm(this.bpm);
  }

  /* The playground */

  setFree(next: Free, remember = true) {
    const previous = this.free;
    if (next === previous) return;
    if (remember) {
      this.freeStack.push(previous);
      if (this.freeStack.length > HISTORY) this.freeStack.shift();
    }
    this.showFree(next);
  }

  private showFree(next: Free) {
    const previous = this.free;
    this.free = next;
    if (next.key !== previous.key || next.chord !== previous.chord) this.cut = true;
    if (this.view === 'vrij') {
      if (next.ownSounds !== previous.ownSounds) this.applySounds();
      this.applyTempo();
    }
    this.freeListeners.forEach((f) => f());
    try {
      localStorage.setItem(FREE_KEY, JSON.stringify(next));
    } catch {
      // The playground works without storage too.
    }
  }

  get canUndoFree() {
    return this.freeStack.length > 0;
  }
  undoFree() {
    const previous = this.freeStack.pop();
    if (previous) this.showFree(previous);
  }

  /**
   * Puts another chord under the tones. While you loop, the beat goes on and the chord
   * takes over in time; otherwise you hear one bar.
   */
  playChord(chord: Chord) {
    if (!sameChord(chord, this.free.chord)) this.setFree({ ...this.free, chord });
    if (this.looper.playing && !this.once) {
      this.cut = true;
      return;
    }
    this.setFree(vary(this.free), false);
    if (this.looper.playing) {
      this.cursor.step = 0;
      this.cut = true;
      return;
    }
    this.play();
    this.once = true;
  }

  /** Starts, or goes on if a chord you pressed is about to stop after its bar. */
  keepPlaying() {
    this.once = false;
    if (!this.looper.playing) this.play();
  }

  setHeld(notes: number[]) {
    this.held = notes;
    this.freeListeners.forEach((f) => f());
  }

  onFree(listener: () => void) {
    this.freeListeners.push(listener);
  }

  /* Listening to changes */

  onSong(listener: () => void) {
    this.songListeners.push(listener);
  }
  onPart(listener: () => void) {
    this.partListeners.push(listener);
  }
  onSound(listener: () => void) {
    this.soundListeners.push(listener);
  }
  onStep(listener: (position: Position | null) => void) {
    this.stepListeners.push(listener);
  }

  get loop() {
    return this.song.loops[this.loopIndex];
  }

  useLoop(index: number) {
    this.loopIndex = index;
    this.songListeners.forEach((f) => f());
  }

  /** Changes the loop you are working on. */
  setLoop(loop: Loop, remember = true) {
    const loops = this.song.loops.map((l, i) => (i === this.loopIndex ? loop : l));
    this.setSong({ ...this.song, loops }, remember);
  }

  get sound() {
    return this.sounds[this.part];
  }
  get engine() {
    return this.engines[this.part];
  }

  /** The pages where you work on the sound of one part. */
  get onSoundPage() {
    return this.view === 'synthesizer' || this.view === 'elektronica';
  }

  isAudible(part: PartId) {
    return this.onSoundPage && this.solo ? part === this.part : this.audible[part];
  }

  setPart(part: PartId) {
    this.part = part;
    this.partListeners.forEach((f) => f());
  }

  setSound(sound: Sound) {
    this.sounds = { ...this.sounds, [this.part]: sound };
    this.engine.setPatch(sound.patch);
    this.soundListeners.forEach((f) => f());
    this.save();
  }

  /** Song, sounds and playground together, as they are now. */
  get state() {
    return { song: this.song, sounds: this.sounds, free: this.free };
  }

  /** Replaces everything in one step that undo can take back. */
  setState({ song, sounds, free }: State) {
    this.setFree(free);
    const changed = PARTS.some((p) => sounds[p] !== this.sounds[p]);
    if (!changed && song === this.song) return;
    this.remember(this.song, changed ? this.sounds : undefined);
    // Song first and quietly, so listeners never see half of the change.
    this.song = song;
    this.loopIndex = Math.min(this.loopIndex, song.loops.length - 1);
    if (changed) this.replaceSounds(sounds);
    this.show(song);
  }

  /** `remember` is off for the steps in between while you drag. */
  setSong(next: Song, remember = true) {
    if (next === this.song) return;
    if (remember) this.remember(this.song);
    this.show(next);
  }

  /** Makes `before` the point that undo returns to. */
  remember(before: Song, sounds?: Record<PartId, Sound>) {
    this.undoStack.push({ song: before, sounds, title: sounds && this.title });
    if (this.undoStack.length > HISTORY) this.undoStack.shift();
    this.redoStack = [];
  }

  get canUndo() {
    return this.undoStack.length > 0;
  }
  get canRedo() {
    return this.redoStack.length > 0;
  }
  undo() {
    this.travel(this.undoStack, this.redoStack);
  }
  redo() {
    this.travel(this.redoStack, this.undoStack);
  }

  /** Lets you hear a change, unless the loop is already playing it. */
  preview(part: PartId, notes: number[], milliseconds = 260) {
    this.stopPreview();
    if (this.looper.playing) return;
    for (const n of notes) this.engines[part].noteOn(n, 0.8);
    const timer = window.setTimeout(() => this.stopPreview(), milliseconds);
    this.previewed = { part, notes, timer };
  }

  previewChord(bar: number) {
    this.preview('akkoorden', voiceChords(this.song.key, this.loop.chords)[bar], 1100);
  }

  stopPreview() {
    if (!this.previewed) return;
    const { part, notes, timer } = this.previewed;
    clearTimeout(timer);
    for (const n of notes) this.engines[part].noteOff(n);
    this.previewed = null;
  }

  private travel(from: Snapshot[], to: Snapshot[]) {
    const snapshot = from.pop();
    if (!snapshot) return;
    // Sounds only travel along when a file, a lesson or a tip replaced them.
    const { sounds, title } = snapshot;
    to.push({ song: this.song, sounds: sounds && this.sounds, title: sounds && this.title });
    if (sounds) {
      this.title = title ?? this.title;
      this.replaceSounds(sounds);
    }
    this.show(snapshot.song);
  }

  private replaceSounds(sounds: Record<PartId, Sound>) {
    this.sounds = sounds;
    this.applySounds();
    this.partListeners.forEach((f) => f());
  }

  private show(song: Song) {
    this.song = song;
    // Undo can take away the loop you were looking at.
    this.loopIndex = Math.min(this.loopIndex, song.loops.length - 1);
    this.applyTempo();
    this.songListeners.forEach((f) => f());
    this.save();
  }

  /* Files */

  setTitle(title: string) {
    this.title = cleanTitle(title);
    this.save();
  }

  toFile() {
    const sounds = perPart((p) => ({
      preset: this.sounds[p].preset.id,
      patch: this.sounds[p].patch,
    }));
    return { app: 'musictutor', title: this.title, song: this.song, sounds };
  }

  /** Replaces the song by one from a file. Returns false when it is not a song. */
  openFile(data: unknown): boolean {
    const file = data as Partial<ReturnType<App['toFile']>> | null;
    if (typeof file !== 'object' || file?.app !== 'musictutor' || !Array.isArray(file.song?.loops))
      return false;
    this.looper.stop();
    this.stopPreview();
    this.remember(this.song, this.sounds);
    this.title = cleanTitle(String(file.title ?? ''));
    const stored = file.sounds as Record<string, unknown> | undefined;
    this.replaceSounds(perPart((p) => loadSound(stored?.[p], p)));
    this.loopIndex = 0;
    this.show(sanitizeSong(file.song));
    return true;
  }

  private save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.toFile()));
    } catch {
      // Private windows can refuse storage; the app works without it.
    }
  }
}
