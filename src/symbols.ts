/** Drawings for the diagrams on the page Elektronica, as pieces of SVG. */

export interface Text {
  title: string;
  text: string;
  tryThis: string;
}

type Area = [x: number, y: number, width: number, height: number];

/** A clickable part, with an invisible area big enough for a finger. */
export const part = (name: string, [x, y, w, h]: Area, drawing: string) =>
  `<g class="part" data-part-name="${name}" tabindex="0" role="button">
    <rect class="hit" x="${x}" y="${y}" width="${w}" height="${h}" rx="5"/>${drawing}</g>`;

export const wire = (path: string, className = '') =>
  `<path class="wire ${className}" d="${path}"/>`;

export const joint = (x: number, y: number) =>
  `<circle class="joint" cx="${x}" cy="${y}" r="2.5"/>`;

type Anchor = 'start' | 'middle' | 'end';
export const label = (x: number, y: number, text: string, anchor: Anchor = 'middle') =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}">${text}</text>`;
/** Text that follows the knobs. */
export const reading = (x: number, y: number, name: string, anchor: Anchor = 'middle') =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}" data-reading="${name}"></text>`;

export const METER_HEIGHT = 34;
/** A bar that shows signal number `index`. */
export const meter = (x: number, y: number, index: number) =>
  `<rect class="meter" x="${x}" y="${y}" width="7" height="${METER_HEIGHT}"/>
   <rect class="charge" data-level="${index}" data-top="${y}" x="${x}" y="${y}" width="7" height="${METER_HEIGHT}"/>`;

/** Drawn only while signal number `index` has this value. */
export const when = (index: number, value: number, drawing: string) =>
  `<g data-when="${index}:${value}">${drawing}</g>`;

/** A dashed control wire with an arrow at the end. */
export const control = (path: string, x: number, y: number, to: 'op' | 'neer' | 'rechts') =>
  wire(path, 'signal') +
  `<path class="arrow" d="M${x} ${y}${
    { op: 'l-4 8h8z', neer: 'l-4 -8h8z', rechts: 'l-8 -4v8z' }[to]
  }"/>`;

/** Fades along with signal number `index`: faint at 0, full at 1. */
export const glow = (index: number, drawing: string) => `<g data-glow="${index}">${drawing}</g>`;

export const terminal = (name: 'ingang' | 'uitgang', x: number, y: number) =>
  part(
    name,
    [x - 12, y - 17, 24, 34],
    `<circle class="terminal ${name === 'uitgang' ? 'out' : ''}" cx="${x}" cy="${y}" r="4"/>`,
  );

/** Lying down from x to x + 32, with its wires left to the caller. */
export const resistor = (x: number, y: number, name = 'weerstand') =>
  part(
    name,
    [x - 6, y - 17, 44, 34],
    `<rect class="body" x="${x}" y="${y - 6}" width="32" height="12"/>`,
  );
/** Standing up from y to y + 32. */
export const standingResistor = (x: number, y: number, name = 'weerstand') =>
  part(
    name,
    [x - 17, y - 4, 34, 40],
    `<rect class="body" x="${x - 6}" y="${y}" width="12" height="32"/>`,
  );

export const ground = (x: number, y: number) =>
  part(
    'aarde',
    [x - 14, y - 7, 28, 24],
    `<path class="plate" d="M${x - 9} ${y}H${x + 9}M${x - 5.5} ${y + 5}H${x + 5.5}M${x - 2} ${y + 10}H${x + 2}"/>`,
  );

/** From a node at y down to ground, 62 lower, with a meter for signal number `index`. */
export const capacitor = (x: number, y: number, index: number) =>
  wire(`M${x} ${y}V${y + 34}M${x} ${y + 42}V${y + 62}`) +
  part(
    'condensator',
    [x - 14, y + 20, 40, 32],
    `<path class="plate" d="M${x - 11} ${y + 34}H${x + 11}M${x - 11} ${y + 42}H${x + 11}"/>${meter(x + 16, y + 21, index)}`,
  ) +
  ground(x, y + 62) +
  joint(x, y);

/** Two rings, 32 high, with the current going down. */
export const currentSource = (x: number, y: number, name = 'stroombron') =>
  part(
    name,
    [x - 17, y - 3, 34, 38],
    `<circle class="body" cx="${x}" cy="${y + 11}" r="10"/><circle class="body" cx="${x}" cy="${y + 21}" r="10"/>`,
  );

export const supply = (x: number, y: number) =>
  part(
    'voeding',
    [x - 14, y - 20, 28, 26],
    `<path class="plate" d="M${x - 9} ${y}H${x + 9}"/><text x="${x}" y="${y - 6}" text-anchor="middle">+</text>`,
  );

/** A triangle of 24 long with its tip at x, pointing left or right. */
export const triangleBody = (tip: number, y: number, to: 'links' | 'rechts') => {
  const base = to === 'links' ? tip + 24 : tip - 24;
  return `<path class="body" d="M${base} ${y - 16}V${y + 16}L${tip} ${y}Z"/>`;
};

/** A box that stands for something explained elsewhere, with a small picture in it. */
export const block = (name: string, x: number, y: number, glyph: string) =>
  part(
    name,
    [x - 3, y - 19, 50, 38],
    `<rect class="body" x="${x}" y="${y - 16}" width="44" height="32" rx="3"/>
     <path class="glyph" transform="translate(${x + 6} ${y - 9})" d="${glyph}"/>`,
  );
export const GLYPHS = {
  zaagtand: 'M0 18L10 0V18L21 0V18L32 0',
  driehoek: 'M0 18L8 0L24 18L32 0',
  toets: 'M2 0H30V18H2ZM11 0V18M21 0V18',
  envelope: 'M0 18L6 0L13 9H22L32 18',
};
