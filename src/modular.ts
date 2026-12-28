/** The state of the page Modulair: steps, notes, knobs and cables. No sound here. */
import { low, tr } from './i18n';
import {
  CHANNELS,
  MODULES,
  MODULE_IDS,
  type ModuleId,
  PORTS,
  type NoteRow,
  SCALE,
  SECOND_TRACK,
  SYNTH_2,
  givesNotes,
  octaveUp,
  type Port,
  TRACKS,
  isWave,
  portOf,
} from './modular-modules';
import { START } from './modular-examples';
import type { Wave } from './patch';
import { readValues, record } from './scape-knobs';

export const STEPS = 16;
export const BPM = { min: 50, max: 180 };
/** Volts at the top of an envelope, and at both ends of an LFO. */
export const FULL = 5;
/** The note at 0 volts: a low C. */
export const ZERO_VOLTS = 36;

export { SCALE };
export const voltsOf = (degree: number) => SCALE[degree] / 12;

export interface Cable {
  from: string;
  to: string;
}

export interface Rig {
  bpm: number;
  /** For each track, which steps give a tick. */
  tracks: boolean[][];
  /** For each step, a place in SCALE. */
  notes: number[];
  /** The same for the second row. */
  notes2: number[];
  knobs: Record<ModuleId, Record<string, number>>;
  waves: Partial<Record<ModuleId, Wave>>;
  cables: Cable[];
  /** For each mixer channel. */
  mute: boolean[];
  solo: boolean[];
  /** For each track of the sequencer. */
  trackMute: boolean[];
  trackSolo: boolean[];
}

/* Cables */

export type Refusal = 'zelfde-kant' | 'andere-soort' | 'rondje';

/** The cable between two sockets, whichever you took first, or why it does not fit. */
export function cableBetween(a: Port, b: Port): Cable | Refusal {
  if (a.side === b.side) return 'zelfde-kant';
  if (a.kind !== b.kind) return 'andere-soort';
  const [from, to] = a.side === 'uit' ? [a, b] : [b, a];
  return { from: from.id, to: to.id };
}

export const sameCable = (a: Cable, b: Cable) => a.from === b.from && a.to === b.to;
export const cableInto = (rig: Rig, to: string) => rig.cables.find((c) => c.to === to);
const inUse = (rig: Rig, from: string) => rig.cables.some((c) => c.from === from);
/** Which of the tracks a tick comes from. */
export const trackOf = (cable: Cable) => TRACKS.findIndex((n) => cable.from === `seq.${n}`);

export const unplug = (rig: Rig, cable: Cable): Rig => ({
  ...rig,
  cables: rig.cables.filter((c) => !sameCable(c, cable)),
});

/** Whether sound from one module comes past the other. */
function flowsTo(rig: Rig, from: ModuleId, to: ModuleId): boolean {
  if (from === to) return true;
  return rig.cables.some((c) => {
    const out = portOf(c.from)!;
    return out.module === from && out.kind === 'geluid' && flowsTo(rig, portOf(c.to)!.module, to);
  });
}

/** Puts a cable in. An input holds one cable, so the old one comes out. */
export function plug(rig: Rig, a: string, b: string): Rig | Refusal {
  const [one, two] = [portOf(a), portOf(b)];
  if (!one || !two) return 'zelfde-kant';
  const cable = cableBetween(one, two);
  if (typeof cable === 'string') return cable;
  if (rig.cables.some((c) => sameCable(c, cable))) return rig;
  const rest = { ...rig, cables: rig.cables.filter((c) => c.to !== cable.to) };
  const [from, to] = [portOf(cable.from)!, portOf(cable.to)!];
  // The browser falls silent when sound runs in a circle.
  if (from.kind === 'geluid' && flowsTo(rest, to.module, from.module)) return 'rondje';
  return { ...rest, cables: [...rest.cables, cable] };
}

/** The names of the modules that a socket is connected to. */
export const connectedTo = (rig: Rig, id: string): string[] =>
  rig.cables
    .filter((c) => c.from === id || c.to === id)
    .map((c) => MODULES[portOf(c.from === id ? c.to : c.from)!.module].name);

/* The second synth */

