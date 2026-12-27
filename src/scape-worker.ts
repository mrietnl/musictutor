import { type RenderJob, renderSound } from './scape-sounds';

/** Computes sounds next to the page, so the picture keeps moving meanwhile. */
self.addEventListener('message', ({ data }: MessageEvent<RenderJob>) => {
  const samples = renderSound(data.sound, data.values, data.rate);
  const answer = { id: data.id, samples };
  (self as unknown as Worker).postMessage(answer, [samples.buffer]);
});
