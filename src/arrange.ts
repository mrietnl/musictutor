import { STEPS_PER_BAR } from './phrases';
import type { PartId } from './song';
import { type Drum, type Rhythm, type StyleId, backbeat, drumsAt } from './rhythms';
import { low, tr } from './i18n';

export type SectionKind = 'intro' | 'vers' | 'aanloop' | 'refrein' | 'break' | 'outro';
export type Brightness = 'donker' | 'normaal' | 'helder' | 'oplopend';
export type Ending = 'door' | 'dun' | 'stilte' | 'roffel';

export interface Section {
  id: string;
  kind: SectionKind;
  /** Index of the loop it plays. */
  loop: number;
  bars: number;
  layers: Record<PartId, boolean>;
  rhythm: Rhythm;
  brightness: Brightness;
  /** What happens in the last bar. */
  ending: Ending;
}

export const KIND_NAMES: Record<SectionKind, string> = {
  intro: tr('Intro'),
  vers: tr('Vers'),
  aanloop: tr('Aanloop'),
  refrein: tr('Refrein'),
  break: tr('Break'),
  outro: tr('Outro'),
};
export const KINDS = Object.keys(KIND_NAMES) as SectionKind[];
export const RHYTHMS: Record<Rhythm, string> = { uit: tr('Uit'), licht: tr('Licht'), vol: tr('Vol') };
export const BRIGHTNESS: Record<Brightness, string> = {
  donker: tr('Donker'),
  normaal: tr('Normaal'),
  helder: tr('Helder'),
  oplopend: tr('Oplopend'),
};
export const ENDINGS: Record<Ending, string> = {
  door: tr('Speelt door'),
  dun: tr('Bas en ritme weg'),
  stilte: tr('Halve maat stil'),
  roffel: tr('Roffel'),
};
export const LENGTHS = [4, 8, 12, 16] as const;
export const MAX_SECTIONS = 24;

let counter = 0;
const newId = () => `d${Date.now().toString(36)}${(counter++).toString(36)}`;

const layers = (names: string): Record<PartId, boolean> => ({
  bas: names.includes('b'),
  akkoorden: names.includes('a'),
  melodie: names.includes('m'),
});

const DEFAULTS: Record<SectionKind, Omit<Section, 'id' | 'kind'>> = {
  intro: {
    loop: 0,
    bars: 8,
    layers: layers('a'),
    rhythm: 'uit',
    brightness: 'oplopend',
    ending: 'door',
  },
  vers: {
    loop: 0,
    bars: 16,
    layers: layers('bm'),
    rhythm: 'licht',
    brightness: 'normaal',
    ending: 'dun',
  },
  aanloop: {
    loop: 0,
    bars: 4,
    layers: layers('am'),
    rhythm: 'licht',
    brightness: 'oplopend',
    ending: 'roffel',
  },
  refrein: {
    loop: 1,
    bars: 16,
    layers: layers('bam'),
    rhythm: 'vol',
    brightness: 'helder',
    ending: 'door',
  },
  break: {
    loop: 1,
    bars: 8,
    layers: layers('a'),
    rhythm: 'uit',
    brightness: 'donker',
    ending: 'roffel',
  },
  outro: {
    loop: 0,
    bars: 8,
    layers: layers('ba'),
    rhythm: 'uit',
    brightness: 'donker',
    ending: 'door',
  },
};

export const makeSection = (kind: SectionKind, changes: Partial<Section> = {}): Section => ({
  ...DEFAULTS[kind],
  layers: { ...DEFAULTS[kind].layers },
  ...changes,
  id: newId(),
  kind,
});

const verse2 = () => makeSection('vers', { layers: layers('bam') });

