import { about } from './scape';
import { type SoundGroup, pitchOf, soundOf } from './scape-catalog';
import type { Hit, Soundscape } from './scape-player';
import { SCENES, type Scene, type SceneId } from './scape-scenes';
import { FILL_VERTEX, PULSES, SPARK_FRAGMENT, SPARK_VERTEX, pictureFragment } from './scape-shader';
import { language, tr } from './i18n';

type Color = [number, number, number];

/** What a sound looks like. */
type Kind =
  | 'glow'
  | 'rain'
  | 'gust'
  | 'lightning'
  | 'ripple'
  | 'ember'
  | 'bird'
  | 'eyes'
  | 'firefly'
  | 'ring'
  | 'notes'
  | 'mist'
  | 'window'
  | 'traffic'
  | 'spark'
  | 'comet';

const KINDS: Record<SoundGroup, Kind> = {
  'Diep en laag': 'glow',
  Weer: 'gust',
  Water: 'ripple',
  'Vuur en aarde': 'ember',
  Vogels: 'bird',
  Dieren: 'eyes',
  Insecten: 'firefly',
  'Metaal en glas': 'ring',
  Instrumenten: 'notes',
  Stemmen: 'mist',
  'Mensen en huis': 'window',
  'Stad en reizen': 'traffic',
  Machines: 'spark',
  'Ruimte en elektronisch': 'comet',
};
const SPECIAL_KINDS: Record<string, Kind> = {
  gerommel: 'lightning',
  donderslag: 'lightning',
  regen: 'rain',
  motregen: 'rain',
  tentregen: 'rain',
  hagel: 'rain',
  glinster: 'notes',
  engelen: 'notes',
  zand: 'gust',
  bladeren: 'gust',
  vuurwerk: 'notes',
  walvis: 'ripple',
  dolfijn: 'ripple',
};
/** Lights per second, and the share of the length of a sound in which they appear. */
const RATES: Record<Kind, number> = {
  glow: 5,
  rain: 260,
  gust: 26,
  lightning: 0,
  ripple: 12,
  ember: 34,
  bird: 0,
  eyes: 0,
  firefly: 7,
  ring: 14,
  notes: 26,
  mist: 7,
  window: 2,
  traffic: 9,
  spark: 60,
  comet: 5,
};

interface Spark {
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: Color;
  /** Chance of its own, for wandering and flapping. */
  own: number;
}
interface Source {
  kind: Kind;
  x: number;
  y: number;
  left: number;
  owed: number;
  color: Color;
  strength: number;
}
interface Pulse {
  x: number;
  y: number;
  age: number;
  power: number;
  life: number;
  color: Color;
}

const MOST_SPARKS = 2600;
const BANDS = 128;
/** Seconds between two flashes at least. More often is dangerous for some people. */
const FLASH_GAP = 1.5;
/** The same for how a picture jumps at a sound. */
const JUMP_GAP = 0.45;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const blend = (a: Color, b: Color, t: number) => a.map((v, i) => mix(v, b[i], t)) as Color;
const random = (low: number, high: number) => mix(low, high, Math.random());

/** From red for low tones, by way of green, to violet for high ones. */
function colorOf(pitch: number): Color {
  const h = 0.02 + pitch * 0.76;
  return [0, 2 / 3, 1 / 3].map((shift) => {
    const v = Math.abs((((h + shift) % 1) + 1) % 1 - 0.5) * 6 - 1;
    return 0.35 + 0.65 * Math.min(1, Math.max(0, v));
  }) as Color;
}
/** Tone to height: 0 for 30 Hz, 1 for 12 kHz. */
const heightOf = (hz: number) => Math.min(1, Math.max(0, Math.log(hz / 30) / Math.log(400)));

function program(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const result = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(result, shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost())
      throw new Error(gl.getShaderInfoLog(shader) ?? 'shader');
  }
  // The same place in every picture, so they can share one shape.
  gl.bindAttribLocation(result, 0, 'corner');
  gl.linkProgram(result);
  const places = new Map<string, WebGLUniformLocation | null>();
  const uniform = (name: string) => {
    if (!places.has(name)) places.set(name, gl.getUniformLocation(result, name));
    return places.get(name)!;
  };
  return { program: result, uniform };
}

type Program = ReturnType<typeof program>;

