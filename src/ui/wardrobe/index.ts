/**
 * Wardrobe sheet (session 02, T24; PROJECT AC5.2, ADR-012, ADR-018): "Auto (follow time)" and the ten
 * outfits with thumbnails cut from the stand sprites. A pick shows in the `stand` pose until the scene
 * ends; special poses (sleepy, cook, sit-laptop, lie-sleep) keep their own outfit and the sheet says
 * so. The cards are built the first time the sheet opens; their thumbnails are usually decoded by
 * then (the character warms them up once per run, src/character/outfits.ts).
 */
import type { OutfitId, PoseId, WardrobeController } from '../../contracts';
import { TEST_IDS } from '../../contracts';
import {
  OUTFITS,
  POSE_OUTFIT,
  activePose,
  createOutfitThumbnail,
  outfitLabel,
} from '../../character';
import { followLocale } from '../../i18n';
import { createSheet } from '../shell';
import { t } from './strings';
import './wardrobe.css';

type Choice = OutfitId | 'auto';

/** `data-testid` of the note shown while a special pose keeps its outfit. */
export const WARDROBE_NOTE_TEST_ID = 'wardrobe-note';

/** Unique ids for the notes, so locked cards can point at theirs (`aria-describedby`). */
let notes = 0;

const POSE_NOTES: Partial<Record<PoseId, Parameters<typeof t>[0]>> = {
  sleepy: 'noteSleepy',
  cook: 'noteCook',
  'sit-laptop': 'noteSitLaptop',
  'lie-sleep': 'noteLieSleep',
};

/**
 * The note for a pose that keeps its own outfit, in the UI language, or `null` when picks show (the
 * `stand` pose).
 */
export function poseNote(pose: PoseId | null): string | null {
  if (pose === null || POSE_OUTFIT[pose] === null) return null;
  return `${t(POSE_NOTES[pose] ?? 'noteOther')} ${t('noteLater')}`;
}

const TONES = ['pink', 'mint', 'lavender', 'peach', 'cream'] as const;
const SVG_NS = 'http://www.w3.org/2000/svg';

function svgPart(tag: string, attrs: Record<string, string | number>): SVGElement {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  return node;
}

/** Sun and moon: the look follows the time of day. */
function autoArt(): SVGSVGElement {
  const art = svgPart('svg', {
    class: 'sr-wardrobe__auto-art',
    viewBox: '0 0 64 64',
    'aria-hidden': 'true',
    focusable: 'false',
  }) as SVGSVGElement;
  const ink = {
    stroke: '#4b3434',
    'stroke-width': 2,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  };
  art.append(
    svgPart('path', {
      d: 'M22 9v5M22 38v5M5 26h5M34 26h5M10 14l3.5 3.5M30.5 34.5 34 38M10 38l3.5-3.5M30.5 17.5 34 14',
      fill: 'none',
      ...ink,
    }),
    svgPart('circle', { cx: 22, cy: 26, r: 9, fill: '#ffd66e', ...ink }),
    svgPart('path', {
      d: 'M47 30a13 13 0 1 0 9 22 11 11 0 1 1-9-22Z',
      fill: '#cdbcf6',
      ...ink,
    }),
    svgPart('path', {
      d: 'M52 14l1.4 3 3 1.4-3 1.4-1.4 3-1.4-3-3-1.4 3-1.4Z',
      fill: '#fff4b8',
      ...ink,
      'stroke-width': 1.4,
    }),
  );
  return art;
}

function moonGlyph(): SVGElement {
  const art = svgPart('svg', { viewBox: '0 0 28 28', 'aria-hidden': 'true', focusable: 'false' });
  art.append(
    svgPart('path', {
      d: 'M15.5 4.5a9.5 9.5 0 1 0 8 14.6A8 8 0 1 1 15.5 4.5Z',
      fill: '#cdbcf6',
      stroke: '#4b3434',
      'stroke-width': 1.6,
      'stroke-linejoin': 'round',
    }),
    svgPart('circle', { cx: 21, cy: 7, r: 1.6, fill: '#ffd66e' }),
  );
  return art;
}

function checkBadge(): HTMLSpanElement {
  const badge = document.createElement('span');
  badge.className = 'sr-wardrobe__check';
  const art = svgPart('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' });
  art.append(
    svgPart('path', {
      d: 'M6.5 12.5l3.5 3.5 7.5-8',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 3,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    }),
  );
  badge.append(art);
  return badge;
}

