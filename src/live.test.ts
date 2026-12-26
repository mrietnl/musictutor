import { describe, expect, it } from 'vitest';
import { LIVE_SECONDS, LiveNote, noteLabel, pitchLabel } from './live';

const heard = (level: number) => ({ level, filter: 0, lfo: 0 });
const last = (live: LiveNote) => [live.level, live.gate].map((row) => row[row.length - 1]);

describe('schema dat je toetsen volgt', () => {
  it('rekent met 1 volt per octaaf', () => {
    expect(pitchLabel(60)).toBe('C4 = 4,00 V');
    expect(pitchLabel(69)).toBe('A4 = 4,75 V');
  });

  it('volgt indrukken en loslaten, en stopt als de noot uit beeld is', () => {
    const live = new LiveNote();
    expect(live.active).toBe(false);
    live.press(60);
    live.advance(0.5, heard(0.8));
    const [level, gate] = last(live);
    expect(level).toBeCloseTo(0.8);
    expect(gate).toBe(1);
    live.release(60);
    live.advance(0.5, heard(0.3));
    expect(last(live)[1]).toBe(0);
    expect(live.active).toBe(true);
    live.advance(LIVE_SECONDS / 2, heard(0));
    expect(live.active).toBe(true);
    live.advance(LIVE_SECONDS / 2, heard(0));
    expect(live.active).toBe(false);
  });

  it('zegt wat vasthouden doet', () => {
    const live = new LiveNote();
    const doing = () => live.doing;
    live.press(60);
    live.advance(0.1, heard(0.5));
    expect(doing()).toBe('gaat open');
    live.advance(0.5, heard(0.7));
    live.advance(0.5, heard(0.7));
    expect(doing()).toBe('blijft open');
    live.release(60);
    expect(doing()).toBe('gaat dicht');
    live.advance(0.5, heard(0));
    expect(doing()).toBe('is dicht');
  });

  it('maakt plaats voor het voorbeeld tot de volgende toets', () => {
    const live = new LiveNote();
    live.press(60);
    live.forget();
    expect(live.active).toBe(false);
    live.press(62);
    expect(live.active).toBe(true);
  });

  it('volgt de toets die je het laatst indrukte', () => {
    const live = new LiveNote();
    live.press(60);
    live.press(64);
    live.release(64);
    live.advance(0.1, heard(0.5));
    expect(last(live)[1]).toBe(0);
    expect(noteLabel(live.note)).toBe('E4 (330 Hz)');
  });

  it('houdt de ware snelheid aan, hoe vaak het scherm ook tekent', () => {
    const live = new LiveNote();
    live.press(60);
    for (let i = 0; i < 60; i++) live.advance(1 / 60, heard(1));
    const gate = live.gate;
    const shown = gate.filter((v) => v > 0).length / gate.length;
    expect(shown * LIVE_SECONDS).toBeCloseTo(1, 1);
  });
});
