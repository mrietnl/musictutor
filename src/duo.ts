import { tr } from './i18n';

export type Random = () => number;
export const pick = <T>(items: readonly T[], random: Random) =>
  items[Math.floor(random() * items.length)];

export const DUO_IDS = ['vraag', 'echo', 'spiegel', 'rits', 'estafette', 'accenten'] as const;
export type DuoId = (typeof DUO_IDS)[number];

/** Ways for two hands to listen to each other. */
export const DUOS: Record<DuoId, { name: string; text: string }> = {
  vraag: {
    name: tr('Vraag en antwoord'),
    text: tr('Rechts vraagt iets, links antwoordt in hetzelfde ritme.'),
  },
  echo: { name: tr('Echo'), text: tr('Links speelt rechts na, lager en iets later.') },
  spiegel: { name: tr('Spiegel'), text: tr('Gaat rechts omhoog, dan gaat links omlaag, en andersom.') },
  rits: { name: tr('Rits'), text: tr('Rechts speelt precies in de gaten die links openlaat.') },
  estafette: { name: tr('Estafette'), text: tr('Eén lijn, die de handen aan elkaar doorgeven.') },
  accenten: { name: tr('Accenten'), text: tr('Beide handen slaan samen, met verrassende gaten ertussen.') },
};

const MELODY = ['m1', 'm2', 'm3', 'm4', 'm5'];
/** The same three chord tones for each hand, low to high. */
const LEFT = ['a1', 'a3', 'a5'];
const RIGHT = ['m1', 'm3', 'm5'];
const BLOCK = LEFT;

const clamp = (n: number, max: number) => Math.min(max, Math.max(0, n));
/** Positions on a ladder, moving by these steps at a time and turning back at the ends. */
function walk(length: number, top: number, steps: number[], random: Random): number[] {
  let at = Math.floor(random() * (top + 1));
  return Array.from({ length }, () => {
    const now = at;
    const step = pick(steps, random);
    at = at + step < 0 || at + step > top ? clamp(at - step, top) : at + step;
    return now;
  });
}

const MAKERS: Record<DuoId, (random: Random) => string[]> = {
  vraag(random) {
    const rhythm = pick(
      [
        [0, 1, 2],
        [0, 2, 3],
        [0, 1, 3],
        [0, 2],
        [0, 1, 2, 3],
      ],
      random,
    );
    const asks = walk(rhythm.length, 4, [-1, 1, 1, 2], random);
    // A question ends in the air, the answer comes home.
    asks[asks.length - 1] = pick([1, 3, 4], random);
    const answers = walk(rhythm.length, 2, [-1, 1], random);
    answers[answers.length - 1] = 0;
    return [
      'b1 0',
      ...rhythm.map((column, i) => `${MELODY[asks[i]]} ${column}`),
      ...rhythm.map((column, i) => `${LEFT[answers[i]]} ${column + 4}`),
    ];
  },
  echo(random) {
    const rhythm = pick(
      [
        [0, 2, 4],
        [0, 1, 4],
        [0, 2, 3],
        [0, 1, 2],
        [0, 3, 4],
      ],
      random,
    );
    const line = walk(rhythm.length, 2, [-1, 1, 1], random);
    const later = pick([1, 2, 3], random);
    return [
      'b1 0',
      ...rhythm.map((column, i) => `${RIGHT[line[i]]} ${column}`),
      ...rhythm.map((column, i) => `${LEFT[line[i]]} ${column + later}`),
    ];
  },
  spiegel(random) {
    const rhythm = pick(
      [
        [0, 2, 4, 6],
        [0, 3, 6],
        [0, 2, 3, 6],
        [0, 1, 4, 5],
        [0, 3, 4, 7],
      ],
      random,
    );
    const line = walk(rhythm.length, 2, [-1, 1], random);
    return [
      'b1 0',
      ...rhythm.flatMap((column, i) => [
        `${RIGHT[line[i]]} ${column}`,
        `${LEFT[2 - line[i]]} ${column}`,
      ]),
    ];
  },
  rits(random) {
    const left = pick(
      [
        [0, 3, 6],
        [0, 2, 5],
        [0, 3, 4, 7],
        [0, 4, 6],
      ],
      random,
    );
    const free = [0, 1, 2, 3, 4, 5, 6, 7].filter((c) => !left.includes(c));
    const line = walk(free.length, 4, [-1, -1, 1, 1, 2], random);
    return [
      'b1 0',
      ...left.flatMap((c) => (c === 0 && random() < 0.5 ? [] : BLOCK.map((id) => `${id} ${c}`))),
      ...free.map((column, i) => `${MELODY[line[i]]} ${column}`),
    ];
  },
  estafette(random) {
    const up = pick(
      [
        ['a1', 'a3', 'a5', 'm1', 'm3', 'm5'],
        ['a1', 'a5', 'm1', 'm2', 'm3', 'm5'],
        ['a3', 'a5', 'm1', 'm3', 'm4', 'm5'],
      ],
      random,
    );
    const down = [...up].reverse();
    const line = pick(
      [
        [...up, pick(['m4', 'm3'], random)],
        [...down, 'b5'],
        // Up and back again, over fewer rungs.
        [up[0], up[2], up[4], up[5], up[4], up[2], up[0]],
        [down[0], down[2], down[4], down[5], down[4], down[2], down[0]],
      ],
      random,
    );
    return ['b1 0', ...line.map((id, i) => `${id} ${i + 1}`)];
  },
  accenten(random) {
    const hits = pick(
      [
        [0, 3, 6],
        [0, 3, 4, 6],
        [0, 2, 5],
        [0, 1, 4, 7],
        [0, 3, 5],
      ],
      random,
    );
    const line = walk(hits.length, 4, [-1, 1, 2, -2], random);
    return hits.flatMap((column, i) => [
      `${i % 2 ? 'b5' : 'b1'} ${column}`,
      ...BLOCK.map((id) => `${id} ${column}`),
      `${MELODY[line[i]]} ${column}`,
    ]);
  },
};

/** Both hands at once, as a list of "tone moment". Every call gives another variation. */
export const playDuo = (id: DuoId, random: Random) => new Set(MAKERS[id](random));
