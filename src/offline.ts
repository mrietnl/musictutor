import * as Tone from 'tone';

export const SAMPLE_RATE = 44100;

/**
 * Renders what `build` sets up, faster than real time. Unlike Tone.Offline this can
 * run several times at once, each on its own processor core.
 */
export async function renderOffline(
  build: () => void,
  duration: number,
  channelCount: number,
): Promise<Float32Array[]> {
  const live = Tone.getContext();
  const context = new Tone.OfflineContext(channelCount, duration, SAMPLE_RATE);
  Tone.setContext(context);
  try {
    build();
  } finally {
    Tone.setContext(live);
  }
  const buffer = await context.render();
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
    buffer.getChannelData(i),
  );
  context.dispose();
  return channels;
}
