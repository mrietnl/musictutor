import { describe, expect, it } from 'vitest';
import {
  type Rig,
  SCALE,
  STEPS,
  cableInto,
  flip,
  isAudible,
  isTicking,
  connectedTo,
  plug,
  rollSteps,
  sanitizeRig,
  setNote,
  troubles,
  unplug,
  withSecondSynth,
} from './modular';
import {
  INSTRUMENTS,
  addInstrument,
  heardAt,
  lackOf,
  modulesInUse,
  noteStarts,
  playable,
  playedBy,
  reasonOf,
  usualEnd,
  withoutModules,
} from './modular-cables';
import { SILENT, sanitizeMetronome, tickAt } from './modular-metronome';
import { closeGaps } from './modular-channels';
import { fittingTones } from './modular-hands';
import { EXAMPLES, START } from './modular-examples';
import { MODULES, PORTS, portOf } from './modular-modules';

const example = (id: string) => EXAMPLES.find((e) => e.id === id)!.rig;
const join = (rig: Rig, ...cables: [string, string][]) =>
  cables.reduce((r, [a, b]) => {
    const next = plug(r, a, b);
    if (typeof next === 'string') throw new Error(`${a} > ${b}: ${next}`);
    return next;
  }, rig);

describe('the metronome', () => {
  it('ticks on the four beats, the first one high', () => {
    const ticks = Array.from({ length: STEPS }, (_, step) => tickAt(step));
    expect(ticks.flatMap((t, s) => (t ? [[s, t]] : []))).toEqual([
      [0, 'hoog'], [4, 'laag'], [8, 'laag'], [12, 'laag'],
    ]);
  });
  it('repairs stored settings field by field', () => {
    expect(sanitizeMetronome(null)).toEqual(SILENT);
    expect(sanitizeMetronome({ metronome: 'ja', volume: 7 })).toEqual({ ...SILENT, volume: 1 });
    // Stored when there was a rhythm section as well.
    const old = { metronome: true, style: 'house', amount: 'vol', volume: 0.5 };
    expect(sanitizeMetronome(old)).toEqual({ metronome: true, volume: 0.5 });
  });
});