/** Draws the picture of the landscape, moved by the sounds. */
class Painter {
  private readonly gl: WebGL2RenderingContext;
  /** Made when a picture is first needed. */
  private readonly pictures = new Map<SceneId, Program>();
  private readonly sparkProgram: Program;
  private readonly landShape: WebGLVertexArrayObject;
  private readonly sparkShape: WebGLVertexArrayObject;
  private readonly sparkBuffer: WebGLBuffer;
  private readonly sparkData = new Float32Array(MOST_SPARKS * 8);
  private readonly bands = new Float32Array(BANDS);
  private readonly bandBytes = new Uint8Array(BANDS);
  private levels: Color = [0, 0, 0];
  private sparks: Spark[] = [];
  private sources: Source[] = [];
  private pulses: Pulse[] = [];
  private flash = 0;
  private lastFlash = -10;
  /** 0 to 1: how much the picture jumps at a sound that just started. */
  private jump = 0;
  private jumping = 0;
  private lastJump = -10;
  private place: SceneId;
  /** 0 is dark, for the change to another picture. */
  private dim = 0;
  private time = random(0, 200);
  private quality = 1;
  private slow = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly player: Soundscape,
    /** For people who asked their computer for less movement. */
    private readonly calm: boolean,
  ) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
    if (!gl) throw new Error('WebGL2 ontbreekt');
    this.gl = gl;
    this.place = player.scape.scene;
    this.prepare(this.place);

    this.landShape = gl.createVertexArray();
    gl.bindVertexArray(this.landShape);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.sparkProgram = program(gl, SPARK_VERTEX, SPARK_FRAGMENT);
    this.sparkShape = gl.createVertexArray();
    this.sparkBuffer = gl.createBuffer();
    gl.bindVertexArray(this.sparkShape);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sparkBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.sparkData.byteLength, gl.DYNAMIC_DRAW);
    for (const [name, offset] of [['spark', 0], ['tint', 16]] as const) {
      const place = gl.getAttribLocation(this.sparkProgram.program, name);
      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, 4, gl.FLOAT, false, 32, offset);
    }

    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    for (const zoom of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, zoom, gl.LINEAR);
  }

  private prepare(id: SceneId) {
    if (!this.pictures.has(id))
      this.pictures.set(id, program(this.gl, FILL_VERTEX, pictureFragment(SCENES[id].code)));
  }

  private get scene(): Scene {
    return SCENES[this.place];
  }

  /** Turns a sound into light, where you hear it: left to right, and low to high. */
  hit({ sound, values, pan, seconds }: Hit) {
    const { group } = soundOf(sound);
    const kind = SPECIAL_KINDS[sound] ?? KINDS[group];
    const pitch = heightOf(pitchOf(sound, values));
    const color = blend(colorOf(pitch), this.scene.light, 0.35);
    const strength = 0.35 + 0.65 * values.volume;
    if (this.time - this.lastJump > JUMP_GAP) {
      this.lastJump = this.time;
      this.jumping = strength * (this.calm ? 0.3 : 1);
    }
    const x = pan * 0.8;
    const y = 0.32 + 0.55 * pitch;
    const pulse = (more: Partial<Pulse> = {}) =>
      this.pulse({ x, y, age: 0, power: strength, life: 2.5, color, ...more });
    const emit = (share = 0.85) =>
      this.sources.push({ kind, x, y, left: seconds * share, owed: 1, color, strength });

    switch (kind) {
      case 'glow':
        pulse({ y: 0.3, life: Math.min(9, seconds), power: strength * 1.3 });
        emit();
        break;
      case 'lightning':
        this.lightning(strength, x);
        break;
      case 'ripple':
        pulse({ y: this.scene.floor, life: 4, power: strength });
        emit();
        break;
      case 'bird':
        this.flock(x, y, color, seconds);
        break;
      case 'eyes':
        this.eyes(x, color, seconds);
        pulse({ y: 0.3, power: strength * 0.5 });
        break;
      case 'ring':
      case 'comet':
        pulse({ life: 3 });
        emit(0.5);
        break;
      case 'notes':
        pulse({ power: strength * 0.7, life: 2 });
        emit();
        break;
      default:
        pulse({ power: strength * 0.5 });
        emit();
    }
    if (this.sources.length > 40) this.sources.shift();
  }

  private pulse(pulse: Pulse) {
    this.pulses.push(pulse);
    if (this.pulses.length > PULSES) this.pulses.shift();
  }

  private lightning(strength: number, x: number) {
    this.pulse({ x, y: 0.75, age: 0, power: strength, life: 1.2, color: [0.7, 0.8, 1] });
    if (this.calm || this.time - this.lastFlash < FLASH_GAP) return;
    this.lastFlash = this.time;
    this.flash = 0.4 * strength;
    // A bolt: a chain of lights that wanders down to the mountains.
    let place = x;
    for (let y = 0.98; y > 0.36; y -= 0.012) {
      place += random(-0.018, 0.018);
      this.add({ kind: 'lightning', x: place, y, life: random(0.25, 0.5), size: 0.03, color: [0.8, 0.88, 1] });
    }
  }

  private flock(x: number, y: number, color: Color, seconds: number) {
    const way = x > 0 ? -1 : 1;
    const count = 3 + Math.floor(random(0, 6));
    for (let i = 0; i < count; i++)
      this.add({
        kind: 'bird',
        x: x - way * random(0.1, 0.35),
        y: y + random(-0.07, 0.07),
        vx: way * random(0.1, 0.17),
        vy: random(-0.01, 0.02),
        life: random(3, 5) + Math.min(3, seconds),
        size: 0.022,
        color,
      });
  }

  private eyes(x: number, color: Color, seconds: number) {
    const y = random(0.05, 0.13) + this.scene.floor * 0.75;
    const own = Math.random();
    for (const side of [-0.011, 0.011])
      this.add({ kind: 'eyes', x: x + side, y, life: 1.5 + Math.min(4, seconds), size: 0.021, color, own });
  }

  private add(spark: Partial<Spark> & Pick<Spark, 'kind' | 'x' | 'y' | 'color'>) {
    if (this.sparks.length >= MOST_SPARKS || !this.scene.sparks) return;
    this.sparks.push({ vx: 0, vy: 0, age: 0, life: 2, size: 0.02, own: Math.random(), ...spark });
  }

  /** One new light of a source that is still sounding. */
  private spawn({ kind, x, y, color, strength }: Source) {
    const { floor, light } = this.scene;
    const near = (size: number) => x + random(-size, size);
    switch (kind) {
      case 'glow':
        return this.add({ kind, x: random(-1, 1), y: random(0.1, 0.35), vy: random(0.01, 0.04), life: random(2, 4), size: random(0.05, 0.13), color });
      case 'rain':
        return this.add({ kind, x: random(-1.05, 1.05), y: 1.02, vx: -0.05, vy: -random(0.9, 1.5), life: 1.3, size: random(0.02, 0.05), color: blend(color, [0.7, 0.85, 1], 0.7) });
      case 'gust':
        return this.add({ kind, x: random(-1.2, 0.4), y: random(0.1, 0.8), vx: random(0.35, 0.8), life: random(1.2, 2.4), size: random(0.12, 0.3), color });
      case 'ripple':
        return this.add({ kind, x: near(0.18), y: floor * random(0.7, 1), vx: random(-0.04, 0.04), vy: random(0.08, 0.24), life: random(0.7, 1.5), size: random(0.006, 0.016), color });
      case 'ember':
        return this.add({ kind, x: near(0.09), y: random(0.16, 0.24), vx: random(-0.03, 0.03), vy: random(0.06, 0.24), life: random(1.5, 3.8), size: random(0.006, 0.018), color: [1, random(0.3, 0.7), 0.12] });
      case 'firefly':
        return this.add({ kind, x: near(0.4), y: random(0.12, 0.5), life: random(2.5, 5), size: random(0.012, 0.024), color: blend(color, [0.8, 1, 0.3], 0.6) });
      case 'ring': {
        const a = random(0, 2 * Math.PI);
        return this.add({ kind, x: x + 0.04 * Math.cos(a), y: y + 0.07 * Math.sin(a), vx: 0.05 * Math.cos(a), vy: 0.09 * Math.sin(a), life: random(1, 2.6), size: random(0.006, 0.016), color });
      }
      case 'notes':
        return this.add({ kind, x: near(0.25), y: y + random(-0.16, 0.16), vx: random(-0.02, 0.02), vy: random(0.02, 0.09), life: random(1.2, 3), size: random(0.008, 0.026), color });
      case 'mist':
        return this.add({ kind, x: near(0.35), y: random(0.2, 0.42), vx: random(-0.04, 0.04), vy: random(0.01, 0.05), life: random(3, 6), size: random(0.16, 0.36), color });
      case 'window':
        return this.add({ kind, x: near(0.3), y: random(0.14, 0.27), life: random(2, 5), size: random(0.012, 0.02), color: blend(color, [1, 0.75, 0.35], 0.7) });
      case 'traffic': {
        const way = Math.random() < 0.5 ? -1 : 1;
        return this.add({ kind, x: -way * 1.05, y: floor + (way > 0 ? 0.015 : 0.03), vx: way * random(0.25, 0.5), life: 6, size: 0.04, color: way > 0 ? [1, 0.25, 0.15] : [1, 0.95, 0.8] });
      }
      case 'spark':
        return this.add({ kind, x, y: 0.4, vx: random(-0.3, 0.3), vy: random(0.05, 0.4), life: random(0.5, 1.3), size: random(0.005, 0.013), color: [1, random(0.55, 0.9), 0.35] });
      case 'comet':
        return this.add({ kind, x: near(0.6), y: random(0.65, 1), vx: random(0.2, 0.5) * (x > 0 ? -1 : 1), vy: -random(0.05, 0.16), life: random(0.8, 1.8), size: 0.05 * strength, color: blend(color, light, 0.4) });
    }
  }

  private listen(passed: number) {
    const analyser = this.player.spectrum;
    if (analyser) {
      const bins = analyser.getValue();
      const perBin = analyser.context.sampleRate / 2 / bins.length;
      for (let i = 0; i < BANDS; i++) {
        const low = 30 * 500 ** (i / BANDS);
        const from = Math.max(1, Math.floor(low / perBin));
        const to = Math.max(from, Math.floor((low * 500 ** (1 / BANDS)) / perBin));
        let level = -Infinity;
        for (let n = from; n <= to && n < bins.length; n++) level = Math.max(level, bins[n]);
        const wanted = Math.min(1, Math.max(0, (level + 95) / 70));
        const speed = wanted > this.bands[i] ? 14 : 2.5;
        this.bands[i] += (wanted - this.bands[i]) * Math.min(1, passed * speed);
      }
    }
    const part = (from: number, to: number) => {
      let sum = 0;
      for (let i = from; i < to; i++) sum += this.bands[i] ** 2;
      return Math.min(1, Math.sqrt(sum / (to - from)));
    };
    this.levels = [part(0, 38), part(38, 88), part(88, BANDS)];
    for (let i = 0; i < BANDS; i++) this.bandBytes[i] = this.bands[i] * 255;
  }

  private move(passed: number) {
    for (const source of this.sources) {
      source.left -= passed;
      source.owed += passed * RATES[source.kind] * (this.calm ? 0.4 : 1);
      for (; source.owed >= 1; source.owed--) this.spawn(source);
    }
    this.sources = this.sources.filter((s) => s.left > 0);
    for (const p of this.pulses) p.age += passed;
    this.pulses = this.pulses.filter((p) => p.age < p.life);
    this.flash *= Math.exp(-passed * 5);
    this.jumping *= Math.exp(-passed * 4);
    this.jump += (this.jumping - this.jump) * Math.min(1, passed * 14);

    for (const s of this.sparks) {
      s.age += passed;
      s.x += s.vx * passed;
      s.y += s.vy * passed;
      if (s.kind === 'spark') s.vy -= 0.7 * passed;
      if (s.kind === 'ripple') s.vy -= 0.35 * passed;
      if (s.kind === 'ember') s.vx += Math.sin(s.age * 3 + s.own * 20) * 0.06 * passed;
      if (s.kind === 'bird') s.y += Math.sin(s.age * 2 + s.own * 9) * 0.03 * passed;
      if (s.kind === 'firefly') {
        s.x += Math.sin(s.age * 1.3 + s.own * 40) * 0.05 * passed;
        s.y += Math.cos(s.age * 1.7 + s.own * 60) * 0.06 * passed;
      }
    }
    this.sparks = this.sparks.filter((s) => s.age < s.life && Math.abs(s.x) < 1.4 && s.y > -0.1);
  }

  /** How bright a light is at this moment of its life. */
  private brightness(s: Spark) {
    const at = s.age / s.life;
    const fade = Math.min(1, at * 8, (1 - at) * 2.5);
    switch (s.kind) {
      case 'firefly':
        return fade * (0.25 + 0.75 * Math.sin(s.age * (3 + 3 * s.own) + s.own * 9) ** 2);
      case 'eyes':
        // Both eyes blink together, because they share their chance.
        return (s.age * 0.6 + s.own) % 1 < 0.06 ? 0 : Math.min(1, fade * 1.4);
      case 'mist':
        return fade * 0.1;
      case 'glow':
        return fade * 0.18;
      case 'gust':
        return fade * 0.13;
      case 'rain':
        return 0.45;
      default:
        return fade;
    }
  }

  private sparksToData(aspect: number) {
    let n = 0;
    const put = (x: number, y: number, size: number, stretch: number, c: Color, a: number) => {
      if (n >= MOST_SPARKS) return;
      this.sparkData.set([x, y * 2 - 1, size, stretch, ...c, a], n++ * 8);
    };
    for (const s of this.sparks) {
      const a = this.brightness(s);
      if (s.kind === 'bird') {
        // Two wings that flap, with a short trail of light behind them.
        const flap = Math.sin(s.age * (9 + 4 * s.own) + s.own * 9);
        for (const side of [-1, 1])
          for (const at of [0.2, 0.45, 0.7, 1]) {
            // Bent in the middle, like the wings of a gull.
            const lift = (Math.sin(at * 2.4) * 0.7 + at * flap * 0.8) * 0.014;
            put(s.x + (side * at * 0.017) / aspect, s.y + lift, s.size * (0.75 - 0.4 * at), 0, s.color, a);
          }
        for (let i = 1; i < 7; i++)
          put(s.x - s.vx * i * 0.05, s.y - s.vy * i * 0.05, s.size * 0.7, 0, s.color, (a * 0.3) / i);
      } else {
        const flat = s.kind === 'gust' || s.kind === 'traffic' || s.kind === 'comet';
        put(s.x, s.y, s.size, s.kind === 'rain' ? 1 : flat ? -1 : 0, s.color, a);
      }
    }
    return n;
  }

  /** Follows the size of the window, with fewer pixels on a computer that cannot keep up. */
  private fit(passed: number) {
    const { canvas } = this;
    this.slow = this.slow * 0.95 + passed * 0.05;
    if (this.slow > 1 / 27 && this.quality > 0.3) {
      this.quality *= 0.85;
      this.slow = 1 / 45;
    }
    const wide = canvas.clientWidth * (canvas.ownerDocument.defaultView?.devicePixelRatio ?? 1);
    const scale = (this.quality * Math.min(1, 1920 / wide) * wide) / Math.max(1, canvas.clientWidth);
    const w = Math.max(2, Math.round(canvas.clientWidth * scale));
    const h = Math.max(2, Math.round(canvas.clientHeight * scale));
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    return { w, h };
  }

  frame(passed: number) {
    const { gl, player } = this;
    if (gl.isContextLost()) return;
    this.time += passed * (this.calm ? 0.4 : 1);
    this.listen(passed);
    this.move(passed);
    const { w, h } = this.fit(passed);

    // The old picture goes dark and its lights go out, then the new one appears.
    const { scene } = player.scape;
    const leaving = scene !== this.place;
    this.dim = Math.min(1, Math.max(0, this.dim + passed * (leaving ? -3 : 1.4)));
    if (leaving && !this.dim) {
      this.prepare(scene);
      this.place = scene;
      this.sources = [];
      this.sparks = [];
      // This picture may be lighter work than the last one.
      this.quality = Math.min(1, this.quality * 1.4);
    }
    const { sparks } = this.scene;

    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    const { program: picture, uniform } = this.pictures.get(this.place)!;
    gl.useProgram(picture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, BANDS, 1, 0, gl.RED, gl.UNSIGNED_BYTE, this.bandBytes);
    gl.uniform2f(uniform('size'), w, h);
    gl.uniform1f(uniform('time'), this.time);
    gl.uniform1f(uniform('hit'), this.jump);
    gl.uniform1f(uniform('dim'), this.dim);
    gl.uniform1f(uniform('glows'), sparks);
    gl.uniform3fv(uniform('levels'), this.levels);
    gl.uniform1f(uniform('flash'), this.flash);
    // Some effects also show in the picture.
    const { lofi, vervorming, phaser } = player.scape.effects;
    gl.uniform1f(uniform('blocks'), lofi.on ? 1 + (lofi.values.mix * h) / (22 * lofi.values.trappen) : 0);
    gl.uniform1f(uniform('glitch'), vervorming.on && !this.calm ? vervorming.values.mix : 0);
    gl.uniform1f(uniform('hue'), phaser.on ? phaser.values.mix : 0);
    const pulses = new Float32Array(PULSES * 4);
    const colors = new Float32Array(PULSES * 4);
    this.pulses.forEach((p, i) => {
      const at = p.age / p.life;
      pulses.set([p.x, p.y, p.age, p.power * Math.min(1, p.age * 12) * (1 - at) ** 2], i * 4);
      colors.set([...p.color, 1], i * 4);
    });
    gl.uniform4fv(uniform('pulses'), pulses);
    gl.uniform4fv(uniform('colors'), colors);
    gl.bindVertexArray(this.landShape);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const count = this.sparksToData(w / h / 2);
    if (!count) return;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(this.sparkProgram.program);
    gl.uniform1f(this.sparkProgram.uniform('scale'), h);
    gl.uniform1f(this.sparkProgram.uniform('power'), sparks * this.dim);
    gl.bindVertexArray(this.sparkShape);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sparkBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.sparkData, 0, count * 8);
    gl.drawArrays(gl.POINTS, 0, count);
  }
}