export interface Form {
  name: string;
  make: () => Section[];
}
export const FORMS: Form[] = [
  {
    name: tr('Kort liedje'),
    make: () => [
      makeSection('intro'),
      makeSection('vers'),
      makeSection('refrein'),
      verse2(),
      makeSection('refrein'),
      makeSection('outro'),
    ],
  },
  {
    name: tr('Popnummer met aanloop en break'),
    make: () => [
      makeSection('intro'),
      makeSection('vers', { ending: 'door' }),
      makeSection('aanloop'),
      makeSection('refrein'),
      verse2(),
      makeSection('aanloop'),
      makeSection('refrein'),
      makeSection('break'),
      makeSection('refrein'),
      makeSection('outro'),
    ],
  },
  {
    name: tr('Clubtrack met lange break'),
    make: () => [
      makeSection('intro', { bars: 16, layers: layers('b'), rhythm: 'vol', brightness: 'donker' }),
      makeSection('vers', { bars: 16, layers: layers('ba'), rhythm: 'vol' }),
      makeSection('break', { bars: 16, layers: layers('am'), brightness: 'oplopend' }),
      makeSection('refrein'),
      makeSection('vers', { bars: 8, layers: layers('b'), rhythm: 'vol' }),
      makeSection('break', { bars: 8, brightness: 'oplopend' }),
      makeSection('refrein'),
      makeSection('outro', { bars: 16, layers: layers('b'), rhythm: 'vol' }),
    ],
  },
];

/* Measuring */

/** 0 to 10: how full and bright a section sounds. */
export function energy(s: Section): number {
  const parts = Object.values(s.layers).filter(Boolean).length * 2;
  const rhythm = { uit: 0, licht: 1, vol: 3 }[s.rhythm];
  const light = { donker: -1, normaal: 0, helder: 1, oplopend: 0 }[s.brightness];
  return Math.max(0, parts + rhythm + light);
}

export const totalBars = (sections: Section[]) => sections.reduce((n, s) => n + s.bars, 0);
/** Four beats in a bar. */
export const seconds = (bars: number, bpm: number) => (bars * 4 * 60) / bpm;

/** "Vers 2", or just "Intro" when there is only one. */
export function sectionName(sections: Section[], index: number): string {
  const { kind } = sections[index];
  const same = sections.filter((s) => s.kind === kind);
  return same.length > 1
    ? `${KIND_NAMES[kind]} ${same.indexOf(sections[index]) + 1}`
    : KIND_NAMES[kind];
}

/** What sounds at one step of a section. */
export function sectionStep(s: Section, step: number, style: StyleId = 'house') {
  const inBar = step % STEPS_PER_BAR;
  const left = s.bars * STEPS_PER_BAR - step;
  const lastBar = left <= STEPS_PER_BAR;
  const silent = s.ending === 'stilte' && left <= STEPS_PER_BAR / 2;
  const thin = s.ending === 'dun' && lastBar;
  const audible = (part: PartId) => s.layers[part] && !silent && !(thin && part === 'bas');
  const drums = silent || thin ? [] : drumsAt(style, s.rhythm, inBar);
  if (s.ending === 'roffel' && lastBar) {
    // The roll grows and gets denser towards the next section.
    const every = inBar < 8 ? 2 : 1;
    const hit = backbeat(style);
    const roll: [Drum, number][] =
      inBar % every === 0 ? [[hit, 0.25 + (0.6 * inBar) / STEPS_PER_BAR]] : [];
    return { audible, drums: [...drums.filter(([d]) => d !== hit), ...roll] };
  }
  return { audible, drums };
}

/* Editing */

export const update = (sections: Section[], id: string, changes: Partial<Section>) =>
  sections.map((s) => (s.id === id ? { ...s, ...changes } : s));

export function move(sections: Section[], from: number, to: number): Section[] {
  const target = Math.min(sections.length - 1, Math.max(0, to));
  if (from === target) return sections;
  const next = [...sections];
  const [section] = next.splice(from, 1);
  next.splice(target, 0, section);
  return next;
}

export function insertAfter(sections: Section[], index: number, section: Section): Section[] {
  const next = [...sections];
  next.splice(index + 1, 0, section);
  return next;
}

export const copyOf = (s: Section): Section => ({ ...s, layers: { ...s.layers }, id: newId() });

/* Advice */

export const KIND_TEXT: Record<SectionKind, string> = {
  intro:
    tr('De intro zet de sfeer en houdt nog iets achter. De luisteraar moet zin krijgen in wat komt.'),
  vers: tr('Het vers vertelt en laat ruimte. Het klinkt kleiner dan het refrein, zodat dat straks kan openbreken.'),
  aanloop:
    tr('De aanloop bouwt spanning op naar het refrein, vaak met een filter dat opengaat of een roffel.'),
  refrein:
    tr('Het refrein is het hoogtepunt en het deel dat blijft hangen. Hier mag alles samenkomen.'),
  break: tr('De break haalt lagen weg. Na die rust klinkt het volgende deel vanzelf groter.'),
  outro: tr('De outro bouwt af en laat het nummer rustig landen.'),
};