describe('the second synth', () => {
  const mixing = (rig: Rig) =>
    rig.cables.flatMap((c) => (portOf(c.to)!.module === 'mix' ? [Number(c.to.slice(4))] : [])).sort();

  it('comes with every cable it needs, on the next free channel', () => {
    for (const { id, rig } of EXAMPLES) {
      const both = withSecondSynth(rig);
      expect(playedBy(both, 'seq.5')).toEqual(['Synth 2']);
      expect(both.tracks[4]).not.toContain(true);
      expect(mixing(both)).toEqual(mixing(both).map((_, i) => i + 1));
      expect(sanitizeRig(JSON.parse(JSON.stringify(both)))).toEqual(both);
      if (id === 'los') expect(troubles(both)[0]).toContain('nog geen kabel');
      else expect(troubles(both)).toEqual([]);
    }
  });
  it('stays as you left it when you open an example', () => {
    const start = withSecondSynth(START);
    const yours = unplug(start, cableInto(start, 'filter2.stuur')!);
    yours.knobs = {
      ...yours.knobs,
      osc2: { ...yours.knobs.osc2, stem: 7 },
      mix: { ...yours.knobs.mix, kanaal2: 0.3 },
    };
    const next = withSecondSynth(example('samen'), yours);
    expect(next.knobs.osc2.stem).toBe(7);
    expect(next.knobs.osc).toEqual(example('samen').knobs.osc);
    expect(heardAt(next, 'mix.5')).toBe('Synth 2');
    expect(next.knobs.mix.kanaal5).toBe(0.3);
    expect(cableInto(next, 'filter2.stuur')).toBeUndefined();
    // Taken apart completely, it comes back whole.
    expect(troubles(withSecondSynth(example('samen'), { ...yours, cables: [] }))).toEqual([]);
  });
  it('has the same knobs, waves and sockets as the first', () => {
    for (const m of ['osc', 'filter', 'vca', 'env', 'lfo'] as const) {
      const [a, b] = [MODULES[m], MODULES[`${m}2` as const]];
      expect(b.knobs.map(({ label }) => label)).toEqual(a.knobs.map(({ label }) => label));
      expect(b.ports.map((p) => p.id)).toEqual(a.ports.map((p) => p.id.replace('.', '2.')));
      expect([b.name, b.wave]).toEqual([a.name, a.wave]);
    }
  });
  it('says what is missing in the second synth', () => {
    const rig = withSecondSynth(START);
    const without = (to: string) => troubles(unplug(rig, cableInto(rig, to)!))[0];
    expect(without('env2.tik')).toContain('Synth 2 krijgt geen trigger');
    expect(troubles(rig)).toEqual([]);
    expect(without('vca2.stuur')).toContain('Synth 2: De VCA is dicht');
    expect(without('osc2.toon')).toContain('Synth 2: De oscillator speelt steeds dezelfde noot');
  });
  it('closes a gap between the channels, with volume and mute', () => {
    const cables = [{ from: 'kick.uit', to: 'mix.1' }, { from: 'vca.uit', to: 'mix.5' }];
    const knobs = { ...START.knobs, mix: { ...START.knobs.mix, kanaal5: 0.2 } };
    const closed = closeGaps(flip({ ...START, cables, knobs }, 'mute', 4));
    expect(cableInto(closed, 'mix.2')?.from).toBe('vca.uit');
    expect(closed.knobs.mix.kanaal2).toBe(0.2);
    expect(closed.mute).toEqual([false, true, false, false, false, false]);
    expect(closeGaps(closed)).toBe(closed);
  });
  it('marks the tones of the sequencer, also when the oscillator is tuned', () => {
    const bass = addInstrument(example('los'), 'synth');
    expect(fittingTones(bass, 'bel')).toEqual([0, 3, 5, 7, 10]);
    const tuned = { ...bass, knobs: { ...bass.knobs, osc: { ...bass.knobs.osc, stem: -5 } } };
    expect(fittingTones(tuned, 'bel').sort((a, b) => a - b)).toEqual([0, 2, 5, 7, 10]);
  });
  it('marks nothing for a drum, and takes the tuning of what you play along', () => {
    const rig = withSecondSynth(addInstrument(example('los'), 'synth'));
    const knobs = { ...rig.knobs, osc: { ...rig.knobs.osc, stem: -5 } };
    expect(fittingTones({ ...rig, knobs }, 'kick')).toEqual([]);
    // Playing the tuned synth itself, the tuning is in your keys as well.
    expect(fittingTones({ ...rig, knobs }, 'synth')).toEqual([0, 3, 5, 7, 10]);
  });
  it('has a melody of its own', () => {
    const rig = withSecondSynth(START);
    expect(playedBy(rig, 'seq.toon2')).toEqual(['Synth 2']);
    const changed = setNote(rig, 3, 9, 'notes2');
    expect([changed.notes2[3], changed.notes]).toEqual([9, rig.notes]);
    const { notes2, ...old } = rig;
    expect(sanitizeRig(old).notes2).toEqual(notes2);
    const ticking = { ...rig, tracks: rig.tracks.map((t, i) => (i === 4 ? t.map((_, s) => s === 2) : t)) };
    expect([noteStarts(ticking, 2, 'seq.toon2'), noteStarts(ticking, 0, 'seq.toon2')]).toEqual([true, false]);
    // Sharing the first row stays that way in another example.
    const shared = plug(rig, 'seq.toon', 'osc2.toon') as Rig;
    expect(playedBy(withSecondSynth(example('samen'), shared), 'seq.toon')).toEqual(['Synth 1', 'Synth 2']);
  });
  it('lets you play whatever reaches the mixer', () => {
    expect(playable(withSecondSynth(example('samen')))).toEqual(['kick', 'snare', 'hihat', 'synth', 'synth2']);
    expect(playable(example('los'))).toEqual([]);
    expect(playable(example('roffel'))).toContain('snare');
  });
  it('still shows which notes begin when a synth needs no trigger', () => {
    expect(noteStarts(withSecondSynth(example('kaal')), 0)).toBeNull();
  });
  it('gives rigs from before sustain and release the same sound', () => {
    const { attack, decay } = START.knobs.env;
    const old = { ...START, knobs: { ...START.knobs, env: { attack, decay } } };
    expect(sanitizeRig(old).knobs.env.sustain).toBe(0);
  });
});

describe('notes and triggers', () => {
  const rig = addInstrument(addInstrument(example('los'), 'kick'), 'bel');
  const starts = (r: Rig) => r.notes.flatMap((_, step) => (noteStarts(r, step) ? [step] : []));

  it('starts a note only where the instrument with the notes gets a trigger', () => {
    // The bell is on track 2; the kick on track 1 has other steps and does not count.
    expect(rig.tracks[1].flatMap((on, step) => (on ? [step] : []))).toEqual([4, 12, 15]);
    expect(starts(rig)).toEqual([4, 12, 15]);
    expect(noteStarts(rig, 0)).toBe(false);
  });
  it('starts no note from a silent track', () => {
    expect(starts(flip(rig, 'trackMute', 1))).toEqual([]);
  });
  it('has nothing to say when no trigger is involved', () => {
    expect(noteStarts(addInstrument(example('los'), 'kick'), 0)).toBeNull();
  });
});

