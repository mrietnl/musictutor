/** Numbers that knobs can change. */
export type Values = Record<string, number>;
type Random = () => number;
type Span = [number, number];

/** What sets sounds of one family apart, besides their numbers. */
export interface Shape {
  /** Frequencies that sound together, relative to the lowest. */
  chord?: number[];
  /** Overtones of something you strike, relative to the lowest. */
  ratios?: number[];
  /** Semitones to pick notes from by chance. */
  scale?: number[];
  /** Semitones to follow in order. */
  tune?: number[];
  /** Loudness of the overtones. */
  tone?: number[];
  filter?: 'low' | 'band' | 'high';
  /** Which parts of the length go to rising and falling. */
  rise?: number;
  fall?: number;
  /** Octaves that chance spreads the hits. */
  spread?: number;
  /** Steps per second of a wandering loudness. */
  gusts?: number;
  /** Octaves the pitch drifts, and how fast. */
  drift?: number;
  driftRate?: number;
  /** Gets darker towards the end, 0 to 1. */
  darken?: number;
  contour?: 'free' | 'up' | 'down' | 'arch' | 'flat';
  length?: Span;
  pause?: Span;
  /** Cycles per second and octaves. */
  vibrato?: Span;
  /** Cycles per second of a rattle in the voice. */
  rattle?: number;
  /** Share of noise, 0 to 1. */
  breath?: number;
  /** Where that noise sits, relative to the pitch. */
  breathAt?: number;
  /** Higher makes every pulse shorter. */
  sharp?: number;
  /** Seconds on and off, in groups. */
  groups?: Span;
  /** Octaves the pitch drops while something passes by. */
  passing?: number;
  /** Ticks made of noise instead of a tone. */
  noisy?: boolean;
  /** A fixed beat: places within it and their loudness. */
  beat?: Span[];
  /** Voices that talk instead of sing. */
  talking?: boolean;
  /** Swells instead of dying out after a hit. */
  swelling?: boolean;
  /** Seconds in which a drop shoots up. */
  shoot?: number;

  /* The numbers from here on leave the sound as it is, until a knob moves them. */

  /** Depth of a vibrato in octaves, for families that take one. */
  trilling?: number;
  /** Times the usual length of each part, and of the silence between them. */
  lengte?: number;
  pauze?: number;
  /** How many voices of the chord sing along, and how far apart they lie. */
  voices?: number;
  wide?: number;
  /** How much sooner high overtones die out. */
  damping?: number;
  /** The click of what strikes it, 0 to 1. */
  hammer?: number;
  /** Where a string is plucked, 0 is anywhere and 1 the middle. */
  pluck?: number;
  /** Ticks that come in clusters, 0 to 1. */
  clump?: number;
  /** Shifts every second beat, as a part of the bar. */
  swing?: number;
  /** How fast someone talks, and how much the pitch moves. */
  talk?: number;
  melody?: number;
  /** Octaves that the turning speeds up on the way. */
  rev?: number;
  /** More of the same around it, each with a pitch and a moment of its own. */
  flock?: number;
  /** Something hollow that resonates, and at what frequency. */
  body?: number;
  bodyAt?: number;
  /** Soft noise underneath, and where it sits. */
  bed?: number;
  bedAt?: number;
  /** Loose cracks on top, and where they sit. */
  crackle?: number;
  crackleAt?: number;
  /** Overdriven, 0 to 1. */
  drive?: number;
  /** A pitch that sways, like a worn record. */
  wow?: number;
  /** Only the dull part is left, as from far away. */
  far?: number;
  /** Repeats that come back from a wall. */
  echoes?: number;
}

type Render = (values: Values, rate: number, random: Random, shape: Shape) => Float32Array;

const TAU = 2 * Math.PI;
/** Sines above this are left out. */
const TOP = 16000;

const silence = (seconds: number, rate: number) =>
  new Float32Array(Math.max(1, Math.ceil(seconds * rate)));
const between = ([low, high]: Span, random: Random) => low + (high - low) * random();
const pick = <T>(items: T[], random: Random) => items[Math.floor(random() * items.length)];

/** 0 to 1 and back to 0, with separate parts for coming up and going down. */
function swell(at: number, rise: number, fall: number) {
  const height = Math.min(1, at / rise, (1 - at) / fall);
  return Math.sin((Math.PI / 2) * Math.max(0, height)) ** 2;
}

/** The first beat stays in place; the others move, but never past the next bar. */
const swung = (place: number, swing: number) =>
  place && swing ? Math.min(0.97, Math.max(0.03, place + swing)) : place;

