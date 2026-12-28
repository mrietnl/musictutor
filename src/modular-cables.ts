/** What every cable is for, in words, and which cable an empty socket is waiting for. */
import { tr } from './i18n';
import { type Cable, type Rig, STEPS, cableInto, isTicking, plug, setStep, trackOf } from './modular';
import {
  CHANNELS,
  MODULES,
  type ModuleId,
  type Port,
  SECOND_TRACK,
  TRACKS,
  asFirst,
  asSecond,
  givesNotes,
  ownerName,
  portOf,
} from './modular-modules';

/** The name of an end of a cable: a row of the sequencer, or else the module. */
export const endName = (id: string) => {
  const port = portOf(id)!;
  if (port.module === 'seq') return port.label;
  return MODULES[port.module].name;
};

/** Both ends of a cable. Coming from outside, a part of the synth says that it is one. */
export function routeOf({ from, to }: Cable): string {
  const owners = [from, to].map((id) => ownerName(portOf(id)!.module));
  return [from, to]
    .map((id, i) =>
      owners[0] !== owners[1] && owners[i] !== endName(id) && portOf(id)!.module !== 'seq'
        ? `${owners[i]} (${endName(id)})`
        : endName(id),
    )
    .join(' → ');
}

/** One word on the cable itself. */
export function verbOf({ from }: Cable): string {
  if (givesNotes(from)) return tr('noot|kabel');
  const { kind } = portOf(from)!;
  return { tik: tr('start|kabel'), stuur: tr('stuurt|kabel'), geluid: tr('geluid') }[kind];
}

/** Why this cable is there. */
export function reasonOf({ from, to }: Cable): string {
  const [a, b] = [endName(from), endName(to)];
  const port = portOf(to)!;
  if (port.kind === 'tik')
    return asFirst(port.module) === 'env'
      ? tr('{0} start de synth. Bij elk vakje dat aanstaat, opent de envelope de klank één keer.', a)
      : tr('{0} start dit instrument. Elk vakje dat aanstaat is één keer {1}.', a, b);
  if (port.module === 'mix')
    return tr('{0} gaat naar je speakers. Zonder deze kabel hoor je dat niet.', a);
  switch (asFirst(to)) {
    case 'osc.toon':
    case 'bel.toon':
      return givesNotes(from)
        ? tr('De sequencer kiest met een rij noten bij elke stap de noot voor {0}.', b)
        : tr('{0} duwt de toonhoogte van {1} op en neer.', a, b);
    case 'osc.stuur':
      return tr('{0} laat de toon bewegen. De knop Beweging bepaalt hoe ver.', a);
    case 'filter.stuur':
      return tr('{0} schuift het filter open en dicht. Zo wisselt de klank tussen dof en helder.', a);
    case 'vca.stuur':
      return asFirst(from) === 'env.uit'
        ? tr('De envelope zet het volume even open en weer dicht. Zo wordt een doorlopende toon een losse noot.')
        : tr('{0} maakt het geluid harder en zachter.', a);
    case 'filter.in':
      return tr('{0} gaat door het filter. Dat haalt de hoogste tonen weg.', a);
    default:
      return tr('{0} gaat door de VCA. Die laat alleen geluid door als hij open staat.', a);
  }
}

/** What you miss while this socket is empty. */
export function lackOf(port: Port): string {
  const { name } = MODULES[port.module];
  if (port.module === 'seq')
    return port.kind === 'tik'
      ? tr('Vrij. Sleep een kabel naar Trigger van een instrument om het te starten.')
      : tr('Vrij. Sleep een kabel naar Toon van een instrument om de noten te kiezen.');
  if (port.side === 'uit')
    return port.kind === 'geluid'
      ? tr('Nog leeg. Je hoort {0} dus niet.', name)
      : tr('Nog leeg. {0} doet dus nog niets.', name);
  if (port.kind === 'tik') return tr('Nog leeg. Hier hoort een spoor dat zegt wanneer {0} begint.', name);
  if (port.kind === 'geluid') return tr('Nog leeg. Hier hoort geluid, bijvoorbeeld van de oscillator.');
  return port.id.endsWith('.toon')
    ? tr('Nog leeg. {0} speelt dus steeds dezelfde noot.', name)
    : tr('Nog leeg. Hier beweegt dus nog niets.');
}

/* Connecting without knowing where the cable goes */

const USUAL: Record<string, string> = {
  'bel.toon': 'seq.toon',
  'osc.toon': 'seq.toon',
  'osc.stuur': 'lfo.uit',
  'osc.uit': 'vca.in',
  'filter.in': 'osc.uit',
  'filter.stuur': 'env.uit',
  'filter.uit': 'vca.in',
  'vca.in': 'osc.uit',
  'vca.stuur': 'env.uit',
  'env.uit': 'vca.stuur',
  'lfo.uit': 'filter.stuur',
};
const freeTrack = (rig: Rig) =>
  TRACKS.find((n) => !rig.cables.some((c) => c.from === `seq.${n}`)) ?? SECOND_TRACK - 1;
const freeChannel = (rig: Rig) => CHANNELS.find((n) => !cableInto(rig, `mix.${n}`));

