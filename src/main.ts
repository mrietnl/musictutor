import '@fontsource/barlow-semi-condensed/latin-400.css';
import '@fontsource/barlow-semi-condensed/latin-600.css';
import * as Tone from 'tone';
import { App, type ViewId } from './app';
import { createBetaNotice } from './beta-notice';
import { createArrangeView } from './arrange-view';
import { createElectronicsView } from './electronics-view';
import { createCoach, hasLessons, hasTroubles } from './coach';
import { choice, el } from './controls';
import { FREE_NAMES } from './free';
import { createFreeView } from './free-view';
import { chordTones } from './harmony';
import { createGuide } from './guide';
import { createHarmonyView } from './harmony-view';
import { createExportDialog } from './export-dialog';
import { Keyboard, isTyping } from './keyboard';
import { connectMidi } from './midi';
import { fittingTones } from './modular-hands';
import { Modular } from './modular-player';
import { createHandsBar } from './modular-hands-view';
import { createModularView } from './modular-view';
import { NoteHold } from './notes';
import { PARTS, PART_NAMES, type PartId } from './song';
import { Soundscape } from './scape-player';
import { createScapeView } from './scape-view';
import { createStartView, VIEWS, VIEW_NAMES } from './start-view';
import './themes.css';
import './style.css';
import { createSynthView } from './synth-view';
import { createThemePicker, loadTheme } from './theme';
import { tr } from './i18n';

loadTheme();

const app = new App((part, note, on) => {
  if (app.view === 'vrij') keyboard.highlight(note, on, part);
  else if (part === app.part) {
    keyboard.highlight(note, on);
    electronics.note(note, on);
  }
});

const wake = () => {
  if (Tone.getContext().state !== 'running') void Tone.start();
};
// Browsers only allow sound after a click or key press.
window.addEventListener('pointerdown', wake);
window.addEventListener('keydown', wake);

/* Playing by hand, always with the sound of the active part */

const lit = new Set<number>();
const hold = new NoteHold(
  (note, velocity) => {
    if (app.view === 'modulair') modular.press(note);
    else {
      app.engine.noteOn(note, velocity);
      electronics.note(note, true);
    }
    if (!lit.has(note)) keyboard.highlight(note, true);
    lit.add(note);
    app.setHeld([...lit]);
  },
  (note) => {
    if (app.view === 'modulair') modular.letGo(note);
    else {
      app.engine.noteOff(note);
      electronics.note(note, false);
    }
    if (lit.delete(note)) keyboard.highlight(note, false);
    app.setHeld([...lit]);
  },
);
const range = el('output', 'octave');
const keyboard = new Keyboard(
  (note, source, velocity) => hold.press(note, source, velocity),
  (note, source) => hold.release(note, source),
  (label) => (range.textContent = label),
);
const KEYBOARD_START: Record<PartId, number> = { bas: 24, akkoorden: 48, melodie: 60 };

function usePart(part: PartId) {
  // Let go with the old sound before the new one takes over.
  app.stopPreview();
  hold.releaseSource('');
  keyboard.clear();
  electronics.silence();
  app.setPart(part);
  keyboard.moveTo(KEYBOARD_START[part]);
}

/* MIDI */

const midiButton = el('button', '', tr('MIDI-keyboard koppelen'));
midiButton.type = 'button';
const midiStatus = el('span', 'status');
midiStatus.setAttribute('role', 'status');
if (!('requestMIDIAccess' in navigator)) {
  midiButton.hidden = true;
  midiStatus.textContent = tr('Voor MIDI heb je Chrome, Edge of Firefox nodig');
}
midiButton.addEventListener('click', async () => {
  try {
    await connectMidi(
      (e) => {
        if (e.type === 'on') hold.press(e.note, 'midi', e.velocity);
        else if (e.type === 'off') hold.release(e.note, 'midi');
        else hold.setPedal(e.down);
      },
      (names) => {
        midiStatus.textContent = names.length ? names.join(', ') : tr('Sluit je MIDI-keyboard aan');
        if (!names.length) {
          hold.setPedal(false);
          hold.releaseSource('midi');
        }
      },
    );
    midiButton.hidden = true;
  } catch {
    midiStatus.textContent = tr('Geen toegang tot MIDI. Sta het toe in de browser en probeer opnieuw.');
  }
});

/* Play bar */

const playButton = el('button', 'play', tr('Speel af'));
playButton.type = 'button';
playButton.addEventListener('click', () => {
  if (app.looper.playing) app.looper.stop();
  else app.play();
});
// The song can also start elsewhere on the page, and stops by itself at the end.
let shownPlaying = false;
app.onStep((position) => {
  const playing = position !== null;
  if (!playing) {
    keyboard.clear();
    electronics.silence();
  }
  if (playing === shownPlaying) return;
  shownPlaying = playing;
  playButton.textContent = playing ? tr('Stop') : tr('Speel af');
  playButton.classList.toggle('playing', playing);
});

