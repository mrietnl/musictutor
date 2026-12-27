/** How a sound changes, in numbers: roughly what an ear would notice. Used by the tests. */
const EDGES = [60, 150, 350, 800, 1800, 4000, 8000];
const FRAMES = 200;
/** Speeds at which a sound can pulse or sway, in Hz. */
const PACES = [0.7, 1.5, 3, 6, 12, 25, 50];

const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);

/** How strongly a course moves at each pace. */
function paces(course: number[]) {
  const average = mean(course);
  let slow = PACES.map(() => 0);
  const energy = PACES.map(() => 0);
  for (const v of course) {
    const next = slow.map((s, i) => s + (1 - Math.exp((-2 * Math.PI * PACES[i]) / FRAMES)) * (v - average - s));
    next.forEach((s, i) => (energy[i] += (s - (next[i - 1] ?? 0)) ** 2));
    slow = next;
  }
  return energy.map((e) => Math.sqrt(e / Math.max(1, course.length)));
}

const quantiles = (list: number[]) => {
  const sorted = [...list].sort((a, b) => a - b);
  return [0.05, 0.25, 0.5, 0.75, 0.95, 0.99].map((q) => sorted[Math.floor(q * sorted.length)] ?? 0);
};

function listen(samples: Float32Array, rate: number) {
  const size = Math.round(rate / FRAMES);
  const soft = EDGES.map((edge) => 1 - Math.exp((-2 * Math.PI * edge) / rate));
  const low = EDGES.map(() => 0);
  const bands = Array.from({ length: EDGES.length + 1 }, () => 0);
  const loud: number[] = [];
  const color: number[] = [];
  const attack: number[] = [];
  let before = 0;
  for (let from = 0; from + size <= samples.length; from += size) {
    let [power, change] = [0, 0];
    for (let n = from; n < from + size; n++) {
      const v = samples[n];
      power += v * v;
      change += (v - before) ** 2;
      before = v;
      let under = 0;
      for (let i = 0; i < low.length; i++) {
        low[i] += soft[i] * (v - low[i]);
        bands[i] += (low[i] - under) ** 2;
        under = low[i];
      }
      bands[EDGES.length] += (v - under) ** 2;
    }
    loud.push(10 * Math.log10(power / size + 1e-6));
    const bright = Math.log2(Math.sqrt(change / (power + 1e-9)) + 1e-4);
    if (from < 0.04 * rate) attack.push(bright);
    if (power / size > 1e-5) color.push(bright);
  }
  const total = bands.reduce((a, b) => a + b, 1e-9);
  return {
    tone: bands.map((b) => 10 * Math.log10(b / total + 3e-4)),
    loud: quantiles(loud),
    color: quantiles(color),
    pulse: paces(loud),
    sway: paces(color),
    attack,
  };
}

const most = (a: number[], b: number[], step: number) =>
  Math.max(...a.map((v, i) => Math.abs(v - b[i]))) / step;

/** Which part of a sound changed, and by how much; from about 1 it is easy to hear. */
export function differences(one: Float32Array, other: Float32Array, rate: number) {
  const [a, b] = [listen(one, rate), listen(other, rate)];
  return {
    tone: most(a.tone, b.tone, 3),
    loud: most(a.loud, b.loud, 4),
    color: most(a.color, b.color, 0.25),
    pulse: most(a.pulse, b.pulse, 1),
    sway: most(a.sway, b.sway, 0.05),
    attack: most(a.attack, b.attack, 0.5),
    length: Math.abs(Math.log2(one.length / other.length)) * 4,
  };
}