export function createWardrobe(
  host: HTMLElement,
  opts: { current(): Choice; onPick(choice: Choice): void },
): WardrobeController {
  const sheet = createSheet(host, { testId: TEST_IDS.wardrobe, title: () => t('title') });
  const note = document.createElement('p');
  note.className = 'sr-wardrobe__note';
  note.id = `sr-wardrobe-note-${(notes += 1)}`;
  note.dataset.testid = WARDROBE_NOTE_TEST_ID;
  note.hidden = true;
  const noteText = document.createElement('span');
  note.append(moonGlyph(), noteText);
  note.addEventListener('animationend', () => note.removeAttribute('data-nudge'));
  const grid = document.createElement('div');
  grid.className = 'sr-wardrobe__grid';
  const wrapper = document.createElement('div');
  wrapper.className = 'sr-wardrobe';
  wrapper.append(note, grid);
  sheet.body.append(wrapper);
  const buttons = new Map<Choice, HTMLButtonElement>();
  /** Card texts that follow the UI language. */
  const localized: { node: HTMLElement; text: () => string }[] = [];
  const localize = (node: HTMLElement, text: () => string): void => {
    node.textContent = text();
    localized.push({ node, text });
  };

  /**
   * Special poses keep their own outfit (ADR-018): the sheet shows the note, and the outfit cards are
   * unavailable (`aria-disabled`, still focusable, described by the note); Auto stays available.
   * Returns whether the cards are locked. Checked on open and again on every pick.
   */
  const lockForPose = (): boolean => {
    const text = poseNote(activePose());
    const locked = text !== null;
    noteText.textContent = text ?? '';
    note.hidden = !locked;
    for (const [choice, button] of buttons) {
      if (choice === 'auto') continue;
      if (locked) {
        button.setAttribute('aria-disabled', 'true');
        button.setAttribute('aria-describedby', note.id);
      } else {
        button.removeAttribute('aria-disabled');
        button.removeAttribute('aria-describedby');
      }
    }
    return locked;
  };

  /** Points at the note when a locked card is tapped (restarts its short highlight). */
  const nudgeNote = (): void => {
    note.removeAttribute('data-nudge');
    window.requestAnimationFrame(() => note.setAttribute('data-nudge', ''));
  };

  const pick = (choice: Choice): void => {
    if (choice !== 'auto' && lockForPose()) {
      nudgeNote();
      return;
    }
    opts.onPick(choice);
    sheet.close();
  };

  const addCard = (
    choice: Choice,
    label: () => string,
    caption: (() => string) | null,
    art: Element,
    tone: string,
  ): void => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'sr-wardrobe__item';
    button.dataset.testid = choice === 'auto' ? TEST_IDS.outfitAuto : `outfit-${choice}`;
    button.dataset.tone = tone;
    button.setAttribute('aria-pressed', 'false');
    const frame = document.createElement('span');
    frame.className = 'sr-wardrobe__thumb';
    frame.append(art);
    const name = document.createElement('span');
    name.className = 'sr-wardrobe__label';
    localize(name, label);
    button.append(frame, name);
    if (caption) {
      const small = document.createElement('span');
      small.className = 'sr-wardrobe__caption';
      localize(small, caption);
      button.append(small);
    }
    button.append(checkBadge());
    button.addEventListener('click', () => pick(choice));
    buttons.set(choice, button);
    grid.append(button);
  };

  const build = (): void => {
    if (buttons.size > 0) return;
    addCard(
      'auto',
      () => t('auto'),
      () => t('autoCaption'),
      autoArt(),
      TONES[0],
    );
    OUTFITS.forEach((outfit, index) => {
      const tone = TONES[(index + 1) % TONES.length] ?? 'cream';
      addCard(
        outfit.id,
        () => outfitLabel(outfit.id),
        null,
        createOutfitThumbnail(outfit.id),
        tone,
      );
    });
  };

  const stopFollowing = followLocale(() => {
    for (const { node, text } of localized) node.textContent = text();
    if (!note.hidden) lockForPose();
  });

  return {
    open() {
      build();
      const current = opts.current();
      for (const [choice, button] of buttons) {
        button.setAttribute('aria-pressed', String(choice === current));
      }
      lockForPose();
      sheet.open();
    },
    close: () => sheet.close(),
    destroy: () => {
      stopFollowing();
      sheet.destroy();
    },
  };
}