/** Where the cable of an empty socket normally goes. */
export function usualEnd(rig: Rig, id: string): string | null {
  const port = portOf(id)!;
  if (port.module === 'seq' || port.module === 'mix') return null;
  const first = asFirst(id);
  /** The same place in the synth that this socket belongs to. */
  const near = (end: string) => (first === id ? end : asSecond(end));
  if (port.kind === 'tik') return `seq.${freeTrack(rig)}`;
  if (first === 'vca.in' && cableInto(rig, near('filter.in'))) return near('filter.uit');
  if (first in USUAL) return near(USUAL[first]);
  const channel = freeChannel(rig);
  return channel ? `mix.${channel}` : null;
}

/** A whole instrument, or the first synth, which is built from loose modules. */
export const INSTRUMENTS = ['kick', 'snare', 'hihat', 'bel', 'synth'] as const;
export type Instrument = (typeof INSTRUMENTS)[number];
export const instrumentName = (id: Instrument) => (id === 'synth' ? ownerName('osc') : MODULES[id].name);

/** Every how many steps it plays at first, and from which step. */
const FIRST_STEPS: Record<Instrument, [every: number, from: number]> = {
  kick: [4, 0],
  snare: [8, 4],
  hihat: [4, 2],
  bel: [8, 0],
  synth: [4, 0],
};

/** Adds an instrument that plays at once: started by a free track, and heard through the mixer. */
export function addInstrument(rig: Rig, id: Instrument): Rig {
  const wanted =
    id === 'synth'
      ? ['env.tik', 'osc.toon', 'vca.stuur', 'vca.in', 'vca.uit']
      : [`${id}.tik`, ...(id === 'bel' ? ['bel.toon'] : []), `${id}.uit`];
  let next = rig;
  for (const socket of wanted) {
    const end = usualEnd(next, socket);
    const plugged = end && plug(next, end, socket);
    if (plugged && typeof plugged !== 'string') next = plugged;
  }
  const track = trackOf(cableInto(next, wanted[0])!);
  if (next.tracks[track].some(Boolean)) return next;
  const [every, from] = FIRST_STEPS[id];
  for (let step = from; step < STEPS; step += every) next = setStep(next, track, step, true);
  return next;
}

/** The instrument that you hear through this input, if a sound reaches it. */
export function heardAt(rig: Rig, input: string): string {
  const cable = cableInto(rig, input);
  if (!cable) return '';
  const { module } = portOf(cable.from)!;
  const passes = MODULES[module].ports.find((p) => p.side === 'in' && p.kind === 'geluid');
  return passes ? heardAt(rig, passes.id) : ownerName(module);
}

/** The instruments at the other end of a row of the sequencer. */
export const playedBy = (rig: Rig, from: string): string[] => [
  ...new Set(rig.cables.filter((c) => c.from === from).map((c) => ownerName(portOf(c.to)!.module))),
];

/**
 * Whether a trigger at this step starts an instrument that also gets the notes of this row.
 * Null when one of them needs no trigger: then every note just sounds.
 */
export function noteStarts(rig: Rig, step: number, port = 'seq.toon'): boolean | null {
  const players = playedBy(rig, port).map((name) =>
    TRACKS.flatMap((n, t) => (playedBy(rig, `seq.${n}`).includes(name) ? [t] : [])),
  );
  if (!players.length || players.some((tracks) => !tracks.length)) return null;
  return players.flat().some((t) => rig.tracks[t][step] && isTicking(rig, t));
}

/* What your own keys can play, one at a time */

export const HANDS = ['kick', 'snare', 'hihat', 'bel', 'synth', 'synth2'] as const;
export type Hand = (typeof HANDS)[number];
/** The module where the trigger of a key goes, and the one that takes its pitch. */
const HAND_MODULES: Record<Hand, { start: ModuleId; pitch: 'bel' | 'osc' | 'osc2' | null }> = {
  kick: { start: 'kick', pitch: null },
  snare: { start: 'snare', pitch: null },
  hihat: { start: 'hihat', pitch: null },
  bel: { start: 'bel', pitch: 'bel' },
  synth: { start: 'env', pitch: 'osc' },
  synth2: { start: 'env2', pitch: 'osc2' },
};
export const handModules = (hand: Hand) => HAND_MODULES[hand];
export const handName = (hand: Hand) => ownerName(HAND_MODULES[hand].start);
/** Everything that reaches the mixer, or you would play without hearing it. */
export function playable(rig: Rig): Hand[] {
  const heard = CHANNELS.map((n) => heardAt(rig, `mix.${n}`));
  return HANDS.filter((hand) => heard.includes(handName(hand)));
}

export const modulesInUse = (rig: Rig): Set<ModuleId> =>
  new Set(rig.cables.flatMap((c) => [portOf(c.from)!.module, portOf(c.to)!.module]));

/** Takes a module away, with all its cables. */
export const withoutModules = (rig: Rig, modules: readonly ModuleId[]): Rig => ({
  ...rig,
  cables: rig.cables.filter(
    (c) => !modules.includes(portOf(c.from)!.module) && !modules.includes(portOf(c.to)!.module),
  ),
});
