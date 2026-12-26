import { type Section, sectionName, sectionStep } from './arrange';
import { STEPS_PER_BAR } from './phrases';
import { type Drum, swingAt } from './rhythms';
import { type Note, PARTS, type PartId, STEPS, type Song, notesOf } from './song';

/** The whole song written out, with times in sixteenths from the start. */
export interface Score {
  parts: Record<PartId, Note[]>;
  drums: { drum: Drum; loudness: number; start: number }[];
  sections: { name: string; start: number; section: Section }[];
  length: number;
}

/** Follows the same rules as the looper, so an export sounds like the app. */
export function scoreOf(song: Song): Score {
  const parts: Score['parts'] = { bas: [], akkoorden: [], melodie: [] };
  const score: Score = { parts, drums: [], sections: [], length: 0 };
  let sounding: { part: PartId; note: Note }[] = [];
  const end = (s: { note: Note }, at: number) =>
    (s.note.length = Math.min(s.note.length, at - s.note.start));

  // Work out each loop once; the notes come back many times.
  const loops = song.loops.map((loop) =>
    PARTS.flatMap((part) => notesOf(song.key, loop, part).map((note) => ({ part, note }))),
  );

  song.sections.forEach((section, i) => {
    score.sections.push({ name: sectionName(song.sections, i), start: score.length, section });
    for (let step = 0; step < section.bars * STEPS_PER_BAR; step++) {
      const at = score.length + step;
      const { audible, drums } = sectionStep(section, step, song.style);
      sounding = sounding.filter((s) => {
        if (audible(s.part) && s.note.start + s.note.length > at) return true;
        end(s, at);
        return false;
      });
      for (const { part, note } of loops[section.loop]) {
        if (note.start !== step % STEPS || !audible(part)) continue;
        sounding = sounding.filter((s) => {
          if (s.part !== part || s.note.note !== note.note) return true;
          end(s, at);
          return false;
        });
        const written = { ...note, start: at };
        // Two equal notes at the same moment are one note.
        parts[part] = parts[part].filter(
          (n) => n.start !== at || n.note !== note.note || n.length > 0,
        );
        parts[part].push(written);
        sounding.push({ part, note: written });
      }
      for (const [drum, loudness] of drums) score.drums.push({ drum, loudness, start: at });
    }
    score.length += section.bars * STEPS_PER_BAR;
  });
  for (const s of sounding) end(s, score.length);

  // Swing moves everything on a step by the same amount, so nothing changes places.
  const swung = (step: number) => step + swingAt(song.style, step);
  for (const list of Object.values(parts))
    for (const n of list) {
      const stop = swung(n.start + n.length);
      n.start = swung(n.start);
      n.length = stop - n.start;
    }
  for (const d of score.drums) d.start = swung(d.start);
  return score;
}
