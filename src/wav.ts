/** Loudest point of the file, just under the maximum (-1 dB). */
const PEAK = 0.89;

/** 16-bit WAV, brought to a healthy level. */
export function wavFile(channels: Float32Array[], sampleRate: number): Uint8Array<ArrayBuffer> {
  const frames = channels[0].length;
  let loudest = 0;
  for (const c of channels) for (const v of c) loudest = Math.max(loudest, Math.abs(v));
  const gain = loudest > 0 ? PEAK / loudest : 1;

  const blockSize = channels.length * 2;
  const size = frames * blockSize;
  const view = new DataView(new ArrayBuffer(44 + size));
  const ascii = (at: number, value: string) =>
    [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + size, true);
  ascii(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels.length, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockSize, true);
  view.setUint16(32, blockSize, true);
  view.setUint16(34, 16, true);
  ascii(36, 'data');
  view.setUint32(40, size, true);
  let at = 44;
  for (let i = 0; i < frames; i++)
    for (const c of channels) {
      view.setInt16(at, Math.round(c[i] * gain * 32767), true);
      at += 2;
    }
  return new Uint8Array(view.buffer);
}