/** Moments of `count` hits, on a beat or at loose moments around `tempo` per second. */
function moments(
  count: number,
  tempo: number,
  random: Random,
  beat?: Span[],
  swing = 0,
): Span[] {
  const hits: Span[] = [];
  let at = 0;
  for (let i = 0; i < count; i++) {
    if (beat) {
      const [place, level] = beat[i % beat.length];
      hits.push([(Math.floor(i / beat.length) + swung(place, swing)) / tempo, level]);
    } else {
      hits.push([at, 0.4 + 0.6 * random()]);
      at += (0.25 + 1.5 * random()) / tempo;
    }
  }
  return hits;
}

/** A smaller, larger or wider choir than the chord it starts from. */
function voicing(chord: number[], voices = chord.length, wide = 1) {
  if (voices === chord.length && wide === 1) return chord;
  return Array.from({ length: voices }, (_, i) => {
    const round = Math.floor(i / chord.length);
    // Extra voices double the chord, a little off, and every second time an octave up.
    return chord[i % chord.length] ** wide * (round % 2 ? 2 : 1) * 1.006 ** round;
  });
}

/** Adds a sine that dies out. Each sample follows from the last two, which is fast. */
function addPing(
  out: Float32Array,
  rate: number,
  start: number,
  frequency: number,
  /** Seconds until the sine is 60 dB softer. */
  decay: number,
  level: number,
) {
  if (frequency > Math.min(TOP, rate * 0.45)) return;
  const from = Math.floor(start * rate);
  const to = Math.min(out.length, from + Math.ceil(decay * rate));
  const w = (TAU * frequency) / rate;
  const shrink = 10 ** (-3 / (decay * rate));
  const a = 2 * Math.cos(w) * shrink;
  const b = shrink * shrink;
  const attack = 0.002 * rate;
  let last = 0;
  let previous = -Math.sin(w) / shrink;
  for (let i = from; i < to; i++) {
    out[i] += last * level * Math.min(1, (i - from) / attack);
    const next = a * last - b * previous;
    previous = last;
    last = next;
  }
}

/** A very short burst of noise: something hard that touches something else. */
function addClick(
  out: Float32Array,
  rate: number,
  start: number,
  frequency: number,
  level: number,
  random: Random,
) {
  const filter = new Sweepable(rate);
  filter.tune(Math.min(6000, Math.max(900, frequency)), 0.8);
  const from = Math.floor(start * rate);
  const size = Math.round(0.03 * rate);
  for (let n = from; n < Math.min(out.length, from + size); n++) {
    filter.next(random() * 2 - 1);
    out[n] += filter.band * level * (1 - (n - from) / size) ** 3;
  }
}

/** Filter that stays stable while its frequency moves. */
class Sweepable {
  private s1 = 0;
  private s2 = 0;
  private g = 0;
  private k = 1;
  private d = 1;
  low = 0;
  band = 0;
  high = 0;

  constructor(private rate: number) {}

  tune(frequency: number, q: number) {
    this.g = Math.tan((Math.PI * Math.min(frequency, this.rate * 0.45)) / this.rate);
    this.k = 1 / q;
    this.d = 1 / (1 + this.g * (this.g + this.k));
  }

  next(input: number) {
    const { g } = this;
    this.high = (input - (this.k + g) * this.s1 - this.s2) * this.d;
    this.band = g * this.high + this.s1;
    this.s1 = g * this.high + this.band;
    this.low = g * this.band + this.s2;
    this.s2 = g * this.band + this.low;
  }
}

const TABLE = 2048;
/** One cycle of a wave with these overtones, leaving out what is too high to play. */
function waveOf(overtones: number[], frequency: number, rate: number) {
  const table = new Float32Array(TABLE + 1);
  overtones.forEach((level, i) => {
    if (i > 0 && frequency * (i + 1) > rate * 0.42) return;
    for (let n = 0; n <= TABLE; n++) table[n] += level * Math.sin((TAU * (i + 1) * n) / TABLE);
  });
  let peak = 0;
  for (const v of table) peak = Math.max(peak, Math.abs(v));
  return table.map((v) => v / peak);
}
/** Reads the wave at a phase in cycles. */
function readWave(table: Float32Array, phase: number) {
  const x = (phase - Math.floor(phase)) * TABLE;
  const i = x | 0;
  return table[i] + (table[i + 1] - table[i]) * (x - i);
}

