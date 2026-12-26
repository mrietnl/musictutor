import { describe, expect, it, vi } from 'vitest';
import { filterResponseDb } from './filter-curve';
import { parseMidi } from './midi';
import { NoteHold, VoiceAllocator, noteName, noteToFrequency } from './notes';
import { RANGES, sanitizePatch, toPosition, toValue } from './patch';
import { PRESETS } from './presets';

describe('noten', () => {
  it('kent toonhoogte en naam', () => {
    expect(noteToFrequency(69)).toBe(440);
    expect(noteToFrequency(57)).toBeCloseTo(220);
    expect(noteName(60)).toBe('C4');
  });
});

describe('VoiceAllocator', () => {
  it('pakt losgelaten stemmen eerst en daarna de oudste noot', () => {
    const a = new VoiceAllocator(2);
    const first = a.noteOn(60);
    const second = a.noteOn(62);
    expect(second).not.toBe(first);
    a.noteOff(62);
    expect(a.noteOn(64)).toBe(second);
    expect(a.noteOn(65)).toBe(first);
    expect(a.noteOff(60)).toBeNull();
  });
  it('hergebruikt de stem van dezelfde noot', () => {
    const a = new VoiceAllocator(4);
    expect(a.noteOn(60)).toBe(a.noteOn(60));
  });
});

describe('NoteHold', () => {
  const setup = () => {
    const on = vi.fn();
    const off = vi.fn();
    return { on, off, hold: new NoteHold(on, off) };
  };
  it('stopt pas als niemand de noot nog vasthoudt', () => {
    const { off, hold } = setup();
    hold.press(60, 'mouse', 1);
    hold.press(60, 'midi', 1);
    hold.release(60, 'mouse');
    expect(off).not.toHaveBeenCalled();
    hold.release(60, 'midi');
    expect(off).toHaveBeenCalledOnce();
  });
  it('houdt noten vast en laat ze los bij een tweede druk', () => {
    const { off, hold } = setup();
    hold.setLatch(true);
    hold.press(60, 'key', 1);
    hold.release(60, 'key');
    expect(off).not.toHaveBeenCalled();
    hold.press(60, 'key', 1);
    expect(off).toHaveBeenCalledOnce();
    hold.release(60, 'key');
    expect(off).toHaveBeenCalledOnce();
  });
  it('laat vastgehouden noten los als vasthouden uitgaat', () => {
    const { off, hold } = setup();
    hold.setLatch(true);
    hold.press(60, 'key', 1);
    hold.release(60, 'key');
    hold.setLatch(false);
    expect(off).toHaveBeenCalledWith(60);
  });
  it('volgt het pedaal', () => {
    const { off, hold } = setup();
    hold.setPedal(true);
    hold.press(60, 'midi', 1);
    hold.release(60, 'midi');
    expect(off).not.toHaveBeenCalled();
    hold.setPedal(false);
    expect(off).toHaveBeenCalledWith(60);
  });
});

describe('MIDI', () => {
  it('leest noten en pedaal', () => {
    expect(parseMidi([0x92, 60, 127])).toEqual({ type: 'on', note: 60, velocity: 1 });
    expect(parseMidi([0x90, 60, 0])).toEqual({ type: 'off', note: 60 });
    expect(parseMidi([0x80, 60, 10])).toEqual({ type: 'off', note: 60 });
    expect(parseMidi([0xb0, 64, 127])).toEqual({ type: 'pedal', down: true });
    expect(parseMidi([0xf8])).toBeNull();
  });
});

describe('knoppen', () => {
  it('rekent stand en waarde heen en terug', () => {
    for (const range of Object.values(RANGES)) {
      expect(toValue(range, 0)).toBeCloseTo(range.min);
      expect(toValue(range, 1)).toBeCloseTo(range.max);
      const v = toValue(range, 0.4);
      expect(toValue(range, toPosition(range, v))).toBeCloseTo(v);
    }
  });
  it('herstelt kapotte opgeslagen klanken', () => {
    const base = PRESETS[0].patch;
    expect(sanitizePatch(null, base)).toEqual(base);
    const p = sanitizePatch(
      { cutoff: 1e9, resonance: 'x', osc1Wave: 'raar', lfoTarget: 'pitch' },
      base,
    );
    expect(p).toEqual({ ...base, cutoff: 16000, lfoTarget: 'pitch' });
  });
  it('heeft alleen startklanken binnen het bereik', () => {
    for (const { patch } of PRESETS) expect(sanitizePatch(patch, PRESETS[0].patch)).toEqual(patch);
  });
});

describe('filtercurve', () => {
  it('laat laag door, dempt hoog en piekt bij resonantie', () => {
    expect(filterResponseDb(50, 1000, 0, 48000)).toBeCloseTo(0, 1);
    expect(filterResponseDb(8000, 1000, 0, 48000)).toBeLessThan(-60);
    expect(filterResponseDb(1000, 1000, 12, 48000)).toBeCloseTo(12, 0);
  });
});