const STYLE = `
  html, body { margin: 0; height: 100%; background: #05080c; overflow: hidden; }
  canvas { display: block; width: 100vw; height: 100vh; }
  p, button { font: 600 16px/1.3 'Barlow Semi Condensed', 'Segoe UI', sans-serif; color: #fff; }
  p { position: fixed; left: 28px; bottom: 24px; margin: 0; font-size: 26px; text-shadow: 0 1px 12px #000; }
  button { position: fixed; right: 24px; bottom: 24px; padding: 8px 14px; background: rgb(5 8 12 / 0.55); border: 1px solid rgb(255 255 255 / 0.5); border-radius: 6px; cursor: pointer; }
  button:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
  p, button { transition: opacity 0.6s; }
  .quiet p, .quiet button:not(:focus-visible) { opacity: 0; }
  .quiet { cursor: none; }`;

/** Opens the picture in a window of its own, for instance for a second screen. */
export class VisualWindow {
  private view: Window | null = null;
  private painter: Painter | null = null;

  constructor(
    private readonly player: Soundscape,
    /** Tells whether the window is open, and what went wrong if it is not. */
    private readonly onState: (open: boolean, problem?: string) => void,
  ) {
    player.onHit((hit) => this.painter?.hit(hit));
    // Without this page there is nothing left to draw.
    window.addEventListener('pagehide', () => this.view?.close());
  }