const overtones = (count: number, slope: number) =>
  Array.from({ length: count }, (_, i) => 1 / (i + 1) ** slope);

/** The mouth, from "oe" by way of "o" and "a" to "ie". */
const VOWELS = [
  [300, 700, 2200],
  [450, 800, 2500],
  [750, 1200, 2600],
  [300, 2200, 3000],
];
function formant(vowel: number, index: number) {
  const place = Math.min(0.999, Math.max(0, vowel)) * (VOWELS.length - 1);
  const i = Math.floor(place);
  return VOWELS[i][index] + (VOWELS[i + 1][index] - VOWELS[i][index]) * (place - i);
}

/** Eleven ways to make a sound. Every sound in the catalog uses one of these. */
export const FAMILIES = {
  /** Almost equal tones: the difference between them is the beating you hear. */
  drone: ({ toon, zweving, helder, duur }, rate, _random, { chord = [1], voices, wide, rise = 0.3, fall = 0.5 }) => {
    const out = silence(duur, rate);
    for (const ratio of voicing(chord, voices, wide))
      for (const f of [toon * ratio - zweving / 2, toon * ratio + zweving / 2])
        for (let k = 1, level = 1; level > 0.04 && k < 12 && f * k < 6000; k++, level *= helder) {
          const w = (TAU * f * k) / rate;
          const a = 2 * Math.cos(w);
          let last = 0;
          let previous = -Math.sin(w);
          for (let n = 0; n < out.length; n++) {
            out[n] += last * level;
            const next = a * last - previous;
            previous = last;
            last = next;
          }
        }
    for (let n = 0; n < out.length; n++) out[n] *= swell(n / out.length, rise, fall);
    return out;
  },

  /** Noise through a filter that moves. */
  noise: (
    { toon, smal, rollen, duur },
    rate,
    random,
    { filter = 'band', rise = 0.45, fall = 0.55, gusts = 3, drift = 0.3, driftRate = 1, darken = 0 },
  ) => {
    const out = silence(duur, rate);
    const first = new Sweepable(rate);
    const second = new Sweepable(rate);
    const q = filter === 'band' ? 0.8 * 40 ** smal : 0.7;
    const [a, b] = [random() * TAU, random() * TAU];
    // The loudness wanders to a new random height, several times a second.
    const step = Math.max(1, Math.round(rate / gusts));
    let from = random();
    let to = random();
    for (let n = 0; n < out.length; n++) {
      if (n > 0 && n % step === 0) {
        from = to;
        to = random();
      }
      const at = n / out.length;
      if (n % 32 === 0) {
        const t = (n / rate) * driftRate;
        const move = drift * (Math.sin(1.1 * t + a) + 0.5 * Math.sin(2.9 * t + b));
        const f = toon * 2 ** move * (1 - darken * at);
        first.tune(f, q);
        second.tune(f, 0.7);
      }
      first.next(random() * 2 - 1);
      let v = first.band;
      if (filter !== 'band') {
        second.next(first[filter]);
        v = second[filter];
      }
      const gust = from + (to - from) * ((n % step) / step);
      out[n] = v * (1 - rollen + rollen * gust * gust) * swell(at, rise, fall);
    }
    return out;
  },

  /** Something you strike: overtones that each die out at their own speed. */
  strike: (
    { toon, metaal, helder, duur, aantal, tempo },
    rate,
    random,
    { ratios = [1], spread = 0, scale, tune, beat, swing, damping = 0.45, hammer = 0 },
  ) => {
    const hits = moments(aantal, tempo, random, beat, swing);
    const out = silence(hits.at(-1)![0] + duur, rate);
    hits.forEach(([start, loud], hit) => {
      const semitones = tune ? tune[hit % tune.length] : scale ? pick(scale, random) : 0;
      const base = toon * 2 ** (semitones / 12 + (random() - 0.5) * spread);
      ratios.forEach((bent, i) => {
        const whole = i + 1;
        const f = base * (whole + (bent - whole) * metaal);
        const level = (loud * (0.75 + 0.5 * random())) / whole ** (2.2 - 2 * helder);
        const decay = duur / (1 + i * damping);
        addPing(out, rate, start, f, decay, level);
        // A second one right next to it makes it shimmer.
        if (ratios.length > 1) addPing(out, rate, start, f * 1.004 + 0.4, decay * 0.8, level / 2);
      });
      if (hammer) addClick(out, rate, start, base * 4, loud * hammer * 9, random);
    });
    return out;
  },

  /** Short tones that shoot up or down. */
  drop: ({ toon, sprong, aantal, tempo, duur }, rate, random, { spread = 0.5, shoot = 0.03 }) => {
    const hits = moments(aantal, tempo, random);
    const out = silence(hits.at(-1)![0] + duur, rate);
    const fade = duur / 7;
    for (const [start, level] of hits) {
      const f = toon * 2 ** ((random() - 0.5) * spread);
      const from = Math.floor(start * rate);
      const to = Math.min(out.length, from + Math.floor(duur * rate));
      let phase = 0;
      for (let n = from; n < to; n++) {
        const t = (n - from) / rate;
        out[n] += Math.sin(phase) * level * Math.min(1, t / 0.002) * Math.exp(-t / fade);
        phase += (TAU * f * 2 ** (sprong * (1 - Math.exp(-t / shoot)))) / rate;
      }
    }
    return out;
  },

  /** A voice that sings syllables: birds, animals, horns and beeps. */
  call: (
    { toon, zwaai, aantal, vlot },
    rate,
    random,
    {
      contour = 'free',
      length = [0.05, 0.18],
      pause = [0.03, 0.13],
      tone = [1],
      vibrato = [5.5, 0],
      trilling = vibrato[1],
      lengte = 1,
      pauze = 1,
      rattle = 0,
      breath = 0,
      spread = 0,
      scale,
      tune,
      rise = 0.3,
      fall = 0.5,
    },
  ) => {
    // An animal repeats itself: a few syllables come back in turn.
    const syllables = Array.from({ length: 1 + Math.floor(random() * 3) }, () => ({
      length: (between(length, random) * lengte) / vlot,
      pause: (between(pause, random) * pauze) / vlot,
      offset: (random() - 0.5) * (contour === 'free' ? 0.6 * zwaai : spread),
      slide: random() < 0.5 ? -1 : 1,
      arch: random() * 2 - 1,
    }));
    const bends = {
      free: (at: number, s: (typeof syllables)[number]) =>
        s.slide * (at - 0.5) + s.arch * Math.sin(Math.PI * at) * 0.5,
      up: (at: number) => at - 0.5,
      down: (at: number) => 0.5 - at,
      arch: (at: number) => Math.sin(Math.PI * at) - 0.5,
      flat: () => 0,
    };
    const sung = Array.from({ length: aantal }, (_, i) => syllables[i % syllables.length]);
    const out = silence(
      sung.reduce((sum, s) => sum + s.length + s.pause, 0),
      rate,
    );
    const wave = waveOf(tone, toon, rate);
    const air = new Sweepable(rate);
    air.tune(toon * 1.5, 2);
    let from = 0;
    sung.forEach((s, i) => {
      const semitones = tune ? tune[i % tune.length] : scale ? pick(scale, random) : 0;
      const samples = Math.floor(s.length * rate);
      let phase = 0;
      let f = toon;
      for (let n = 0; n < samples; n++) {
        const at = n / samples;
        const t = n / rate;
        if (n % 16 === 0)
          f =
            toon *
            2 **
              (semitones / 12 +
                s.offset +
                zwaai * bends[contour](at, s) +
                trilling * Math.sin(TAU * (vibrato[0] || 5.5) * t));
        let v = readWave(wave, phase);
        if (breath) {
          air.next(random() * 2 - 1);
          v = v * (1 - breath) + air.band * breath;
        }
        if (rattle) v *= 0.15 + 0.85 * Math.sin(Math.PI * rattle * t) ** 4;
        out[from + n] = v * swell(at, rise, fall);
        phase += f / rate;
      }
      from += samples + Math.floor(s.pause * rate);
    });
    return out;
  },

  /** A tone that keeps going and pulses: insects, engines and electricity. */
  buzz: (
    { toon, tempo, diepte, duur },
    rate,
    random,
    {
      tone = [1],
      breath = 0,
      breathAt = 4,
      sharp = 1,
      groups,
      drift = 0.03,
      driftRate = 1,
      passing = 0,
      rev = 0,
      rise = 0.25,
      fall = 0.35,
    },
  ) => {
    const out = silence(duur, rate);
    const wave = waveOf(tone, toon, rate);
    const air = new Sweepable(rate);
    const [a, b] = [random() * TAU, random() * TAU];
    let phase = random();
    let f = toon;
    let height = 0;
    for (let n = 0; n < out.length; n++) {
      const t = n / rate;
      const at = n / out.length;
      if (n % 16 === 0) {
        const slow = t * driftRate;
        const wander = drift * (Math.sin(2.3 * slow + a) + 0.5 * Math.sin(5.1 * slow + b));
        f = toon * 2 ** (wander - passing * Math.tanh((at - 0.5) * 9) * 0.5);
        if (rev) f *= 2 ** (rev * (at - 0.5));
        if (breath) air.tune(f * breathAt, 0.8);
        height = passing ? 1 / (1 + ((at - 0.5) * 7) ** 2) : 1;
        height *= swell(at, rise, fall);
        if (groups) {
          const [on, off] = groups;
          const inside = t % (on + off);
          height *= inside < on ? swell(inside / on, 0.1, 0.15) : 0;
        }
      }
      // The pulses speed up together with the pitch.
      const turned = rev
        ? (duur * (2 ** (rev * (at - 0.5)) - 2 ** (-rev / 2))) / (rev * Math.LN2)
        : t;
      const pulse = (0.5 + 0.5 * Math.sin(TAU * tempo * turned)) ** sharp;
      let v = readWave(wave, phase);
      if (breath) {
        air.next(random() * 2 - 1);
        v = v * (1 - breath) + air.band * breath;
      }
      out[n] = v * height * (1 - diepte + diepte * pulse);
      phase += f / rate;
    }
    return out;
  },

  /** Many separate ticks, loose or on a beat. */
  ticks: (
    { toon, dichtheid, duur },
    rate,
    random,
    {
      length = [0.003, 0.015],
      lengte = 1,
      spread = 1,
      noisy = false,
      beat,
      swing = 0,
      clump = 0,
      rise = 0.02,
      fall = 0.05,
    },
  ) => {
    const out = silence(duur + length[1] * lengte, rate);
    const tick = (at: number, loud: number) => {
      const f = toon * 2 ** ((random() - 0.5) * spread);
      const size = between(length, random) * lengte;
      const level = loud * swell(0.001 + (0.998 * at) / duur, rise, fall);
      if (!noisy) return addPing(out, rate, at, f, size, level);
      const filter = new Sweepable(rate);
      filter.tune(f, 1.4);
      const from = Math.floor(at * rate);
      const to = Math.min(out.length, from + Math.ceil(size * rate));
      for (let n = from; n < to; n++) {
        filter.next(random() * 2 - 1);
        out[n] += filter.band * level * (1 - (n - from) / (to - from)) ** 3;
      }
    };
    if (beat) {
      for (let i = 0; i / dichtheid < duur; i++)
        for (const [place, loud] of beat) {
          const at = (i + swung(place, swing)) / dichtheid;
          if (at < duur) tick(at, loud * (0.85 + 0.15 * random()));
        }
    } else {
      // Starting a little way in, so even a short, thin series is never empty.
      let at = Math.min(duur * 0.1, 0.05);
      while (at < duur) {
        tick(at, 0.1 + 0.9 * random() ** 3);
        const wait = -Math.log(1 - random()) / dichtheid;
        // Most ticks follow each other faster, so the others have to wait longer.
        at += clump ? wait * (random() < 0.85 ? 1 - 0.9 * clump : 1 + 5 * clump) : wait;
      }
    }
    return out;
  },

  /** A blow: a low body that sinks in pitch, with a burst of noise on top. */
  thump: (
    { toon, helder, duur, aantal, tempo },
    rate,
    random,
    { beat, swing, spread = 0.1, drift = 1 },
  ) => {
    const hits = moments(aantal, tempo, random, beat, swing);
    const out = silence(hits.at(-1)![0] + duur, rate);
    const fade = duur / 6;
    for (const [start, level] of hits) {
      const f = toon * 2 ** ((random() - 0.5) * spread);
      const filter = new Sweepable(rate);
      filter.tune(200 * 45 ** helder, 0.7);
      const from = Math.floor(start * rate);
      const to = Math.min(out.length, from + Math.floor(duur * rate));
      let phase = 0;
      for (let n = from; n < to; n++) {
        const t = (n - from) / rate;
        filter.next(random() * 2 - 1);
        const body = Math.sin(phase) * Math.exp(-t / fade) * (1 - 0.8 * helder);
        const burst = filter.low * Math.exp(-t / (fade * 0.6)) * (0.3 + helder);
        out[n] += (body + burst) * level * Math.min(1, t / 0.002);
        phase += (TAU * f * 2 ** (drift * Math.exp(-t / 0.03))) / rate;
      }
    }
    return out;
  },

  /** A string: a burst of noise that keeps running around and loses its edge. */
  string: (
    { toon, helder, duur, aantal, tempo },
    rate,
    random,
    { scale = [0], tune, beat, swing, pluck = 0 },
  ) => {
    const hits = moments(aantal, tempo, random, beat, swing);
    const out = silence(hits.at(-1)![0] + duur, rate);
    const soften = 0.5 - 0.42 * helder;
    hits.forEach(([start, level], hit) => {
      const semitones = tune ? tune[hit % tune.length] : pick(scale, random);
      const f = toon * 2 ** (semitones / 12);
      const round = rate / f - soften;
      const size = Math.max(2, Math.floor(round - 0.1));
      const rest = round - size;
      const allpass = (1 - rest) / (1 + rest);
      let line = new Float32Array(size);
      let smooth = 0;
      for (let i = 0; i < size; i++) {
        smooth += (random() * 2 - 1 - smooth) * (0.15 + 0.85 * helder);
        line[i] = smooth;
      }
      // Plucked in the middle, a string has no even overtones.
      const place = Math.round((pluck * size) / 2);
      if (place) line = line.map((v, i) => v - line[(i + place) % size]);
      const keep = 10 ** (-3 / (f * duur));
      const from = Math.floor(start * rate);
      const to = Math.min(out.length, from + Math.floor(duur * rate));
      let [before, input, output] = [0, 0, 0];
      for (let n = from, i = 0; n < to; n++, i = i + 1 === size ? 0 : i + 1) {
        const v = line[i];
        const soft = keep * ((1 - soften) * v + soften * before);
        before = v;
        output = allpass * (soft - output) + input;
        input = soft;
        line[i] = output;
        out[n] += v * level;
      }
    });
    return out;
  },

  /** Voices: a buzzing source through the resonances of a mouth. */
  voice: (
    { toon, klinker, duur },
    rate,
    random,
    {
      chord = [1],
      voices,
      wide,
      talking = false,
      talk = 1,
      melody = 0.5,
      trilling = 0.012,
      breath = 0.04,
      rise = 0.3,
      fall = 0.4,
    },
  ) => {
    const out = silence(duur, rate);
    for (const ratio of voicing(chord, voices, wide)) {
      const base = toon * ratio * 2 ** ((random() - 0.5) * 0.03);
      const wave = waveOf(overtones(Math.max(3, Math.floor(5000 / base)), 1), base, rate);
      const mouth = [0, 1, 2].map(() => new Sweepable(rate));
      const [speed, shift] = [4.6 + 1.2 * random(), random() * TAU];
      let phase = random();
      let f = base;
      let [vowel, wanted] = [klinker, klinker];
      let [pitch, height, target] = [0, talking ? 0 : 1, talking ? random() : 1];
      let next = 0;
      for (let n = 0; n < out.length; n++) {
        const t = n / rate;
        if (n % 32 === 0) {
          if (talking && t > next) {
            next = t + (0.09 + 0.2 * random()) / talk;
            target = random() < 0.25 ? 0 : 0.4 + 0.6 * random();
            wanted = klinker + (random() - 0.5) * 0.9;
            pitch = (random() - 0.5) * melody;
          }
          const step = 32 / rate / 0.03;
          vowel += (wanted - vowel) * step;
          height += (target - height) * step;
          f = base * 2 ** (pitch + (talking ? 0 : trilling * Math.sin(TAU * speed * t + shift)));
          mouth.forEach((m, i) => m.tune(formant(vowel, i), 7 + 2 * i));
        }
        const source = readWave(wave, phase) + breath * (random() * 2 - 1);
        let v = 0;
        for (let i = 0; i < 3; i++) {
          mouth[i].next(source);
          v += mouth[i].band / (i + 1);
        }
        out[n] += v * height;
        phase += f / rate;
      }
    }
    for (let n = 0; n < out.length; n++) out[n] *= swell(n / out.length, rise, fall);
    return out;
  },

  /** One oscillator shaking another: electronic and unearthly. */
  signal: (
    { toon, modulatie, verhouding, sprong, duur, aantal, tempo },
    rate,
    random,
    { swelling = false, spread = 0, beat, swing, scale },
  ) => {
    const hits = moments(aantal, tempo, random, beat, swing);
    const out = silence(hits.at(-1)![0] + duur, rate);
    for (const [start, level] of hits) {
      const semitones = scale ? pick(scale, random) : 0;
      const f = toon * 2 ** (semitones / 12 + (random() - 0.5) * spread);
      const from = Math.floor(start * rate);
      const size = Math.min(out.length - from, Math.floor(duur * rate));
      let [phase, other] = [0, 0];
      for (let n = 0; n < size; n++) {
        const at = n / size;
        const height = swelling ? swell(at, 0.35, 0.5) : Math.min(1, n / 100) * Math.exp(-5 * at);
        out[from + n] +=
          Math.sin(TAU * phase + modulatie * 8 * height * Math.sin(TAU * other)) * height * level;
        const step = Math.min(f * 2 ** (sprong * at), TOP) / rate;
        phase += step;
        other += step * verhouding;
      }
    }
    return out;
  },
} satisfies Record<string, Render>;

