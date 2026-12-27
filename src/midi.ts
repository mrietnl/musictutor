import { tr } from './i18n';

export type MidiEvent =
  | { type: 'on'; note: number; velocity: number }
  | { type: 'off'; note: number }
  | { type: 'pedal'; down: boolean };

export function parseMidi(data: ArrayLike<number>): MidiEvent | null {
  const [status, a, b] = [data[0], data[1], data[2]];
  switch (status & 0xf0) {
    case 0x90:
      // Many keyboards send "note on" with velocity 0 instead of "note off".
      return b > 0 ? { type: 'on', note: a, velocity: b / 127 } : { type: 'off', note: a };
    case 0x80:
      return { type: 'off', note: a };
    case 0xb0:
      return a === 64 ? { type: 'pedal', down: b >= 64 } : null;
    default:
      return null;
  }
}

/** Listens to every connected MIDI input, also ones plugged in later. */
export async function connectMidi(
  onEvent: (event: MidiEvent) => void,
  onDevices: (names: string[]) => void,
): Promise<void> {
  const access = await navigator.requestMIDIAccess();
  const refresh = () => {
    const inputs = [...access.inputs.values()].filter((i) => i.state === 'connected');
    for (const input of inputs) {
      input.onmidimessage = (message) => {
        const event = message.data && parseMidi(message.data);
        if (event) onEvent(event);
      };
    }
    onDevices(inputs.map((i) => i.name ?? tr('MIDI-keyboard')));
  };
  access.onstatechange = refresh;
  refresh();
}
