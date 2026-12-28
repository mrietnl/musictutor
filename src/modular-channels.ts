/** The order of the mixer channels. */
import type { Rig } from './modular';
import { CHANNELS } from './modular-modules';

type Mixer = Pick<Rig, 'cables' | 'knobs' | 'mute' | 'solo'>;

/** Moves everything up, so that the channels in use are 1, 2, 3 and on, without a gap. */
export function closeGaps<T extends Mixer>(rig: T): T {
  const isUsed = (n: number) => rig.cables.some((c) => c.to === `mix.${n}`);
  /** The old channels in their new order. */
  const order = [...CHANNELS.filter(isUsed), ...CHANNELS.filter((n) => !isUsed(n))];
  if (order.every((n, i) => n === CHANNELS[i])) return rig;
  const moved = new Map(order.map((n, i) => [`mix.${n}`, `mix.${CHANNELS[i]}`]));
  return {
    ...rig,
    cables: rig.cables.map((c) => ({ ...c, to: moved.get(c.to) ?? c.to })),
    knobs: {
      ...rig.knobs,
      mix: Object.fromEntries(
        order.map((n, i) => [`kanaal${CHANNELS[i]}`, rig.knobs.mix[`kanaal${n}`]]),
      ),
    },
    mute: order.map((n) => rig.mute[n - 1]),
    solo: order.map((n) => rig.solo[n - 1]),
  };
}