const partPicker = choice<PartId>({
  label: tr('Partij'),
  items: PARTS.map((id) => ({ id, name: PART_NAMES[id], content: () => PART_NAMES[id] })),
  onChange: usePart,
});

const checkbox = (label: string | Node, checked: boolean, onChange: (checked: boolean) => void) => {
  const input = el('input');
  input.type = 'checkbox';
  input.checked = checked;
  input.addEventListener('change', () => onChange(input.checked));
  return el('label', 'check', input, label);
};
const bassName = el('span', '', PART_NAMES.bas);
const drumsBox = checkbox(tr('Ritme'), app.rhythm, (on) => (app.rhythm = on));
const audible = el(
  'div',
  'audible',
  el('span', '', tr('Hoorbaar')),
  ...PARTS.map((part) =>
    checkbox(part === 'bas' ? bassName : PART_NAMES[part], true, (on) => (app.audible[part] = on)),
  ),
  drumsBox,
);
const repeat = checkbox(tr('Dit deel herhalen'), false, (on) => (app.repeatSection = on));
const solo = checkbox(tr('Alleen deze partij horen'), app.solo, (on) => {
  app.solo = on;
  audible.hidden = on;
});
const latch = checkbox(tr('Noten vasthouden'), false, (on) => hold.setLatch(on));

const octaveButton = (label: string, name: string, step: number) => {
  const button = el('button', '', label);
  button.type = 'button';
  button.setAttribute('aria-label', name);
  button.addEventListener('click', () => keyboard.shift(step));
  return button;
};
const octaves = el(
  'div',
  'octaves',
  octaveButton(tr('Z  lager'), tr('Octaaf lager'), -1),
  range,
  octaveButton(tr('X  hoger'), tr('Octaaf hoger'), 1),
);

/* Page */

const undo = el('button', '', tr('Ongedaan maken'));
const redo = el('button', '', tr('Opnieuw'));
undo.type = redo.type = 'button';
undo.addEventListener('click', () => app.undo());
redo.addEventListener('click', () => app.redo());
const showHistory = () => {
  undo.disabled = !app.canUndo;
  redo.disabled = !app.canRedo;
};
app.onSong(showHistory);
showHistory();
const files = createExportDialog(app);
const filesButton = el('button', '', tr('Bewaren en exporteren'));
filesButton.type = 'button';
filesButton.addEventListener('click', files.open);
const history = el('div', 'history', undo, redo);
window.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || app.onSoundPage) return;
  // Leave undo inside a text or number field to the browser.
  if (isTyping(e.target)) return;
  const key = e.key.toLowerCase();
  if (key !== 'z' && key !== 'y') return;
  if (app.view === 'start') return;
  e.preventDefault();
  if (app.view === 'soundscaping') {
    if (key === 'z' && !e.shiftKey) soundscape.undo();
    return;
  }
  if (app.view === 'modulair') {
    if (key === 'z' && !e.shiftKey) modular.undo();
    return;
  }
  if (app.view === 'vrij') {
    if (key === 'z' && !e.shiftKey) app.undoFree();
    return;
  }
  if (key === 'y' || e.shiftKey) app.redo();
  else app.undo();
});

const arrange = createArrangeView(app, (loop) => {
  app.useLoop(loop);
  useView('harmonie');
});
const harmony = createHarmonyView(app);
const synth = createSynthView(app);
const electronics = createElectronicsView(app);
const free = createFreeView(app);
const soundscape = new Soundscape();
const scape = createScapeView(soundscape);
const modular = new Modular();
const modularView = createModularView(modular);
const markChord = () =>
  keyboard.mark(
    app.view === 'vrij'
      ? chordTones(app.free.key, app.free.chord)
      : app.view === 'modulair'
        ? fittingTones(modular.rig, modular.hand)
        : [],
  );
app.onFree(markChord);
modular.onChange(() => {
  if (app.view !== 'modulair') return;
  markChord();
  keyboard.element.hidden = !modular.piano;
});

const guide = createGuide();
const start = createStartView((view) => {
  useView(view);
  window.scrollTo(0, 0);
});

const handsBar = createHandsBar(modular);
const playbar = el(
  'div',
  'playbar',
  ...[playButton, handsBar, partPicker.element, repeat, solo, audible, latch, octaves],
);
const stage = el(
  'div',
  'stage',
  playbar,
  keyboard.element,
);