export interface Advice {
  text: string;
  fix?: { label: string; apply: (sections: Section[]) => Section[] };
}

const sameSound = (a: Section, b: Section) =>
  a.loop === b.loop &&
  a.rhythm === b.rhythm &&
  a.brightness === b.brightness &&
  (Object.keys(a.layers) as PartId[]).every((p) => a.layers[p] === b.layers[p]);

/** The most useful remark about one section, with a change that solves it when there is one. */
export function advise(sections: Section[], index: number, loopCount: number): Advice {
  const s = sections[index];
  const previous = sections[index - 1];
  const next = sections[index + 1];
  const name = (i: number) => low(sectionName(sections, i));
  const change = (label: string, id: string, changes: Partial<Section>): Advice['fix'] => ({
    label,
    apply: (all) => update(all, id, changes),
  });

  if (energy(s) === 0 || (!Object.values(s.layers).some(Boolean) && s.rhythm === 'uit'))
    return {
      text: tr('In dit deel klinkt niets of bijna niets. Zet hierboven een laag aan.'),
      fix: change(tr('Zet de akkoorden aan'), s.id, {
        layers: { ...s.layers, akkoorden: true },
        brightness: s.brightness === 'donker' ? 'normaal' : s.brightness,
      }),
    };

  if (s.kind === 'refrein' && previous) {
    if (energy(s) <= energy(previous)) {
      const text = tr('Dit refrein is niet groter dan {0} ervoor. Dan mist de klap.', name(index - 1));
      const missing = (Object.keys(s.layers) as PartId[]).find((p) => !s.layers[p]);
      if (missing)
        return {
          text,
          fix: change(tr('Zet alle lagen aan'), s.id, {
            layers: { bas: true, akkoorden: true, melodie: true },
          }),
        };
      if (s.rhythm !== 'vol')
        return { text, fix: change(tr('Zet het ritme op vol'), s.id, { rhythm: 'vol' }) };
      if (s.brightness !== 'helder')
        return { text, fix: change(tr('Maak het refrein helder'), s.id, { brightness: 'helder' }) };
      return {
        text: tr('{0} Het refrein is al vol, dus maak het deel ervoor kleiner.', text),
        fix: change(tr('Dun {0} uit', name(index - 1)), previous.id, {
          layers: { ...previous.layers, akkoorden: false },
          rhythm: 'licht',
          brightness: 'normaal',
        }),
      };
    }
    if (
      previous.kind !== 'refrein' &&
      previous.loop === s.loop &&
      previous.kind !== 'break' &&
      loopCount > 1
    ) {
      const other = s.loop === 1 ? 0 : 1;
      return {
        text: tr('Dit refrein gebruikt dezelfde akkoorden als {0}. Andere akkoorden maken het verschil groter.', name(index - 1)),
        fix: change(tr('Gebruik loop {0}', loopLetter(other)), s.id, { loop: other }),
      };
    }
    if (previous.ending === 'door')
      return {
        text: tr('{0} loopt gewoon door. Haal in de laatste maat even iets weg, dan komt het refrein harder binnen.', capital(name(index - 1))),
        fix: change(tr('Laat bas en ritme even weg'), previous.id, { ending: 'dun' }),
      };
    return {
      text: tr('Het refrein is duidelijk groter dan {0}, en de overgang kondigt het aan. Dit werkt.', name(index - 1)),
    };
  }

  if (s.kind === 'vers') {
    const first = sections.findIndex((o) => o.kind === 'vers');
    if (first < index && sameSound(sections[first], s)) {
      const missing = (Object.keys(s.layers) as PartId[]).find((p) => !s.layers[p]);
      return {
        text: tr('Dit vers klinkt precies als {0}. Een kleine verandering houdt de aandacht vast.', name(first)),
        fix: missing
          ? change(tr('Voeg een laag toe'), s.id, { layers: { ...s.layers, [missing]: true } })
          : change(tr('Verander de helderheid'), s.id, {
              brightness: s.brightness === 'normaal' ? 'donker' : 'normaal',
            }),
      };
    }
  }

  // The last conditions below keep the app from thinning out what is already bare.
  if (s.kind === 'intro' && next && energy(s) > energy(next) && energy(s) > 3)
    return {
      text: tr('De intro is voller dan wat erna komt. Dan zakt het nummer in zodra het begint.'),
      fix: change(tr('Begin met alleen akkoorden'), s.id, {
        layers: { bas: false, akkoorden: true, melodie: false },
        rhythm: 'uit',
      }),
    };

  if (s.kind === 'aanloop' && s.brightness !== 'oplopend')
    return {
      text: tr('Deze aanloop blijft gelijk. Een filter dat langzaam opengaat laat je voelen dat er iets komt.'),
      fix: change(tr('Laat het filter opengaan'), s.id, { brightness: 'oplopend' }),
    };

  if (s.kind === 'break' && previous && energy(s) >= energy(previous) && energy(s) > 1)
    return {
      text: tr('Deze break is niet rustiger dan {0}. Zonder dal valt er straks niets op te bouwen.', name(index - 1)),
      fix: change(tr('Houd alleen akkoorden over'), s.id, {
        layers: { bas: false, akkoorden: true, melodie: false },
        rhythm: 'uit',
        brightness: 'donker',
      }),
    };

  if (s.kind === 'outro' && previous && energy(s) >= energy(previous) && energy(s) > 1)
    return {
      text: tr('De outro blijft even vol als het deel ervoor. Bouw af, dan voelt het einde als een keuze.'),
      fix: change(tr('Bouw af'), s.id, {
        layers: { bas: false, akkoorden: true, melodie: false },
        rhythm: 'uit',
        brightness: 'donker',
      }),
    };

  if (!next && s.kind !== 'outro')
    return {
      text: tr('Het nummer stopt na dit deel. Een outro laat het rustiger landen, maar plots eindigen mag ook.'),
    };
  if (previous) {
    const difference = energy(s) - energy(previous);
    if (difference > 0)
      return {
        text: tr('Hier komt energie bij ten opzichte van {0}. Je voelt het nummer groeien.', name(index - 1)),
      };
    if (difference < 0)
      return { text: tr('Hier zakt de energie ten opzichte van {0}. Dat geeft lucht.', name(index - 1)) };
    return {
      text: tr('De energie blijft gelijk aan {0}. Prima voor even, maar niet te lang.', name(index - 1)),
    };
  }
  return {
    text: tr('Zo begint je nummer. Luister of je na dit deel benieuwd bent naar het volgende.'),
  };
}