  toggle() {
    if (this.view && !this.view.closed) return this.view.close();
    const view = window.open('', '', 'popup,width=1280,height=720');
    if (!view) {
      this.onState(false, tr('Je browser hield het venster tegen. Sta pop-ups toe voor deze pagina.'));
      return;
    }
    try {
      this.fill(view);
    } catch {
      view.close();
      this.painter = null;
      this.onState(false, tr('Het beeld heeft WebGL2 nodig, en dat staat in deze browser uit.'));
      return;
    }
    this.view = view;
    this.onState(true);
  }

  private fill(view: Window) {
    const { document: page } = view;
    page.title = tr('Musictutor beeld');
    page.documentElement.lang = language;
    const style = page.createElement('style');
    style.textContent = STYLE;
    page.head.append(style);
    const canvas = page.createElement('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', tr('Een landschap van licht dat meebeweegt met het geluid'));
    const name = page.createElement('p');
    const full = page.createElement('button');
    full.type = 'button';
    full.textContent = tr('Volledig scherm');
    page.body.append(canvas, name, full);

    const calm = view.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.painter = new Painter(canvas, this.player, calm);

    const switchFull = () => {
      if (page.fullscreenElement) void page.exitFullscreen();
      else page.documentElement.requestFullscreen().catch(() => {});
    };
    full.addEventListener('click', switchFull);
    canvas.addEventListener('dblclick', switchFull);
    view.addEventListener('keydown', (e) => {
      if (e.key.toLowerCase() === 'f') switchFull();
    });
    page.addEventListener('fullscreenchange', () => {
      full.textContent = page.fullscreenElement ? tr('Volledig scherm uit') : tr('Volledig scherm');
    });

    // The name and the button step aside when you only watch.
    let awakeUntil = 0;
    const wake = () => (awakeUntil = performance.now() + 3500);
    view.addEventListener('pointermove', wake);
    view.addEventListener('keydown', wake);
    wake();

    let last = 0;
    let shownName = '';
    const frame = (now: number) => {
      if (view.closed || this.view !== view) return;
      this.painter?.frame(last ? Math.min(0.1, (now - last) / 1000) : 0.016);
      last = now;
      const current = about(this.player.library).name;
      if (current !== shownName) {
        shownName = name.textContent = current;
        wake();
      }
      page.body.classList.toggle('quiet', performance.now() > awakeUntil);
      view.requestAnimationFrame(frame);
    };
    view.requestAnimationFrame(frame);
    view.addEventListener('pagehide', () => {
      this.view = null;
      this.painter = null;
      this.onState(false);
    });
  }
}