export type Family = keyof typeof FAMILIES;

/** Families without high tones, which cost half the work at half the sample rate. */
const HALF: Family[] = ['drone', 'voice'];
export const rateOf = (family: Family, rate: number) => (HALF.includes(family) ? rate / 2 : rate);

/** How loud every hit should be to the ear, and how far its peaks may go. */
const LOUDNESS = 0.09;
const PEAK = 0.8;

/**
 * Loudest 0.4 seconds, weighed like the ear does: low tones count less, tones above
 * about 1500 Hz a bit more. After the broadcast standard ITU-R BS.1770, simplified.
 */
export function loudnessOf(samples: Float32Array, rate: number): number {
  const bass = Math.exp((-TAU * 60) / rate);
  const treble = 1 - Math.exp((-TAU * 1500) / rate);
  const part = Math.round(rate * 0.1);
  const sums: number[] = [];
  let [input, high, low, sum] = [0, 0, 0, 0];
  for (let n = 0; n < samples.length; n++) {
    high = bass * (high + samples[n] - input);
    input = samples[n];
    low += treble * (high - low);
    sum += (low + 1.58 * (high - low)) ** 2;
    if ((n + 1) % part === 0 || n === samples.length - 1) {
      sums.push(sum);
      sum = 0;
    }
  }
  let most = 0;
  for (let i = 0; i < sums.length; i++)
    most = Math.max(most, sums[i] + (sums[i - 1] ?? 0) + (sums[i - 2] ?? 0) + (sums[i - 3] ?? 0));
  return Math.sqrt(most / (4 * part));
}