function useView(view: ViewId) {
  const wasFree = app.view === 'vrij';
  const wasModular = app.view === 'modulair';
  // Modulair has a synth of its own for your hands, so let go with the one that plays now.
  if (wasModular !== (view === 'modulair')) hold.releaseSource('');
  if (view !== app.view) coach.leave();
  app.setView(view);
  viewPicker.show(view);
  guide.show(view);
  help.hidden = view === 'start';
  lessonsButton.hidden = !hasLessons(view);
  troubleButton.hidden = !hasTroubles(view);
  // Each part has its own colour, and its own address for the back button.
  document.body.dataset.view = view;
  if (viewInAddress() !== view) location.hash = view;
  const onFree = view === 'vrij';
  if (onFree !== wasFree) {
    keyboard.setWide(onFree);
    // In the playground your own hands play the melody sound.
    if (onFree) partPicker.show('melodie');
    usePart(onFree ? 'melodie' : app.part);
    markChord();
  }
  const onSound = app.onSoundPage;
  const onSong = view === 'opbouw';
  const onScape = view === 'soundscaping';
  const onModular = view === 'modulair';
  const onStart = view === 'start';
  if (onModular !== wasModular) {
    if (onModular) modular.enter();
    else modular.leave();
    if (!onFree) keyboard.moveTo(onModular ? KEYBOARD_START.melodie : KEYBOARD_START[app.part]);
    markChord();
  }
  if (!onScape) soundscape.stop();
  start.hidden = !onStart;
  playbar.hidden = onStart;
  arrange.hidden = !onSong;
  harmony.element.hidden = view !== 'harmonie';
  free.hidden = !onFree;
  scape.hidden = !onScape;
  modularView.hidden = !onModular;
  // This one plays by itself.
  stage.hidden = onScape;
  handsBar.hidden = !onModular;
  playButton.hidden = onModular;
  synth.hidden = view !== 'synthesizer';
  electronics.element.hidden = view !== 'elektronica';
  solo.hidden = !onSound;
  for (const e of [latch, octaves, keyboard.element])
    e.hidden = !onSound && !onFree && !onStart && !onModular;
  // In Modulair you choose whether the keys are there. The letters always play.
  if (onModular) keyboard.element.hidden = !modular.piano;
  history.hidden = onSound || onFree || onScape || onModular || onStart;
  repeat.hidden = !onSong;
  partPicker.element.hidden = onSong || onFree || onModular;
  // The playground has its own list of rhythms.
  drumsBox.hidden = onFree;
  bassName.textContent = (onFree ? FREE_NAMES : PART_NAMES).bas;
  audible.hidden = onSong || onModular || (onSound && app.solo);
  if (view === 'harmonie') harmony.shown();
}
const coach = createCoach(app, (view, part) => {
  // Repeating one section would keep you from ever reaching the next.
  if (view === 'opbouw') {
    app.repeatSection = false;
    repeat.querySelector('input')!.checked = false;
  }
  if (view !== app.view) useView(view);
  if (part && part !== app.part) {
    partPicker.show(part);
    usePart(part);
  }
});
const lessonsButton = el('button', '', tr('Lessen'));
const troubleButton = el('button', '', tr('Ik loop vast'));
lessonsButton.type = troubleButton.type = 'button';
lessonsButton.addEventListener('click', coach.showLessons);
troubleButton.addEventListener('click', coach.showTroubles);
/** Help with the page you are on, so not in the bar for the whole app. */
const help = el('div', 'help', guide.button, lessonsButton, troubleButton);
help.setAttribute('role', 'group');
help.setAttribute('aria-label', tr('Hulp bij dit onderdeel'));

const viewPicker = choice<ViewId>({
  label: tr('Onderdeel'),
  className: 'views',
  items: VIEWS.map((id) => ({ id, name: VIEW_NAMES[id], content: () => VIEW_NAMES[id] })),
  onChange: useView,
});

/** The view after the # in the address, or the start page. */
function viewInAddress(): ViewId {
  const wanted = location.hash.slice(1);
  return VIEWS.find((view) => view === wanted) ?? 'start';
}
window.addEventListener('hashchange', () => {
  if (viewInAddress() !== app.view) useView(viewInAddress());
});

const themes = el('div', 'theme-panel', createThemePicker());
themes.popover = 'auto';
const themeButton = el('button', 'theme-button', tr('Thema'));
themeButton.type = 'button';
themeButton.popoverTargetElement = themes;

document
  .querySelector('#app')!
  .append(
    el(
      'header',
      '',
      el('h1', '', 'Musictutor'),
      history,
      el('div', 'midi', midiStatus, midiButton, filesButton, themeButton),
      viewPicker.element,
    ),
    createBetaNotice(),
    themes,
    files.dialog,
    help,
    coach.element,
    guide.element,
    start,
    arrange,
    harmony.element,
    synth,
    electronics.element,
    free,
    scape,
    modularView,
    stage,
  );

partPicker.show(app.part);
keyboard.moveTo(KEYBOARD_START[app.part]);
useView(viewInAddress());
