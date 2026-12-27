import { type RenderJob, renderSound } from './scape-sounds';
import ScapeWorker from './scape-worker?worker&inline';

type Order = Omit<RenderJob, 'id'>;

/** Hands sounds to a worker, or computes them here when the browser refuses one. */
export class Renderer {
  private worker: Worker | null = null;
  private count = 0;
  private waiting = new Map<number, { order: Order; done: (samples: Float32Array) => void }>();

  constructor() {
    try {
      this.worker = new ScapeWorker();
      this.worker.addEventListener('message', ({ data }) => {
        this.waiting.get(data.id)?.done(data.samples);
        this.waiting.delete(data.id);
      });
      this.worker.addEventListener('error', () => this.giveUp());
    } catch {
      this.giveUp();
    }
  }

  private giveUp() {
    this.worker = null;
    this.waiting.forEach(({ order, done }) => done(this.here(order)));
    this.waiting.clear();
  }

  private here = ({ sound, values, rate }: Order) => renderSound(sound, values, rate);

  render(order: Order): Promise<Float32Array> {
    const { worker } = this;
    if (!worker) return Promise.resolve(this.here(order));
    return new Promise((done) => {
      const id = ++this.count;
      this.waiting.set(id, { order, done });
      worker.postMessage({ id, ...order } satisfies RenderJob);
    });
  }
}
