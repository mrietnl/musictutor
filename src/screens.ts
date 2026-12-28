import type * as Tone from 'tone';
import { el } from './controls';
import type { SynthEngine } from './engine';
import { tr } from './i18n';

const LOW = 30;
const HIGH = 18000;
const GRID = [100, 1000, 10000];

/** A dark panel to draw on. */
export function screen(title: string, description: string) {
  const canvas = el('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', description);
  const element = el('figure', 'screen', canvas, el('figcaption', '', title));
  /** Matches the canvas to its size on the page and clears it. */
  const begin = () => {
    const ratio = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    }
    const g = canvas.getContext('2d')!;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, w, h);
    return { g, w, h };
  };
  return { element, begin };
}

function readColors() {
  const css = getComputedStyle(document.documentElement);
  return {
    theme: document.documentElement.dataset.theme,
    sound: css.getPropertyValue('--screen-sound'),
    filter: css.getPropertyValue('--screen-filter'),
    grid: css.getPropertyValue('--screen-grid'),
    text: css.getPropertyValue('--screen-text'),
  };
}

let colorsNow: ReturnType<typeof readColors> | null = null;

/** The colours for drawing, read again only after you choose another theme. */
export function screenColors() {
  if (colorsNow?.theme !== document.documentElement.dataset.theme) colorsNow = null;
  return (colorsNow ??= readColors());
}

/** Draws every frame, but only while the panel is on the page. */
function animate(element: HTMLElement, draw: () => void) {
  const frame = () => {
    if (element.offsetParent) draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** Live view of the wave. */
export function waveScreen(current: () => SynthEngine) {
  const wave = screen(tr('Golf|scherm'), tr('De golfvorm van wat je nu hoort'));
  animate(wave.element, () => {
    const { g, w, h } = wave.begin();
    const colors = screenColors();
    g.strokeStyle = colors.grid;
    g.beginPath();
    g.moveTo(0, h / 2);
    g.lineTo(w, h / 2);
    g.stroke();
    const data = current().waveform.getValue();
    const shown = data.length / 2;
    // Start at a rising zero crossing, so the picture stands still.
    let start = 0;
    for (let i = 1; i < shown; i++) {
      if (data[i - 1] < 0 && data[i] >= 0) {
        start = i;
        break;
      }
    }
    g.strokeStyle = colors.sound;
    g.lineWidth = 1.75;
    g.lineJoin = 'round';
    g.beginPath();
    for (let i = 0; i < shown; i++) {
      g.lineTo(
        (i / (shown - 1)) * w,
        h / 2 - Math.max(-1, Math.min(1, data[start + i] * 1.6)) * h * 0.42,
      );
    }
    g.stroke();
  });
  return wave.element;
}

interface SpectrumFrame {
  g: CanvasRenderingContext2D;
  w: number;
  h: number;
  /** Frequency to place on the panel, and back. */
  x: (frequency: number) => number;
  frequency: (px: number) => number;
  /** The outline of what an analyser hears. */
  trace: (analyser: Tone.FFT) => void;
  colors: ReturnType<typeof screenColors>;
}

/** Live view of what sounds from low to high, with `overlay` drawn over it. */
export function liveSpectrum(
  title: string,
  description: string,
  current: () => Tone.FFT | null,
  overlay: (frame: SpectrumFrame) => void,
) {
  const spectrum = screen(title, description);
  animate(spectrum.element, () => {
    const { g, w, h } = spectrum.begin();
    const colors = screenColors();
    const x = (f: number) => (Math.log(f / LOW) / Math.log(HIGH / LOW)) * w;
    const frequency = (px: number) => LOW * (HIGH / LOW) ** (px / w);
    g.font = '11px "Barlow Semi Condensed", sans-serif';
    g.lineWidth = 1;
    for (const f of GRID) {
      g.strokeStyle = colors.grid;
      g.beginPath();
      g.moveTo(x(f), 0);
      g.lineTo(x(f), h);
      g.stroke();
    }

    const trace = (analyser: Tone.FFT) => {
      const bins = analyser.getValue();
      const perBin = analyser.context.sampleRate / 2 / bins.length;
      for (let px = 0; px <= w; px++) {
        // Loudest bin under this pixel, so narrow overtones stay visible.
        const from = Math.round(frequency(px) / perBin);
        const to = Math.max(from, Math.round(frequency(px + 1) / perBin) - 1);
        let level = -Infinity;
        for (let i = from; i <= to && i < bins.length; i++) level = Math.max(level, bins[i]);
        g.lineTo(px, h - Math.max(0, Math.min(1, (level + 100) / 85)) * h);
      }
    };
    const analyser = current();
    if (analyser) {
      g.fillStyle = colors.sound;
      g.globalAlpha = 0.75;
      g.beginPath();
      g.moveTo(0, h);
      trace(analyser);
      g.lineTo(w, h);
      g.fill();
      g.globalAlpha = 1;
    }

    overlay({ g, w, h, x, frequency, trace, colors });

    g.fillStyle = colors.text;
    for (const f of GRID) g.fillText(f < 1000 ? `${f} Hz` : `${f / 1000} kHz`, x(f) + 4, 17);
  });
  return spectrum.element;
}

/** The curve of a filter: how much it lets through from low to high. */
export function drawResponse({ g, w, h, frequency, colors }: SpectrumFrame, db: (f: number) => number) {
  g.strokeStyle = colors.filter;
  g.lineWidth = 2;
  g.beginPath();
  for (let px = 0; px <= w; px += 2) g.lineTo(px, h * 0.42 - (db(frequency(px)) / 70) * h);
  g.stroke();
}

/** Live view of the spectrum, with the curve of a filter over it. */
export function spectrumScreen(
  current: () => SynthEngine,
  responseDb: (f: number, sampleRate: number) => number,
) {
  return liveSpectrum(
    tr('Spectrum en filter'),
    tr('De boventonen van wat je nu hoort, met de filtercurve erover'),
    () => current().spectrum,
    (frame) => {
      const rate = current().waveform.context.sampleRate;
      drawResponse(frame, (f) => responseDb(f, rate));
    },
  );
}