const isSecond = (id: string) => SYNTH_2.includes(portOf(id)!.module);
const SECOND_CABLES: Cable[] = [
  { from: 'osc2.uit', to: 'filter2.in' },
  { from: 'filter2.uit', to: 'vca2.in' },
  { from: 'env2.uit', to: 'vca2.stuur' },
  { from: 'env2.uit', to: 'filter2.stuur' },
];

const partsOf = (rig: Rig) => Object.fromEntries(SYNTH_2.map((m) => [m, rig.knobs[m]]));

/** Puts the second synth in a rig: the one from another rig as you left it, or a new one. */
export function withSecondSynth(rig: Rig, from?: Rig): Rig {
  const rest = rig.cables.filter((c) => !isSecond(c.from) && !isSecond(c.to));
  const channel = CHANNELS.find((n) => !rest.some((c) => c.to === `mix.${n}`));
  /** Its own track, unless something else is on it. */
  const isFree = (n: number) => !rest.some((c) => c.from === `seq.${n}`);
  const track = [SECOND_TRACK, ...TRACKS].find(isFree) ?? SECOND_TRACK;
  // Both synths can share a row.
  const row = from && cableInto(from, 'osc2.toon')?.from;
  const played = [
    { from: `seq.${track}`, to: 'env2.tik' },
    { from: row && givesNotes(row) ? row : 'seq.toon2', to: 'osc2.toon' },
  ];
  if (!from) {
    const out = channel ? [{ from: 'vca2.uit', to: `mix.${channel}` }] : [];
    return { ...rig, cables: [...rest, ...played, ...SECOND_CABLES, ...out] };
  }
  const own = from.cables.filter((c) => isSecond(c.from) && isSecond(c.to));
  // Without any cable it is not yours yet, so it gets them all.
  if (!own.length) return withSecondSynth({ ...rig, knobs: { ...rig.knobs, ...partsOf(from) } });
  const old = from.cables.find((c) => isSecond(c.from) && portOf(c.to)!.module === 'mix');
  const isHeard = old && channel;
  return {
    ...rig,
    cables: [
      ...rest,
      // Another track or a drum belonged to the old rig.
      ...played.filter((p) => cableInto(from, p.to)?.from.startsWith('seq.')),
      ...own,
      ...(isHeard ? [{ from: old.from, to: `mix.${channel}` }] : []),
    ],
    knobs: {
      ...rig.knobs,
      ...partsOf(from),
      mix: isHeard
        ? { ...rig.knobs.mix, [`kanaal${channel}`]: from.knobs.mix[old.to.replace('mix.', 'kanaal')] }
        : rig.knobs.mix,
    },
    waves: { ...rig.waves, osc2: from.waves.osc2, lfo2: from.waves.lfo2 },
  };
}

/* The mixer */

const inChannel = (rig: Rig, channel: number) => !!cableInto(rig, `mix.${CHANNELS[channel]}`);

/** Solo wins from mute, but solo where nothing is connected silences nobody. */
const passes = (mute: boolean[], solo: boolean[], isUsed: (i: number) => boolean, i: number) =>
  solo.some((on, other) => on && isUsed(other)) ? solo[i] : !mute[i];

/** Whether you hear this mixer channel. */
export const isAudible = (rig: Rig, channel: number) =>
  passes(rig.mute, rig.solo, (i) => inChannel(rig, i), channel);
/** Whether this track of the sequencer gives ticks. */
export const isTicking = (rig: Rig, track: number) =>
  passes(rig.trackMute, rig.trackSolo, (i) => inUse(rig, `seq.${TRACKS[i]}`), track);

export type Switch = 'mute' | 'solo' | 'trackMute' | 'trackSolo';
export const flip = (rig: Rig, what: Switch, index: number): Rig => ({
  ...rig,
  [what]: swap(rig[what], index, !rig[what][index]),
});

/* Help with finding out why you hear nothing */

const DRUMS = ['kick', 'snare', 'hihat', 'bel'] as const;