/** What it takes to make a sound, apart from the numbers you turn. */
export interface Recipe {
  family: Family;
  shape: Shape;
  /** Loudness compared to the other sounds. */
  level: number;
}
/** An order for the worker that computes the sounds. */
export interface RenderJob {
  id: number;
  sound: Recipe;
  values: Values;
  rate: number;
}

/** Numbers in a shape that a knob can move. */
export const TRAIT_KEYS = [
  'rise', 'fall', 'spread', 'gusts', 'drift', 'driftRate', 'darken', 'rattle', 'breath', 'sharp',
  'passing', 'shoot', 'trilling', 'lengte', 'pauze', 'voices', 'wide', 'damping', 'hammer', 'pluck',
  'clump', 'swing', 'talk', 'melody', 'rev', 'flock', 'body', 'bed', 'crackle', 'drive', 'wow',
  'far', 'echoes',
] as const;
export type TraitKey = (typeof TRAIT_KEYS)[number];

const longer = (samples: Float32Array, size: number) => {
  const out = new Float32Array(size);
  out.set(samples);
  return out;
};
const peakOf = (samples: Float32Array) => {
  let peak = 0;
  for (const v of samples) peak = Math.max(peak, Math.abs(v));
  return peak;
};

/** What happens around the sound itself: more of the same, what it stands in, and wear. */
function surround(
  input: Float32Array,
  shape: Shape,
  rate: number,
  random: Random,
  knocks: boolean,
  again: (higher: number) => Float32Array,
): Float32Array {
  const { flock = 1, bed = 0, bedAt = 1500, crackle = 0, crackleAt = 3000, body = 0 } = shape;
  const { bodyAt = 200, drive = 0, wow = 0, far = 0, echoes = 0 } = shape;
  let out = input;

  if (flock > 1) {
    const reach = Math.min(4 * rate, input.length);
    const others = Array.from({ length: Math.round(flock) - 1 }, () => ({
      samples: again(2 ** ((random() - 0.5) * 0.45)),
      from: Math.floor(random() * 0.7 * reach),
      level: 0.45 + 0.5 * random(),
    }));
    out = longer(out, Math.max(out.length, ...others.map((o) => o.from + o.samples.length)));
    for (const { samples, from, level } of others)
      for (let n = 0; n < samples.length; n++) out[from + n] += samples[n] * level;
  }

  if (bed) {
    const filter = new Sweepable(rate);
    filter.tune(bedAt, 0.6);
    const noise = out.map((_, n) => {
      filter.next(random() * 2 - 1);
      return filter.band * swell(n / out.length, 0.15, 0.3);
    });
    const level = (bed * 1.3 * loudnessOf(out, rate)) / loudnessOf(noise, rate);
    out = out.map((v, n) => v + noise[n] * level);
  }

  if (crackle) {
    const cracks = FAMILIES.ticks(
      { toon: crackleAt, dichtheid: 6 + 34 * crackle, duur: (out.length / rate) * 0.95 },
      rate,
      random,
      { noisy: true, spread: 1.6, length: [0.004, 0.025], rise: 0.05, fall: 0.3 },
    );
    const level = (crackle * 2.2 * peakOf(out)) / (peakOf(cracks) || 1);
    out = out.map((v, n) => v + (cracks[n] ?? 0) * level);
  }

  if (body) {
    out = longer(out, out.length + Math.round(0.25 * rate));
    const hollow = [1, 1.93, 3.1].map((ratio) => {
      const filter = new Sweepable(rate);
      filter.tune(bodyAt * ratio, 9);
      return filter;
    });
    // Each resonance passes about as much as it would get from an even spectrum.
    // A tick is too thin to set it going, so it knocks as well.
    const wet = out.map((v) => {
      const push = knocks ? v * (1 + 3 * (random() * 2 - 1)) : v;
      let sum = 0;
      for (const filter of hollow) {
        filter.next(push);
        sum += filter.band;
      }
      return sum;
    });
    const level = (body * 2.2 * loudnessOf(out, rate)) / (loudnessOf(wet, rate) || 1);
    out = out.map((v, n) => v * (1 - 0.6 * body) + wet[n] * level);
  }

  if (drive) {
    const push = (1 + 24 * drive ** 2) / (peakOf(out) || 1);
    out = out.map((v) => Math.tanh(v * push) + 0.25 * drive * Math.tanh(v * push) ** 2);
  }

  if (wow) {
    const [a, b] = [random() * TAU, random() * TAU];
    const before = out;
    out = before.map((_, n) => {
      const t = n / rate;
      const late = 1.3 + Math.sin(TAU * 0.8 * t + a) + 0.12 * Math.sin(TAU * 5.5 * t + b);
      const at = n - 0.016 * wow * rate * late;
      const i = Math.floor(at);
      return i < 0 ? 0 : before[i] + ((before[i + 1] ?? 0) - before[i]) * (at - i);
    });
  }

  if (far) {
    const soft = 1 - Math.exp((-TAU * 14000 * 0.03 ** far) / rate);
    let [one, two] = [0, 0];
    out = out.map((v) => {
      one += soft * (v - one);
      two += soft * (one - two);
      return two;
    });
  }

  if (echoes) {
    const wait = Math.round(0.33 * rate);
    out = longer(out, out.length + 5 * wait);
    let dull = 0;
    // Each echo is an echo of the last one, and duller.
    for (let n = wait; n < out.length; n++) {
      dull += 0.35 * (out[n - wait] - dull);
      out[n] += dull * 0.85 * echoes;
    }
  }
  return out;
}

/** The shape as the knobs have it. */
function turned(shape: Shape, values: Values): Shape {
  const moved = TRAIT_KEYS.filter((name) => name in values).map((name) => [name, values[name]]);
  return { ...shape, ...Object.fromEntries(moved) };
}

/** One hit of a sound, as samples. Every sound comes out about equally loud. */
export function renderSound(
  { family, shape, level }: Recipe,
  values: Values,
  rate: number,
  random: Random = Math.random,
): Float32Array {
  const render: Render = FAMILIES[family];
  const now = turned(shape, values);
  const out = surround(render(values, rate, random, now), now, rate, random, family === 'ticks', (higher) =>
    render({ ...values, toon: values.toon * higher }, rate, random, now),
  );
  const peak = peakOf(out);
  const loud = loudnessOf(out, rate);
  const scale = peak ? level * Math.min(LOUDNESS / loud, PEAK / peak) : 0;
  const fade = Math.min(out.length / 4, Math.round(0.01 * rate));
  for (let n = 0; n < out.length; n++) out[n] *= scale * Math.min(1, (out.length - 1 - n) / fade);
  return out;
}