const capital = (text: string) => text[0].toUpperCase() + text.slice(1);
export const loopLetter = (index: number) => 'ABCD'[index];

/* Storage */

const has = <T extends string>(options: Record<T, unknown>, v: unknown): v is T =>
  typeof v === 'string' && Object.hasOwn(options, v);

export function sanitizeSections(data: unknown, loopCount: number): Section[] {
  if (!Array.isArray(data)) return FORMS[0].make();
  const sections = data.slice(0, MAX_SECTIONS).flatMap((d): Section[] => {
    if (typeof d !== 'object' || d === null || !has(KIND_NAMES, d.kind)) return [];
    const base = makeSection(d.kind);
    const stored = d.layers ?? {};
    return [
      {
        ...base,
        loop: Number.isInteger(d.loop) && d.loop >= 0 && d.loop < loopCount ? d.loop : 0,
        bars: LENGTHS.includes(d.bars) ? d.bars : base.bars,
        layers: {
          bas: stored.bas === true,
          akkoorden: stored.akkoorden === true,
          melodie: stored.melodie === true,
        },
        rhythm: has(RHYTHMS, d.rhythm) ? d.rhythm : base.rhythm,
        brightness: has(BRIGHTNESS, d.brightness) ? d.brightness : base.brightness,
        ending: has(ENDINGS, d.ending) ? d.ending : base.ending,
      },
    ];
  });
  return sections.length ? sections : FORMS[0].make();
}
