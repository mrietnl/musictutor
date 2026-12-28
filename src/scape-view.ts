import { createBackingStrip } from './backing-view';
import { choice, el, knob } from './controls';
import {
  BEATS,
  BUSY,
  type Busy,
  FLOWS,
  MOST_LAYERS,
  about,
  addLandscape,
  addSound,
  changeLayer,
  chooseEffect,
  freeName,
  isFlow,
  layerOf,
  openLandscape,
  removeLandscape,
  removeSound,
  renameLandscape,
  resetLandscape,
  rollScape,
  setEffect,
  setSetting,
  setValue,
} from './scape';
import { SOUNDS, SOUND_GROUPS, groupedKnobs, knobsOf, pitchOf, soundOf } from './scape-catalog';
import { EFFECTS, EFFECT_IDS, type Effect, type EffectId, ROOM, isEffect, settingsOf } from './scape-effects';
import type { KnobSpec } from './scape-knobs';
import { LANDSCAPES, LANDSCAPE_GROUPS } from './scape-landscapes';
import type { Hit, Soundscape } from './scape-player';
import { SCENES, SCENE_IDS, isScene } from './scape-scenes';
import type { Values } from './scape-sounds';
import { VisualWindow } from './scape-visual';
import { liveSpectrum } from './screens';
import { low, tr } from './i18n';

/** Milliseconds that a hit stays lit. */
const LIT = 900;