describe('cables', () => {
  const empty = example('los');

  it('goes from output to input, whichever end you take first', () => {
    const cable = [{ from: 'seq.1', to: 'kick.tik' }];
    expect(join(empty, ['seq.1', 'kick.tik']).cables).toEqual(cable);
    expect(join(empty, ['kick.tik', 'seq.1']).cables).toEqual(cable);
  });

  it('only fits between the same kind', () => {
    expect(plug(empty, 'seq.1', 'seq.2')).toBe('zelfde-kant');
    expect(plug(empty, 'osc.uit', 'kick.tik')).toBe('andere-soort');
  });

  it('gives an input one cable and an output as many as you like', () => {
    const rig = join(empty, ['seq.1', 'kick.tik'], ['seq.2', 'kick.tik'], ['seq.2', 'bel.tik']);
    expect(cableInto(rig, 'kick.tik')?.from).toBe('seq.2');
    expect(connectedTo(rig, 'seq.2')).toEqual(['Kick', 'Bel']);
  });

  it('refuses sound that runs in a circle', () => {
    const rig = join(empty, ['filter.uit', 'vca.in']);
    expect(plug(rig, 'vca.uit', 'filter.in')).toBe('rondje');
    expect(plug(empty, 'filter.uit', 'filter.in')).toBe('rondje');
  });
});

describe('finding out why it is silent', () => {
  const without = (rig: Rig, to: string) => unplug(rig, cableInto(rig, to)!);

  it('has nothing to say about the finished examples', () => {
    for (const { id, rig } of EXAMPLES) if (id !== 'los') expect(troubles(rig)).toEqual([]);
  });

  it('starts with the cables', () => {
    expect(troubles(example('los'))[0]).toContain('nog geen kabel');
    expect(troubles(join(example('los'), ['seq.1', 'kick.tik']))[0]).toContain('mixer');
  });

  it('sees a missing tick, an empty track and a closed VCA', () => {
    const drums = example('drums');
    expect(troubles(without(drums, 'kick.tik'))[0]).toContain('Kick krijgt geen trigger');
    const silent = { ...drums, tracks: drums.tracks.map((t) => t.map(() => false)) };
    expect(troubles(silent)[0]).toContain('geen stap aan');
    expect(troubles(without(example('bas'), 'vca.stuur'))[0]).toContain('VCA is dicht');
  });
});

describe('examples and stored rigs', () => {
  it('uses sockets that exist and rules that hold', () => {
    for (const { rig } of EXAMPLES) {
      expect(sanitizeRig(JSON.parse(JSON.stringify(rig)))).toEqual(rig);
      for (const { from, to } of rig.cables) expect(portOf(from) && portOf(to)).toBeTruthy();
      expect(rig.tracks.every((t) => t.length === STEPS)).toBe(true);
      expect(rig.notes).toHaveLength(STEPS);
    }
    expect(new Set(PORTS.map((p) => p.id)).size).toBe(PORTS.length);
  });

  it('explains every knob', () => {
    for (const { knobs } of Object.values(MODULES))
      for (const { help } of knobs) expect(help).toMatch(/\.$/);
  });

  it.each([null, 'tekst', 7, [], { tracks: 'x', notes: null, knobs: [], waves: 3 }])(
    'falls back on the start for %j',
    (data) => expect(sanitizeRig(data)).toEqual(START),
  );

  it('replaces only what is wrong', () => {
    const rig = sanitizeRig({
      ...START,
      bpm: 9999,
      notes: [99, 1.5, '<img src=x onerror=alert(1)>', 2],
      knobs: { ...START.knobs, kick: { toon: 'laag', lengte: 0.5 } },
      waves: { osc: 'constructor', lfo: 'square' },
      cables: [
        { from: 'seq.1', to: 'kick.tik' },
        { from: '__proto__', to: 'constructor' },
        { from: 'seq.1', to: 'mix.1' },
        null,
        { from: 'filter.uit', to: 'vca.in' },
        { from: 'vca.uit', to: 'filter.in' },
      ],
    });
    expect(rig.bpm).toBe(180);
    expect(rig.notes.slice(0, 4)).toEqual([...START.notes.slice(0, 3), 2]);
    expect(rig.knobs.kick).toEqual({ toon: START.knobs.kick.toon, lengte: 0.5 });
    expect(rig.waves).toEqual({ ...START.waves, lfo: 'square' });
    expect(rig.cables.map((c) => c.to)).toEqual(['kick.tik', 'vca.in']);
  });
});

describe('steps', () => {
  it('keeps notes within the scale', () => {
    expect(setNote(START, 0, 99).notes[0]).toBe(SCALE.length - 1);
    expect(setNote(START, 0, -3).notes[0]).toBe(0);
  });

  it('rolls new steps, and changes the note only on a tick', () => {
    const before = example('samen');
    const rig = rollSteps(before);
    expect(rig.cables).toBe(before.cables);
    rig.notes.forEach((note, i) => {
      if (i && !rig.tracks[3][i]) expect(note).toBe(rig.notes[i - 1]);
      expect(SCALE[note]).toBeDefined();
    });
  });
});

