import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CharacterController, OutfitId } from '../../contracts';
import { OUTFIT_IDS, TEST_IDS } from '../../contracts';
import { createCharacter } from '../../character';
import { WARDROBE_NOTE_TEST_ID, createWardrobe, poseNote } from '.';

type Choice = OutfitId | 'auto';

let host: HTMLElement;
let character: CharacterController | null = null;

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
});

afterEach(() => {
  character?.destroy();
  character = null;
  host.remove();
});

function setup(current: Choice = 'auto') {
  const picks: Choice[] = [];
  const wardrobe = createWardrobe(host, { current: () => current, onPick: (c) => picks.push(c) });
  const sheet = host.querySelector<HTMLElement>(`[data-testid="${TEST_IDS.wardrobe}"]`);
  if (!sheet) throw new Error('no sheet');
  const item = (choice: Choice): HTMLButtonElement => {
    const id = choice === 'auto' ? TEST_IDS.outfitAuto : `outfit-${choice}`;
    const found = sheet.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
    if (!found) throw new Error(`no ${id}`);
    return found;
  };
  const note = sheet.querySelector<HTMLElement>(`[data-testid="${WARDROBE_NOTE_TEST_ID}"]`);
  return { wardrobe, sheet, item, note, picks };
}

describe('wardrobe sheet', () => {
  it('builds Auto and the ten outfits with thumbnails the first time it opens', () => {
    const { wardrobe, sheet, item } = setup();
    expect(sheet.querySelectorAll('[data-testid^="outfit-"]')).toHaveLength(0);
    wardrobe.open();
    expect(sheet.hidden).toBe(false);
    const items = sheet.querySelectorAll('[data-testid^="outfit-"]');
    expect(items).toHaveLength(11);
    // Display order: Auto, then everyday looks, dressier ones, and the pose outfits last.
    expect([...items].map((entry) => entry.getAttribute('data-testid'))).toEqual(
      [
        'auto',
        'casual-jacket',
        'hoodie',
        'office',
        'streetwear',
        'sporty',
        'beach',
        'date-night',
        'suit',
        'chef',
        'pajamas',
      ].map((id) => `outfit-${id}`),
    );
    expect(item('auto').textContent).toMatch(/Auto.*follow time/);
    for (const outfit of OUTFIT_IDS) {
      expect(item(outfit).textContent?.trim()).not.toBe('');
      expect(item(outfit).querySelector('svg image')?.getAttribute('href')).toContain(outfit);
    }
  });

  it('marks the current choice and reports a pick, then closes', () => {
    const { wardrobe, sheet, item, picks } = setup('beach');
    wardrobe.open();
    const pressed = sheet.querySelectorAll('[aria-pressed="true"]');
    expect(pressed).toHaveLength(1);
    expect(pressed[0]).toBe(item('beach'));
    item('suit').click();
    expect(picks).toEqual(['suit']);
    expect(sheet.hidden).toBe(true);
  });

  it('in the stand pose a pick applies and there is no note', () => {
    character = createCharacter(host, { reducedMotion: true });
    character.setPose('stand');
    const { wardrobe, item, note, picks } = setup();
    wardrobe.open();
    expect(note?.hidden).toBe(true);
    expect(note?.parentElement?.querySelectorAll('[aria-disabled]')).toHaveLength(0);
    item('office').click();
    expect(picks).toEqual(['office']);
  });

  it('in a special pose the outfits are unavailable; a tap keeps the sheet open and points at the note', () => {
    vi.useFakeTimers();
    character = createCharacter(host, { reducedMotion: true });
    character.setPose('lie-sleep');
    const { wardrobe, sheet, item, note, picks } = setup();
    wardrobe.open();
    expect(note?.hidden).toBe(false);
    expect(note?.textContent).toBe(poseNote('lie-sleep'));
    expect(note?.textContent).toMatch(/pajamas/);
    // QA-015: announced as unavailable, with the note as the reason; Auto stays available.
    expect(note?.id).toMatch(/\S/);
    expect(document.getElementById(note?.id ?? '')).toBe(note);
    for (const outfit of OUTFIT_IDS) {
      expect(item(outfit).getAttribute('aria-disabled'), outfit).toBe('true');
      expect(item(outfit).getAttribute('aria-describedby'), outfit).toBe(note?.id);
    }
    expect(item('auto').hasAttribute('aria-disabled')).toBe(false);

    item('beach').click();
    expect(picks).toEqual([]);
    expect(sheet.hidden).toBe(false);
    vi.advanceTimersByTime(20);
    expect(note?.hasAttribute('data-nudge')).toBe(true);

    item('auto').click();
    expect(picks).toEqual(['auto']);
    expect(sheet.hidden).toBe(true);
    vi.useRealTimers();
  });

  it('checks the pose again on a tap when it changed while the sheet was open', () => {
    character = createCharacter(host, { reducedMotion: true });
    character.setPose('sleepy');
    const { wardrobe, sheet, item, note, picks } = setup();
    wardrobe.open();
    expect(item('beach').getAttribute('aria-disabled')).toBe('true');
    // He stood up: the pick applies.
    character.setPose('stand');
    item('beach').click();
    expect(picks).toEqual(['beach']);
    expect(sheet.hidden).toBe(true);

    wardrobe.open();
    expect(item('hoodie').hasAttribute('aria-disabled')).toBe(false);
    // He sat down to cook: the outfits lock, the note appears and nothing is picked.
    character.setPose('cook');
    item('hoodie').click();
    expect(picks).toEqual(['beach']);
    expect(sheet.hidden).toBe(false);
    expect(note?.hidden).toBe(false);
    expect(item('hoodie').getAttribute('aria-disabled')).toBe('true');
  });

  it('has a note for every special pose and none for stand', () => {
    expect(poseNote('stand')).toBeNull();
    expect(poseNote(null)).toBeNull();
    expect(poseNote('cook')).toMatch(/chef/);
    for (const pose of ['sleepy', 'sit-laptop', 'lie-sleep'] as const) {
      expect(poseNote(pose)).toMatch(/pajamas/);
    }
  });

  it('closes with Escape and on destroy removes the sheet', () => {
    vi.useFakeTimers();
    const { wardrobe, sheet } = setup();
    wardrobe.open();
    sheet.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(sheet.hidden).toBe(true);
    wardrobe.destroy();
    expect(host.contains(sheet)).toBe(false);
    vi.useRealTimers();
  });
});