/** What keeps sound from coming through, the most important first. */
export function troubles(rig: Rig): string[] {
  const { cables } = rig;
  // The second synth is ready to play, so what you miss is in the rest.
  const rest = cables.filter((c) => !isSecond(c.from) && !isSecond(c.to));
  if (!rest.length)
    return [
      tr('Er zit nog geen kabel in. Verbind Spoor 1 met Trigger van de kick, en Uit van de kick met de mixer.'),
    ];
  if (!rest.some((c) => portOf(c.to)!.module === 'mix'))
    return [
      tr('Er komt niets aan bij de mixer. Verbind Uit van een instrument met een van de kanalen.'),
    ];

  const found: string[] = [];
  if (!CHANNELS.some((_, i) => inChannel(rig, i) && isAudible(rig, i)))
    found.push(tr('Alles staat op Mute. Zet Mute bij een kanaal uit om weer iets te horen.'));
  const played = TRACKS.flatMap((n, i) => (inUse(rig, `seq.${n}`) ? [i] : []));
  if (played.length && !played.some((i) => isTicking(rig, i)))
    found.push(tr('Alle sporen staan op Mute. Zet Mute bij een spoor uit, dan start de sequencer weer iets.'));
  const reaches = (m: ModuleId) => flowsTo(rig, m, 'mix');
  const used = (m: ModuleId) =>
    MODULES[m].ports.some((p) => cables.some((c) => c.from === p.id || c.to === p.id));
  const checkTicks = (m: ModuleId) => {
    const name = m === 'env2' ? 'Synth 2' : MODULES[m].name;
    const cable = cableInto(rig, `${m}.tik`);
    if (!cable) found.push(tr('{0} krijgt geen trigger. Verbind Trigger met een spoor van de sequencer.', name));
    // The second synth is there for you to play, also when its track is empty.
    else if (m !== 'env2' && !rig.tracks[trackOf(cable)].some(Boolean))
      found.push(
        tr('{0} wacht op {1}, maar daar staat geen stap aan.', name, low(portOf(cable.from)!.label)),
      );
  };

  const checkSynth = (n: '' | '2') => {
    const tell = (text: string) => found.push(n ? `Synth 2: ${text}` : text);
    if (cableInto(rig, `vca${n}.in`) || inUse(rig, `vca${n}.uit`)) {
      if (!reaches(`vca${n}`)) tell(tr('{0} is niet verbonden met de mixer.', 'VCA'));
      else if (!cableInto(rig, `vca${n}.in`))
        tell(tr('De VCA krijgt geen geluid. Verbind In met de oscillator of het filter.'));
      else if (!cableInto(rig, `vca${n}.stuur`) && rig.knobs[`vca${n}` as const].open < 0.02)
        tell(tr('De VCA is dicht. Verbind Sturing met de envelope, of draai Open omhoog.'));
    }
    if (inUse(rig, `filter${n}.uit`) && !cableInto(rig, `filter${n}.in`))
      tell(tr('Het filter krijgt geen geluid. Verbind In met de oscillator.'));
    if (inUse(rig, `env${n}.uit`)) checkTicks(`env${n}`);
    // One long tone is no surprise, nor when the pitch steers something else.
    if (
      reaches(`osc${n}`) &&
      cableInto(rig, `vca${n}.stuur`) &&
      !cableInto(rig, `osc${n}.toon`) &&
      !rig.cables.some((c) => givesNotes(c.from) && isSecond(c.to) === !!n)
    )
      tell(tr('De oscillator speelt steeds dezelfde noot. Verbind Toon met Toonhoogte van de sequencer.'));
  };

  for (const m of DRUMS) {
    if (!used(m)) continue;
    if (!reaches(m)) found.push(tr('{0} is niet verbonden met de mixer.', MODULES[m].name));
    else checkTicks(m);
  }
  checkSynth('');
  checkSynth('2');
  return found;
}

/* Changes */

const swap = <T>(list: T[], index: number, value: T) =>
  list.map((old, i) => (i === index ? value : old));

export const setStep = (rig: Rig, track: number, step: number, on: boolean): Rig =>
  rig.tracks[track][step] === on
    ? rig
    : { ...rig, tracks: swap(rig.tracks, track, swap(rig.tracks[track], step, on)) };

export const setNote = (rig: Rig, step: number, degree: number, row: NoteRow = 'notes'): Rig => {
  const next = Math.min(SCALE.length - 1, Math.max(0, Math.round(degree)));
  return rig[row][step] === next ? rig : { ...rig, [row]: swap(rig[row], step, next) };
};