const button = (label: string, onClick: () => void, className = '') => {
  const b = el('button', className, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
};

/** A knob that follows a value elsewhere. */
function boundKnob(options: {
  spec: KnobSpec;
  /** What it belongs to, for screen readers. */
  owner: string;
  value: () => number | undefined;
  onChange: (value: number) => void;
}) {
  const { spec, owner, value, onChange } = options;
  let shown = NaN;
  const control = knob({
    label: spec.label,
    name: `${owner}, ${low(spec.label)}`,
    range: spec.range,
    format: spec.format,
    resetTo: () => spec.start,
    help: spec.help,
    onChange: (v) => {
      // Showing this again would undo the small steps between two whole numbers.
      shown = v;
      onChange(v);
    },
  });
  const refresh = () => {
    const v = value();
    if (v !== undefined && v !== shown) control.show(v);
    shown = v ?? NaN;
  };
  return { element: control.element, refresh };
}

const BUSY_NAMES: Record<Busy, string> = {
  rustig: tr('Rustig'),
  normaal: tr('Normaal'),
  druk: tr('Druk'),
};

/** Landscapes of sounds that chance plays, each sound with its own knobs. */
export function createScapeView(player: Soundscape) {
  /* The bar that stays in reach */

  const play = button(tr('Start'), () => (player.playing ? player.stop() : player.start()), 'play');
  const busy = choice<Busy>({
    label: tr('Drukte'),
    items: (Object.keys(BUSY) as Busy[]).map((id) => {
      const name = BUSY_NAMES[id];
      return { id, name, content: () => name };
    }),
    onChange: (b) => player.change({ ...player.scape, busy: b }),
  });
  const dice = button(tr('Dobbel alle klanken'), () =>
    player.change(
      rollScape(
        player.scape,
        player.scape.layers.map((l) => l.sound),
      ),
    ),
  );
  dice.title = tr('Geef elk geluid een nieuw karakter. Tempo, plaats en volume blijven staan.');
  const back = button(tr('Stap terug'), () => player.undo());
  const problem = el('p', 'status');
  problem.setAttribute('role', 'status');
  const visual = new VisualWindow(player, (open, message = '') => {
    picture.textContent = open ? tr('Sluit het beeld') : tr('Beeld in eigen venster');
    problem.textContent = message;
  });
  const picture = button(tr('Beeld in eigen venster'), () => visual.toggle());

  /* The landscape you are in */

  const title = el('h2');
  const name = el('input');
  name.type = 'text';
  name.maxLength = 40;
  name.setAttribute('aria-label', tr('Naam van je landschap'));
  name.addEventListener('change', () =>
    player.setLibrary(renameLandscape(player.library, name.value)),
  );
  const text = el('p', 'usage');
  const reset = button(tr('Zet terug'), () => player.setLibrary(resetLandscape(player.library)));
  reset.title = tr('Maak dit landschap weer zoals het was');
  const copy = button(tr('Maak een kopie'), () => {
    const { library } = player;
    const copied = freeName(library, tr('{0} (kopie)', about(library).name));
    player.setLibrary(addLandscape(library, copied, player.scape));
  });
  const remove = button(tr('Verwijder landschap'), () =>
    player.setLibrary(removeLandscape(player.library)),
  );
  remove.title = tr('Met Stap terug krijg je het weer terug');

  const pick = (hint: string, options: [string, string][], onPick: (value: string) => void) => {
    const select = el('select');
    select.append(...options.map(([value, label]) => new Option(label, value)));
    select.title = hint;
    select.addEventListener('change', () => onPick(select.value));
    return select;
  };
  const flow = pick(tr('Hoe het toeval de geluiden verdeelt'), Object.entries(FLOWS), (value) => {
    if (isFlow(value)) player.change({ ...player.scape, flow: value });
  });
  const beat = pick(
    tr('Laat geluiden op de tel beginnen'),
    BEATS.map((b) => [String(b), b ? tr('{0} per minuut', b) : tr('Los')]),
    (value) => player.change({ ...player.scape, beat: Number(value) }),
  );
  const scene = pick(
    tr('Wat je ziet in het eigen venster'),
    SCENE_IDS.map((id) => [id, SCENES[id].name]),
    (value) => {
      if (isScene(value)) player.change({ ...player.scape, scene: value });
    },
  );

  const backing = createBackingStrip(
    () => player.backing,
    (change) => player.setBacking(change),
    () =>
      player.scape.beat
        ? tr('Speelt op {0} per minuut, net als je geluiden. Dat kies je bij Maat.', player.tempo)
        : tr('Speelt op {0} per minuut. Kies een Maat om je geluiden mee te laten lopen.', player.tempo),
  );

  /* Three panels, of which one can be open */

  const panels: { toggle: HTMLButtonElement; panel: HTMLElement }[] = [];
  const openPanel = (wanted: HTMLElement | null) => {
    for (const { toggle, panel } of panels) {
      panel.hidden = panel !== wanted;
      toggle.setAttribute('aria-expanded', String(!panel.hidden));
    }
  };
  const addPanel = (label: string, panel: HTMLElement) => {
    const toggle = button(label, () => openPanel(panel.hidden ? panel : null), 'opens');
    panels.push({ toggle, panel });
    return toggle;
  };

  const own = el('div', 'chips');
  const ownGroup = el('section', '', el('h3', '', tr('Van jezelf')), own);
  const chips = LANDSCAPES.map(({ id, name: label, text: hint }) => {
    const chip = button(label, () => player.setLibrary(openLandscape(player.library, id)));
    chip.title = hint;
    return { id, chip };
  });
  const startEmpty = () => {
    player.setLibrary(addLandscape(player.library, freeName(player.library, tr('Nieuw landschap'))));
    openPanel(soundPanel);
    search.focus();
  };
  const landscapePanel = el(
    'div',
    'scape-panel',
    ownGroup,
    ...LANDSCAPE_GROUPS.map((group) =>
      el(
        'section',
        '',
        el('h3', '', tr(group)),
        el(
          'div',
          'chips',
          ...LANDSCAPES.flatMap((l, i) => (l.group === group ? [chips[i].chip] : [])),
        ),
      ),
    ),
  );

  const search = el('input');
  search.type = 'text';
  search.placeholder = tr('Bijvoorbeeld regen of klok');
  const nothing = el('p', 'usage', tr('Geen geluid gevonden. Probeer een ander woord.'));
  const items = SOUNDS.map(({ id, name: label, text: hint, group }) => {
    const add = button(label, () => {
      if (layerOf(player.scape, id)) return player.change(removeSound(player.scape, id));
      player.change(addSound(player.scape, id));
      if (layerOf(player.scape, id)) player.tryOut(id);
    });
    add.title = hint;
    const listen = button('▶', () => player.hit(id));
    listen.setAttribute('aria-label', tr('{0} beluisteren', label));
    listen.title = tr('Beluister zonder toe te voegen');
    const words = `${label} ${hint} ${tr(group)}`.toLowerCase();
    return { id, group, add, words, element: el('span', 'sound-chip', add, listen) };
  });
  const soundGroups = SOUND_GROUPS.map((group) => {
    const mine = items.filter((i) => i.group === group);
    const element = el(
      'section',
      '',
      el('h3', '', tr(group)),
      el('div', 'chips', ...mine.map((i) => i.element)),
    );
    return { element, mine };
  });
  const find = () => {
    const wanted = search.value.trim().toLowerCase();
    for (const item of items) item.element.hidden = !item.words.includes(wanted);
    for (const { element, mine } of soundGroups) element.hidden = mine.every((i) => i.element.hidden);
    nothing.hidden = soundGroups.some((g) => !g.element.hidden);
  };
  search.addEventListener('input', find);
  const room = el('p', 'usage');
  const soundPanel = el(
    'div',
    'scape-panel',
    el('div', 'settings', el('label', 'field', tr('Zoek'), search), room),
    nothing,
    ...soundGroups.map((g) => g.element),
  );
  find();

  /* Effects over the whole landscape */

  const refreshers: (() => void)[] = [];
  const effectCard = (
    effect: Effect,
    values: () => Values,
    change: (values: Values, what: string) => void,
    onOff?: { on: () => boolean; set: (on: boolean) => void },
  ) => {
    const knobs = effect.knobs.map((spec) =>
      boundKnob({
        spec,
        owner: effect.name,
        value: () => values()[spec.key],
        onChange: (v) => change({ [spec.key]: v }, `${effect.name} ${spec.key}`),
      }),
    );
    refreshers.push(...knobs.map((k) => k.refresh));
    const heading = el('h2', '', effect.name);
    const head = el('div', 'scape-head');
    const card = el(
      'section',
      'module scape-card',
      head,
      el('p', 'usage', effect.text),
      el('div', 'scape-knobs', ...knobs.map((k) => k.element)),
    );
    if (onOff) {
      const box = el('input');
      box.type = 'checkbox';
      box.addEventListener('change', () => onOff.set(box.checked));
      head.append(el('label', 'check', box, heading));
      refreshers.push(() => {
        box.checked = onOff.on();
        card.classList.toggle('off', !box.checked);
      });
    } else head.append(heading);
    return card;
  };
  const effectPanel = el(
    'div',
    'scape-panel scape-cards',
    effectCard(
      ROOM,
      () => player.scape.room,
      (v, what) => player.change({ ...player.scape, room: { ...player.scape.room, ...v } }, what),
    ),
    ...EFFECT_IDS.map((id) =>
      effectCard(
        EFFECTS[id],
        () => player.scape.effects[id].values,
        // Turning a knob of an effect that is off switches it on: you want to hear it.
        (values, what) => player.change(setEffect(player.scape, id, { on: true, values }), what),
        {
          on: () => player.scape.effects[id].on,
          set: (on) => player.change(setEffect(player.scape, id, { on })),
        },
      ),
    ),
  );

  const openLandscapes = addPanel(tr('Landschappen ({0})', LANDSCAPES.length), landscapePanel);
  const openSounds = addPanel(tr('Geluid toevoegen ({0})', SOUNDS.length), soundPanel);
  const openEffects = addPanel(tr('Na-effecten'), effectPanel);
  openPanel(null);

  /* Where every sound sits, lit up while chance plays it */

  const hits = new Map<string, { at: number; frequency: number }>();
  const spectrum = liveSpectrum(
    tr('Van laag naar hoog'),
    tr('Alles wat nu klinkt, van lage tonen links tot hoge tonen rechts'),
    () => player.spectrum,
    ({ g, w, h, x, colors }) => {
      const now = performance.now();
      g.strokeStyle = g.fillStyle = colors.filter;
      const marks = player.scape.layers
        .map(({ sound, on, values }) => {
          const hit = hits.get(sound);
          const glow = hit ? Math.max(0, 1 - (now - hit.at) / LIT) : 0;
          return { sound, on, glow, px: x(hit && glow ? hit.frequency : pitchOf(sound, values)) };
        })
        .sort((a, b) => a.px - b.px);
      marks.forEach(({ sound, on, glow, px }, i) => {
        g.globalAlpha = on || glow ? 0.5 + 0.5 * glow : 0.25;
        g.lineWidth = 1.5 + 3 * glow;
        g.beginPath();
        g.moveTo(px, 26);
        g.lineTo(px, h);
        g.stroke();
        // Neighbours can come close together, so names take turns in height.
        if (w > 700) g.fillText(soundOf(sound).name, px + 6, 38 + (i % 4) * 16);
      });
      g.globalAlpha = 1;
    },
  );

  /* One card for each sound, made when you first need it */

  const makeCard = (id: string) => {
    const { name: label, text: hint } = soundOf(id);
    const layer = () => layerOf(player.scape, id);
    const on = el('input');
    on.type = 'checkbox';
    on.addEventListener('change', () =>
      player.change(changeLayer(player.scape, id, { on: on.checked })),
    );
    const roll = button(tr('Dobbel'), () => {
      player.change(rollScape(player.scape, [id]));
      player.tryOut(id);
    });
    roll.setAttribute('aria-label', tr('{0} dobbelen', label));
    const listen = button(tr('Hoor'), () => player.hit(id));
    listen.setAttribute('aria-label', tr('{0} één keer horen', label));
    const away = button('×', () => player.change(removeSound(player.scape, id)));
    away.setAttribute('aria-label', tr('{0} weghalen', label));
    away.title = tr('Haal weg uit dit landschap');

    const effect = el('select');
    effect.append(
      new Option(tr('Geen'), ''),
      ...EFFECT_IDS.map((e) => new Option(EFFECTS[e].name, e)),
    );
    effect.addEventListener('change', () => {
      const chosen = isEffect(effect.value) ? effect.value : null;
      player.change(chooseEffect(player.scape, id, chosen));
      player.tryOut(id);
    });

    // The knobs of the chosen effect, made again when you choose another one.
    const effectKnobs = el('div', 'scape-knobs scape-settings');
    effectKnobs.hidden = true;
    const amount = { ...knobsOf(id).find(({ key }) => key === 'effect')!, label: tr('Hoeveel') };
    let shownEffect: EffectId | null = null;
    let settings: ReturnType<typeof boundKnob>[] = [];
    const showEffect = (now: EffectId | null) => {
      if (now === shownEffect) return;
      shownEffect = now;
      const owner = now ? `${label}, ${low(EFFECTS[now].name)}` : '';
      settings = settingsOf(now).map((spec) => {
        const { key } = spec;
        return boundKnob({
          spec,
          owner,
          value: () => layer()?.settings[key],
          onChange: (v) => player.turnEffect(setSetting(player.scape, id, key, v), id, key),
        });
      });
      if (now)
        settings.push(
          boundKnob({
            spec: amount,
            owner,
            value: () => layer()?.values.effect,
            onChange: (v) => player.turnEffect(setValue(player.scape, id, 'effect', v), id, 'mix'),
          }),
        );
      effectKnobs.replaceChildren(...settings.map((k) => k.element));
      effectKnobs.hidden = !now;
      effect.title = now ? EFFECTS[now].text : '';
    };

    const { common, only } = groupedKnobs(id);
    const specs = [...common, ...only];
    const knobs = specs.map((spec) =>
      boundKnob({
        spec,
        owner: label,
        value: () => layer()?.values[spec.key],
        onChange: (v) => player.turn(setValue(player.scape, id, spec.key, v), id, spec.key),
      }),
    );
    const group = (title: string, kind: string, some: typeof knobs) => {
      const element = el(
        'div',
        `scape-group ${kind}`,
        el('h3', '', title),
        el('div', 'scape-knobs', ...some.map((k) => k.element)),
      );
      element.setAttribute('role', 'group');
      element.setAttribute('aria-label', title);
      return element;
    };
    const card = el(
      'section',
      'module scape-card',
      el('div', 'scape-head', el('label', 'check', on, el('h2', '', label)), roll, listen, away),
      el('p', 'usage', hint),
      group(tr('Bij elk geluid'), 'common', knobs.slice(0, common.length)),
      group(tr('Van dit geluid'), 'only', knobs.slice(common.length)),
      el('label', 'field scape-effect', tr('Na-effect'), effect),
      effectKnobs,
    );
    const refresh = () => {
      const now = layer();
      if (!now) return;
      on.checked = now.on;
      card.classList.toggle('off', !now.on);
      effect.value = now.effect ?? '';
      showEffect(now.effect);
      [...knobs, ...settings].forEach((k) => k.refresh());
    };
    return { card, refresh, timer: 0 };
  };
  const cards = new Map<string, ReturnType<typeof makeCard>>();
  const cardOf = (id: string) => {
    if (!cards.has(id)) cards.set(id, makeCard(id));
    return cards.get(id)!;
  };
  const board = el('div', 'scape-cards scape-board');
  const empty = el(
    'div',
    'scape-empty',
    el('h2', '', tr('Dit landschap is nog leeg')),
    el('p', '', tr('Voeg geluiden één voor één toe. Je hoort elk geluid zodra je het kiest.')),
    button(tr('Kies een geluid'), () => {
      openPanel(soundPanel);
      search.focus();
    }),
  );

  player.onHit(({ sound, values }: Hit) => {
    hits.set(sound, { at: performance.now(), frequency: pitchOf(sound, values) });
    const entry = cards.get(sound);
    if (!entry) return;
    entry.card.classList.add('hit');
    clearTimeout(entry.timer);
    entry.timer = window.setTimeout(() => entry.card.classList.remove('hit'), LIT);
  });

  let shownOwn: unknown;
  let shownSounds = '';
  function render() {
    const { library, scape } = player;
    const { layers } = scape;
    play.textContent = player.playing ? tr('Stop') : tr('Start');
    play.classList.toggle('playing', player.playing);
    busy.show(scape.busy);
    flow.value = scape.flow;
    beat.value = String(scape.beat);
    scene.value = scape.scene;
    back.disabled = !player.canUndo;
    dice.disabled = !layers.length;

    const info = about(library);
    title.textContent = info.name;
    title.hidden = info.own;
    name.hidden = remove.hidden = !info.own;
    // Also puts back a name that was only spaces.
    if (document.activeElement !== name || !name.value.trim()) name.value = info.name;
    text.textContent = info.text;
    reset.hidden = !info.edited;

    if (library.own !== shownOwn) {
      shownOwn = library.own;
      own.replaceChildren(
        ...library.own.map((o) => {
          const chip = button(o.name, () => player.setLibrary(openLandscape(player.library, o.id)));
          chip.dataset.id = o.id;
          return chip;
        }),
        button(tr('Nieuw leeg landschap'), startEmpty, 'new'),
      );
    }
    own.querySelectorAll<HTMLElement>('[data-id]').forEach((chip) =>
      chip.setAttribute('aria-pressed', String(chip.dataset.id === library.current)),
    );
    for (const { id, chip } of chips)
      chip.setAttribute('aria-pressed', String(id === library.current));

    const full = layers.length >= MOST_LAYERS;
    for (const { id, add } of items) {
      const inside = Boolean(layerOf(scape, id));
      add.setAttribute('aria-pressed', String(inside));
      add.disabled = full && !inside;
    }
    room.textContent = full
      ? tr('Dit landschap is vol: {0} geluiden is het meeste. Haal er eerst een weg.', MOST_LAYERS)
      : tr('Klik om toe te voegen of weg te halen.');

    refreshers.forEach((f) => f());
    backing.refresh();
    const sounds = layers.map((l) => l.sound);
    if (sounds.join() !== shownSounds) {
      shownSounds = sounds.join();
      board.replaceChildren(...sounds.map((id) => cardOf(id).card));
    }
    sounds.forEach((id) => cardOf(id).refresh());
    empty.hidden = sounds.length > 0;
  }
  player.onChange(render);
  render();

  return el(
    'div',
    'view scape',
    el(
      'div',
      'settings scape-bar',
      play,
      el('span', 'field', tr('Drukte'), busy.element),
      dice,
      back,
      picture,
      problem,
    ),
    el(
      'div',
      'settings scape-place',
      title,
      name,
      text,
      reset,
      copy,
      remove,
    ),
    el(
      'div',
      'settings',
      openLandscapes,
      openSounds,
      openEffects,
      el('label', 'field', tr('Verloop'), flow),
      el('label', 'field', tr('Maat'), beat),
      el('label', 'field', tr('Beeld'), scene),
      button(tr('Nieuw leeg landschap'), startEmpty),
    ),
    landscapePanel,
    soundPanel,
    effectPanel,
    backing.element,
    spectrum,
    empty,
    board,
  );
}