describe('instruments and what their cables are for', () => {
  const empty = example('los');

  it('adds instruments that play at once, up to all five', () => {
    for (const id of INSTRUMENTS) expect(troubles(addInstrument(empty, id))).toEqual([]);
    const all = INSTRUMENTS.slice(1).reduce((rig, id) => addInstrument(rig, id), START);
    expect(troubles(all)).toEqual([]);
    expect(all.cables.filter((c) => c.to.startsWith('mix.'))).toHaveLength(5);
  });

  it('starts an added instrument, also on an empty track', () => {
    const silent = { ...empty, tracks: empty.tracks.map((t) => t.map(() => false)) };
    for (const id of INSTRUMENTS)
      expect(addInstrument(silent, id).tracks.flat().some(Boolean)).toBe(true);
  });

  it('counts the loose modules of the synth as one instrument', () => {
    const rig = example('samen');
    expect(playedBy(rig, 'seq.4')).toEqual(['Synth 1']);
    expect(playedBy(rig, 'seq.toon')).toEqual(['Synth 1']);
    expect(heardAt(rig, 'mix.4')).toBe('Synth 1');
    expect(heardAt(rig, 'mix.1')).toBe('Kick');
    // A drum stays that drum, also when it runs through the filter.
    const roffel = example('roffel');
    expect(roffel.cables.map((c) => heardAt(roffel, c.to))).toContain('Snare');
  });

  it('explains every cable and every empty socket', () => {
    for (const { rig } of EXAMPLES)
      for (const cable of rig.cables) expect(reasonOf(cable)).not.toMatch(/\{\d\}/);
    for (const port of PORTS) expect(lackOf(port)).toMatch(/^(Nog leeg|Vrij)\./);
  });

  it('knows a cable that fits for every socket of an instrument', () => {
    for (const { id, module } of PORTS) {
      const end = usualEnd(empty, id);
      if (module === 'seq' || module === 'mix') expect(end).toBeNull();
      else expect(typeof plug(empty, id, end!)).toBe('object');
    }
  });

  it('takes a module out with its cables', () => {
    const rig = withoutModules(example('samen'), ['filter']);
    expect(modulesInUse(rig).has('filter')).toBe(false);
    expect(modulesInUse(rig).has('kick')).toBe(true);
  });
});

describe('mute and solo', () => {
  const rig = example('samen');
  const heard = (r: Rig) => r.mute.map((_, i) => isAudible(r, i));

  it('mutes one channel, and solo leaves only the chosen ones', () => {
    expect(heard(flip(rig, 'mute', 0))).toEqual([false, true, true, true, true, true]);
    const two = flip(flip(rig, 'solo', 1), 'solo', 3);
    expect(heard(two)).toEqual([false, true, false, true, false, false]);
    expect(isAudible(flip(two, 'mute', 1), 1)).toBe(true);
  });

  it('does not fall silent through solo on a channel without a cable', () => {
    expect(heard(flip(rig, 'solo', 4))).toEqual([true, true, true, true, true, true]);
  });

  it('says so when everything is muted', () => {
    const silent = [0, 1, 2, 3].reduce((r, i) => flip(r, 'mute', i), rig);
    expect(troubles(silent)[0]).toContain('Alles staat op Mute');
  });

  it('keeps them when stored, and reads older rigs without them', () => {
    const muted = flip(rig, 'mute', 2);
    expect(sanitizeRig(JSON.parse(JSON.stringify(muted))).mute).toEqual(muted.mute);
    const { mute, solo } = sanitizeRig({ ...rig, mute: 'x', solo: undefined });
    expect([...mute, ...solo]).not.toContain(true);
  });

  it('does the same for the tracks of the sequencer', () => {
    const ticking = (r: Rig) => r.trackMute.map((_, i) => isTicking(r, i));
    expect(ticking(flip(rig, 'trackMute', 0))).toEqual([false, true, true, true, true]);
    expect(ticking(flip(rig, 'trackSolo', 3))).toEqual([false, false, false, true, false]);
    // Mixer and sequencer do not touch each other.
    expect(heard(flip(rig, 'trackSolo', 3))).toEqual(heard(rig));
    const drum = example('drum');
    expect(isTicking(flip(drum, 'trackSolo', 2), 0)).toBe(true);
    const muted = flip(drum, 'trackMute', 0);
    expect(troubles(muted)[0]).toContain('Alle sporen staan op Mute');
    expect(sanitizeRig(JSON.parse(JSON.stringify(muted)))).toEqual(muted);
  });
});
