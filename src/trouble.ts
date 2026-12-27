import type { State, ViewId } from './app';
import { type Section, energy, insertAfter, makeSection, update } from './arrange';
import { chordTones, closest, plain, roleOf } from './harmony';
import { firstChorus } from './lessons';
import type { Patch } from './patch';
import { MAX_LOOPS, type Loop, type PartId, type Song, barOf, changeChord, contrast } from './song';
import { tr } from './i18n';

export interface Remedy {
  view: ViewId;
  /** What it does and why that helps. */
  text: string;
  /** Null when the song already does this, or has nothing to apply it to. */
  apply: (state: State) => State | null;
}

export interface Trouble {
  id: string;
  title: string;
  /** Section to listen to while comparing. */
  listen: (song: Song) => Section | undefined;
  /** One idea from each part of the app. */
  remedies: Remedy[];
}

const withSections = (state: State, sections: Section[]): State => ({
  ...state,
  song: { ...state.song, sections },
});
const change = (state: State, id: string, changes: Partial<Section>) =>
  withSections(state, update(state.song.sections, id, changes));
const withLoop = (state: State, index: number, loop: Loop): State => ({
  ...state,
  song: { ...state.song, loops: state.song.loops.map((l, i) => (i === index ? loop : l)) },
});
const withPatch = (state: State, part: PartId, changes: Partial<Patch>): State => {
  const sound = state.sounds[part];
  return {
    ...state,
    sounds: { ...state.sounds, [part]: { ...sound, patch: { ...sound.patch, ...changes } } },
  };
};
const layersOn = (s: Section) => Object.values(s.layers).filter(Boolean).length;

const chorusAt = (song: Song) => {
  const i = firstChorus(song.sections);
  return i < 1 ? null : { chorus: song.sections[i], before: song.sections[i - 1] };
};
const verse = (song: Song) => song.sections.find((s) => s.kind === 'vers');
/** The loop you hear most, and so the first to get dull. */
function mainLoop(song: Song): number {
  const bars = song.loops.map((_, i) =>
    song.sections.reduce((n, s) => n + (s.loop === i ? s.bars : 0), 0),
  );
  return bars.indexOf(Math.max(...bars));
}