export const setKnob = (rig: Rig, module: ModuleId, key: string, value: number): Rig => ({
  ...rig,
  knobs: { ...rig.knobs, [module]: { ...rig.knobs[module], [key]: value } },
});

export const clearSteps = (rig: Rig): Rig => ({
  ...rig,
  tracks: rig.tracks.map((t) => t.map(() => false)),
});

/** How likely a tick is on the beat, halfway, and in between, for each track. */
const CHANCES = [
  [0.85, 0.15, 0.08],
  [0.35, 0.12, 0.12],
  [0.8, 0.75, 0.25],
  [0.6, 0.45, 0.35],
  [0.4, 0.25, 0.1],
];

/** New steps and notes. Cables and knobs stay, so you hear what they do. */
export function rollSteps(rig: Rig, random = Math.random): Rig {
  const tracks = CHANCES.map((chances) =>
    Array.from({ length: STEPS }, (_, i) => {
      const place = i % 4 === 0 ? 0 : i % 2 === 0 ? 1 : 2;
      return random() < chances[place];
    }),
  );
  // Only a tick for something with a pitch brings a new note.
  const started = (sockets: string[]) =>
    sockets.flatMap((to) => {
      const cable = cableInto(rig, to);
      return cable ? [tracks[trackOf(cable)]] : [];
    });
  const pick = () => Math.floor(random() * SCALE.length * 0.75);
  const melody = (melodic: boolean[][]) => {
    let note = pick();
    return Array.from({ length: STEPS }, (_, i) => {
      if (i && (!melodic.length || melodic.some((t) => t[i]))) note = pick();
      return note;
    });
  };
  const notes = melody(started(['env.tik', 'bel.tik']));
  return { ...rig, tracks, notes, notes2: melody(started(['env2.tik'])) };
}

/* Storage */

const list = (data: unknown): unknown[] => (Array.isArray(data) ? data : []);

const readNotes = (data: unknown, fallback: number[]) =>
  fallback.map((start, i) => {
    const note = list(data)[i];
    return typeof note === 'number' && SCALE[note] !== undefined ? note : start;
  });

/** Turns stored data into a valid rig; anything missing or wrong falls back. */
export function sanitizeRig(data: unknown): Rig {
  const source = record(data);
  const { bpm } = source;
  const tracks = list(source.tracks);
  const knobs = record(source.knobs);
  const waves = record(source.waves);
  const notes = readNotes(source.notes, START.notes);
  const rig: Rig = {
    bpm:
      typeof bpm === 'number' && Number.isFinite(bpm)
        ? Math.round(Math.min(BPM.max, Math.max(BPM.min, bpm)))
        : START.bpm,
    tracks: START.tracks.map((start, t) => {
      const track = list(tracks[t]);
      return track.length === STEPS ? track.map((s) => s === true) : start;
    }),
    notes,
    // Before there was a second row, everything shared the first.
    notes2: readNotes(source.notes2, notes.map(octaveUp)),
    knobs: Object.fromEntries(
      MODULE_IDS.map((m) => [m, readValues(knobs[m], MODULES[m].knobs, START.knobs[m])]),
    ) as Rig['knobs'],
    waves: Object.fromEntries(
      Object.entries(START.waves).map(([m, start]) => {
        const wave = waves[m];
        return [m, isWave(wave) ? wave : start];
      }),
    ),
    cables: [],
    mute: CHANNELS.map((_, i) => list(source.mute)[i] === true),
    solo: CHANNELS.map((_, i) => list(source.solo)[i] === true),
    trackMute: TRACKS.map((_, i) => list(source.trackMute)[i] === true),
    trackSolo: TRACKS.map((_, i) => list(source.trackSolo)[i] === true),
  };
  if (!Array.isArray(source.cables)) return { ...rig, cables: START.cables };
  // Through plug, so that stored cables follow the same rules as yours.
  return source.cables.slice(0, PORTS.length).reduce<Rig>((built, cable) => {
    const { from, to } = record(cable);
    const next = typeof from === 'string' && typeof to === 'string' ? plug(built, from, to) : built;
    return typeof next === 'string' ? built : next;
  }, rig);
}
