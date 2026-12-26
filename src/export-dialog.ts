import type { App } from './app';
import { totalBars } from './arrange';
import { el } from './controls';
import { midiFile } from './midi-file';
import { renderSong } from './render';
import { scoreOf } from './score';
import { perPart } from './band';

function download(data: BlobPart, type: string, name: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = el('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Turns a title into something every system accepts as a file name. */
export const fileName = (title: string) =>
  title
    .normalize('NFD')
    .replace(/[^\p{L}\p{N} _-]/gu, '')
    .trim()
    .replace(/\s+/g, '-')
    .toLowerCase() || 'nummer';

/** Saving, opening and exporting the song. */
export function createExportDialog(app: App) {
  const title = el('input');
  title.type = 'text';
  title.maxLength = 60;
  title.addEventListener('change', () => {
    app.setTitle(title.value);
    title.value = app.title;
  });
  const name = () => {
    app.setTitle(title.value);
    return fileName(app.title);
  };

  const status = el('p', 'export-status');
  status.setAttribute('role', 'status');
  const say = (message: string) => (status.textContent = message);

  const action = (label: string, explanation: string, run: () => void) => {
    const button = el('button', '', label);
    button.type = 'button';
    button.addEventListener('click', run);
    return { button, row: el('div', 'export-row', button, el('p', '', explanation)) };
  };

  const save = action(
    'Nummer bewaren',
    'Een bestand met alles erin: delen, loops en klanken. Hiermee werk je later of op een andere computer verder.',
    () => {
      download(
        JSON.stringify(app.toFile(), null, 1),
        'application/json',
        `${name()}.musictutor.json`,
      );
      say('Je nummer staat in je downloadmap.');
    },
  );

  const picker = el('input');
  picker.type = 'file';
  picker.accept = '.json,application/json';
  picker.hidden = true;
  picker.addEventListener('change', async () => {
    const file = picker.files?.[0];
    picker.value = '';
    if (!file) return;
    let data: unknown = null;
    try {
      data = JSON.parse(await file.text());
    } catch {
      // Falls through to the message below.
    }
    if (app.openFile(data)) {
      title.value = app.title;
      say(`"${app.title}" is geopend. Met Ongedaan maken krijg je je vorige nummer terug.`);
    } else {
      say(`${file.name} is geen nummer van Musictutor. Er is niets veranderd.`);
    }
  });
  const open = action(
    'Nummer openen',
    'Kies een bestand dat je eerder met Nummer bewaren hebt gemaakt.',
    () => picker.click(),
  );

  const midi = action(
    'MIDI',
    'De noten, voor je eigen muziekprogramma. Elke partij krijgt een eigen spoor. De klanken gaan niet mee.',
    () => {
      const { song } = app;
      const file = midiFile(scoreOf(song), song.bpm, app.title || 'Nummer');
      download(file, 'audio/midi', `${name()}.mid`);
      say('Het MIDI-bestand staat in je downloadmap.');
    },
  );

  const audio = action(
    'Audio (WAV)',
    'Het hele nummer zoals het onder Opbouw klinkt, om te delen of verder te bewerken.',
    async () => {
      const file = name();
      app.looper.stop();
      app.stopPreview();
      audio.button.disabled = true;
      say(`Bezig met ${totalBars(app.song.sections)} maten. Laat dit venster open.`);
      // Lets the browser show the message before the work starts.
      await new Promise((done) => setTimeout(done, 50));
      try {
        const { song } = app;
        const patches = perPart((p) => app.sounds[p].patch);
        download(await renderSong(scoreOf(song), song.bpm, patches), 'audio/wav', `${file}.wav`);
        say('Het audiobestand staat in je downloadmap.');
      } catch (error) {
        console.error(error);
        say('Het audiobestand is niet gelukt. Maak het nummer korter en probeer het opnieuw.');
      } finally {
        audio.button.disabled = false;
      }
    },
  );

  const close = el('button', '', 'Sluiten');
  close.type = 'button';
  const heading = el('h2', '', 'Bewaren en exporteren');
  heading.id = 'export-title';
  const dialog = el(
    'dialog',
    'export',
    heading,
    el('label', 'field', 'Naam', title),
    save.row,
    open.row,
    midi.row,
    audio.row,
    picker,
    status,
    close,
  );
  dialog.setAttribute('aria-labelledby', heading.id);
  close.addEventListener('click', () => dialog.close());

  return {
    dialog,
    open: () => {
      title.value = app.title;
      say('');
      dialog.showModal();
    },
  };
}
