import * as Tone from 'tone';
import { VELOCITY, createBus, createEngine, openFor } from './band';
import { recordDrum } from './drums';
import { SAMPLE_RATE, renderOffline } from './offline';
import type { Patch } from './patch';
import type { Score } from './score';
import { PARTS, type PartId } from './song';
import { wavFile } from './wav';

/** Silence before the first note, so its attack is complete. */
const LEAD_IN = 0.05;
/** Lets the last notes fade out. */
const TAIL = 3;

type Clock = (steps: number) => number;

function renderPart(part: PartId, score: Score, patch: Patch, bpm: number, at: Clock) {
  const build = () => {
    const engine = createEngine(part, patch, Tone.getDestination());
    for (const { section, start } of score.sections) openFor(engine, section, bpm, 0, at(start));
    // In order of time, with note ends first, because the voices are handed out in order.
    const events = score.parts[part].flatMap((n) => [
      { time: n.start, on: true, note: n.note },
      { time: n.start + n.length, on: false, note: n.note },
    ]);
    events.sort((a, b) => a.time - b.time || Number(a.on) - Number(b.on));
    for (const e of events) {
      if (e.on) engine.noteOn(e.note, VELOCITY, at(e.time));
      else engine.noteOff(e.note, at(e.time));
    }
  };
  return renderOffline(build, at(score.length) + TAIL, 1);
}

/**
 * Records every drum once and copies it to each hit. Playing a thousand separate
 * hits would keep the browser busy far longer.
 */
async function renderDrums(score: Score, at: Clock): Promise<Float32Array[]> {
  const length = Math.ceil((at(score.length) + TAIL) * SAMPLE_RATE);
  const track = [new Float32Array(length), new Float32Array(length)];
  const drums = [...new Set(score.drums.map((d) => d.drum))];
  const samples = new Map(
    await Promise.all(drums.map(async (d) => [d, await recordDrum(d)] as const)),
  );
  for (const hit of score.drums) {
    const offset = Math.round(at(hit.start) * SAMPLE_RATE);
    samples.get(hit.drum)!.forEach((data, c) => {
      for (let i = 0; i < data.length; i++) track[c][offset + i] += data[i] * hit.loudness;
    });
  }
  return track;
}

/** Plays the song inside the computer into a WAV file. */
export async function renderSong(
  score: Score,
  bpm: number,
  patches: Record<PartId, Patch>,
): Promise<Uint8Array<ArrayBuffer>> {
  const at: Clock = (steps) => LEAD_IN + (steps * 60) / bpm / 4;
  const tracks = await Promise.all([
    ...PARTS.filter((part) => score.parts[part].length).map((part) =>
      renderPart(part, score, patches[part], bpm, at),
    ),
    renderDrums(score, at),
  ]);
  const mix = () => {
    const bus = createBus();
    for (const track of tracks)
      new Tone.ToneBufferSource(Tone.ToneAudioBuffer.fromArray(track)).connect(bus).start(0);
  };
  return wavFile(await renderOffline(mix, at(score.length) + TAIL, 2), SAMPLE_RATE);
}
