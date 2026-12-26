import * as Tone from 'tone';
import { type Brightness, type Section, seconds } from './arrange';
import { DrumPlayer } from './drums';
import { SynthEngine } from './engine';
import type { Patch } from './patch';
import { PARTS, type PartId } from './song';

const VOICES: Record<PartId, number> = { bas: 4, akkoorden: 8, melodie: 6 };
/** Octaves the filters move, from the start to the end of a section. */
const OPENING: Record<Brightness, [number, number]> = {
  donker: [-1.4, -1.4],
  normaal: [0, 0],
  helder: [0.9, 0.9],
  oplopend: [-2.2, 0.6],
};
/** How hard the song plays its notes. */
export const VELOCITY = 0.8;

export const perPart = <T>(make: (part: PartId) => T) =>
  Object.fromEntries(PARTS.map((p) => [p, make(p)])) as Record<PartId, T>;

/** Everything shares one limiter, with room for all parts together. */
export function createBus(): Tone.Gain {
  const bus = new Tone.Gain(0.75);
  bus.chain(new Tone.Limiter(-1), Tone.getDestination());
  return bus;
}

export const createEngine = (part: PartId, patch: Patch, output: Tone.InputNode) =>
  new SynthEngine(patch, VOICES[part], output);

/** Gives a synthesizer the brightness of a section, from `progress` (0 to 1) onwards. */
export function openFor(
  engine: SynthEngine,
  section: Section,
  bpm: number,
  progress: number,
  time: number,
) {
  const [from, to] = OPENING[section.brightness];
  engine.setOpening(from + (to - from) * progress, 0.03, time);
  const rest = seconds(section.bars, bpm) * (1 - progress);
  if (from !== to) engine.setOpening(to, rest, time + 0.04);
}

/** Three synthesizers and a drum kit. */
export class Band {
  readonly engines: Record<PartId, SynthEngine>;
  readonly drums: DrumPlayer;

  constructor(patches: Record<PartId, Patch>) {
    const bus = createBus();
    this.engines = perPart((p) => createEngine(p, patches[p], bus));
    this.drums = new DrumPlayer(bus);
  }

  openFor(section: Section, bpm: number, progress: number, time: number) {
    for (const part of PARTS) openFor(this.engines[part], section, bpm, progress, time);
  }
}