export const TROUBLES: Trouble[] = [
  {
    id: 'refrein',
    title: tr('Het refrein klinkt niet groter'),
    listen: (song) => chorusAt(song)?.before,
    remedies: [
      {
        view: 'opbouw',
        text: tr('Laat bas en ritme weg in de laatste maat voor het refrein. Na dat gat komt het harder binnen.'),
        apply: (state) => {
          const found = chorusAt(state.song);
          if (!found || found.before.ending === 'dun') return null;
          return change(state, found.before.id, { ending: 'dun' });
        },
      },
      {
        view: 'harmonie',
        text: tr('Geef het refrein eigen akkoorden die weg van huis beginnen. Het voelt dan als een nieuwe plek.'),
        apply: (state) => {
          const { song } = state;
          const found = chorusAt(song);
          if (!found) return null;
          const loop = song.loops[found.chorus.loop];
          const shared = song.sections.some(
            (s) => s.kind !== 'refrein' && s.loop === found.chorus.loop,
          );
          if (roleOf(song.key, loop.chords[0]) !== 'home') return null;
          if (!shared)
            return withLoop(
              state,
              found.chorus.loop,
              changeChord(song.key, loop, 0, plain(song.key.mode === 'minor' ? 5 : 3)),
            );
          if (song.loops.length >= MAX_LOOPS) return null;
          const fresh = song.loops.length;
          return {
            ...state,
            song: {
              ...song,
              loops: [...song.loops, contrast(song.key, loop)],
              sections: song.sections.map((s) =>
                s.kind === 'refrein' ? { ...s, loop: fresh } : s,
              ),
            },
          };
        },
      },
      {
        view: 'synthesizer',
        text: tr('Zet het filter verder open in het refrein en iets dichter in het deel ervoor. Helder klinkt groter.'),
        apply: (state) => {
          const found = chorusAt(state.song);
          if (!found) return null;
          const { chorus, before } = found;
          if (chorus.brightness === 'helder' && before.brightness === 'donker') return null;
          const sections = state.song.sections.map((s) =>
            s.kind === 'refrein' ? { ...s, brightness: 'helder' as const } : s,
          );
          return withSections(state, update(sections, before.id, { brightness: 'donker' }));
        },
      },
    ],
  },
  {
    id: 'loop',
    title: tr('Het blijft een loop, geen nummer'),
    listen: (song) => song.sections[0],
    remedies: [
      {
        view: 'opbouw',
        text: tr('Zet een break voor het laatste refrein. Even bijna niets, en het refrein is weer nieuw.'),
        apply: (state) => {
          const { sections, loops } = state.song;
          const last = sections.map((s) => s.kind).lastIndexOf('refrein');
          if (last < 1 || sections[last - 1].kind === 'break') return null;
          const rest = makeSection('break', { loop: Math.min(1, loops.length - 1) });
          return withSections(state, insertAfter(sections, last - 1, rest));
        },
      },
      {
        view: 'harmonie',
        text: tr('Laat de laatste maat van je meest gebruikte loop eindigen op spanning. Dan trekt hij naar wat volgt.'),
        apply: (state) => {
          const { song } = state;
          const i = mainLoop(song);
          const loop = song.loops[i];
          if (roleOf(song.key, loop.chords[3]) === 'tension') return null;
          const five = plain(4, song.key.mode === 'minor');
          return withLoop(state, i, changeChord(song.key, loop, 3, five));
        },
      },
      {
        view: 'synthesizer',
        text: tr('Laat een trage LFO het filter van de akkoorden bewegen. Geen twee herhalingen klinken dan gelijk.'),
        apply: (state) => {
          const { patch } = state.sounds.akkoorden;
          if (patch.lfoTarget === 'filter' && patch.lfoDepth >= 0.3 && patch.lfoRate <= 0.3)
            return null;
          return withPatch(state, 'akkoorden', {
            lfoTarget: 'filter',
            lfoWave: 'sine',
            lfoRate: 0.13,
            lfoDepth: 0.4,
          });
        },
      },
    ],
  },
  {
    id: 'saai',
    title: tr('De akkoorden klinken saai'),
    listen: (song) => song.sections.find((s) => s.layers.akkoorden),
    remedies: [
      {
        view: 'opbouw',
        text: tr('Laat de akkoorden weg in het eerste vers. Als ze terugkomen, hoor je ze weer.'),
        apply: (state) => {
          const first = verse(state.song);
          if (!first?.layers.akkoorden || layersOn(first) < 2) return null;
          return change(state, first.id, { layers: { ...first.layers, akkoorden: false } });
        },
      },
      {
        view: 'harmonie',
        text: tr('Maak van de drieklanken septiemakkoorden. Eén extra noot per akkoord maakt ze rijker.'),
        apply: (state) => {
          const { song } = state;
          if (song.loops.every((l) => l.chords.every((c) => c.kind !== 'triad'))) return null;
          const loops = song.loops.map((loop) => ({
            ...loop,
            chords: loop.chords.map((c) =>
              c.kind === 'triad' ? { ...c, kind: 'seventh' as const } : c,
            ),
          }));
          return { ...state, song: { ...song, loops } };
        },
      },
      {
        view: 'synthesizer',
        text: tr('Laat twee golven langs elkaar zweven door de tweede iets anders te stemmen. Dat maakt de klank breder.'),
        apply: (state) => {
          const { patch } = state.sounds.akkoorden;
          if (patch.osc2Level >= 0.5 && Math.abs(patch.osc2Fine) >= 14) return null;
          return withPatch(state, 'akkoorden', {
            osc2Level: Math.max(0.65, patch.osc2Level),
            osc2Fine: 16,
          });
        },
      },
    ],
  },
  {
    id: 'melodie',
    title: tr('De melodie past er niet bij'),
    listen: (song) => song.sections.find((s) => s.layers.melodie),
    remedies: [
      {
        view: 'opbouw',
        text: tr('Laat het eerste vers zonder akkoorden. De melodie krijgt dan de ruimte.'),
        apply: (state) => {
          const first = verse(state.song);
          if (!first?.layers.melodie || !first.layers.akkoorden) return null;
          return change(state, first.id, { layers: { ...first.layers, akkoorden: false } });
        },
      },
      {
        view: 'harmonie',
        text: tr('Schuif lange noten en noten op zware tellen naar de dichtstbijzijnde akkoordnoot. De rest blijft staan.'),
        apply: (state) => {
          const { song } = state;
          let moved = false;
          const loops = song.loops.map((loop) => ({
            ...loop,
            melodie: loop.melodie.map((n) => {
              if (n.start % 8 !== 0 && n.length < 4) return n;
              const note = closest(n.note, chordTones(song.key, loop.chords[barOf(n.start)]));
              if (note === n.note) return n;
              moved = true;
              return { ...n, note };
            }),
          }));
          return moved ? { ...state, song: { ...song, loops } } : null;
        },
      },
      {
        view: 'synthesizer',
        text: tr('Maak de melodie helderder en de akkoorden iets doffer. Ze zitten elkaar dan minder in de weg.'),
        apply: (state) => {
          const [lead, chords] = [state.sounds.melodie.patch, state.sounds.akkoorden.patch];
          if (lead.cutoff >= chords.cutoff * 6) return null;
          const next = withPatch(state, 'melodie', { cutoff: Math.min(16000, lead.cutoff * 1.6) });
          return withPatch(next, 'akkoorden', { cutoff: Math.max(200, chords.cutoff * 0.65) });
        },
      },
    ],
  },
  {
    id: 'modder',
    title: tr('Het klinkt vol en modderig'),
    listen: (song) => [...song.sections].sort((a, b) => energy(b) - energy(a))[0],
    remedies: [
      {
        view: 'opbouw',
        text: tr('Haal de bas uit het tweede vers, of uit het eerste als er maar één is. Niet alles hoeft altijd mee te doen.'),
        apply: (state) => {
          const verses = state.song.sections.filter((s) => s.kind === 'vers');
          const target = verses[1] ?? verses[0];
          if (!target?.layers.bas || layersOn(target) < 2) return null;
          return change(state, target.id, { layers: { ...target.layers, bas: false } });
        },
      },
      {
        view: 'harmonie',
        text: tr('Maak de basnoten korter. De stilte ertussen geeft lucht in het laag.'),
        apply: (state) => {
          const { song } = state;
          const loops = song.loops.map((loop) => ({
            ...loop,
            bas: loop.bas.map((n) =>
              n.length > 1 ? { ...n, length: Math.ceil(n.length / 2) } : n,
            ),
          }));
          const shorter = song.loops.some((l) => l.bas.some((n) => n.length > 1));
          return shorter ? { ...state, song: { ...song, loops } } : null;
        },
      },
      {
        view: 'synthesizer',
        text: tr('Laat de akkoorden sneller uitsterven en zet ze wat zachter. Dan stapelen ze niet op elkaar.'),
        apply: (state) => {
          const { patch } = state.sounds.akkoorden;
          if (patch.ampRelease <= 0.25) return null;
          return withPatch(state, 'akkoorden', {
            ampRelease: Math.max(0.2, patch.ampRelease * 0.3),
            volume: patch.volume * 0.85,
          });
        },
      },
    ],
  },
];
