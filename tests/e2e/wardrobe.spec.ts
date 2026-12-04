/**
 * Wardrobe end to end (owner: session 06): PROJECT AC5.1, AC5.2, ADR-012 and the owner decision of
 * 2026-12-04 that wardrobe picks show only in the `stand` pose.
 */
import type { Locator, Page } from '@playwright/test';
import type { OutfitId } from '../../src/contracts/index.ts';
import { OUTFIT_IDS, TEST_IDS } from '../../src/contracts/index.ts';
import { DAY, appUrl, character, expectScene, local, openApp, stage } from './support/app';
import { expect, test } from './support/fixtures';
import { CHARACTER_HOOKS } from './support/hooks';
import { distinctImages } from './support/motion';
import { putSettings, readSetting } from './support/storage';

type Choice = OutfitId | 'auto';

const sheet = (page: Page): Locator => page.getByTestId(TEST_IDS.wardrobe);
const item = (page: Page, choice: Choice): Locator =>
  sheet(page).getByTestId(choice === 'auto' ? TEST_IDS.outfitAuto : `outfit-${choice}`);

async function openWardrobe(page: Page): Promise<void> {
  await page.getByTestId(TEST_IDS.wardrobeButton).click();
  await expect(sheet(page)).toBeVisible();
}

async function pick(page: Page, choice: Choice): Promise<void> {
  await openWardrobe(page);
  await item(page, choice).click();
  await expect(sheet(page), 'the sheet closes after a pick').toBeHidden();
}

/** The wardrobe marks the current choice (aria-pressed, aria-checked or aria-current). */
async function expectCurrent(page: Page, choice: Choice): Promise<void> {
  await openWardrobe(page);
  const marked = sheet(page).locator(
    '[aria-pressed="true"], [aria-checked="true"], [aria-current="true"]',
  );
  await expect(marked).toHaveCount(1);
  await expect(marked).toHaveAttribute(
    'data-testid',
    choice === 'auto' ? TEST_IDS.outfitAuto : `outfit-${choice}`,
  );
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toBeHidden();
}

test.describe('wardrobe (AC5.1, AC5.2)', () => {
  test('E-WRD-01 the sheet offers Auto and the ten outfits with thumbnails and labels', async ({
    page,
  }) => {
    await openApp(page, { at: `${DAY}T09:30` });
    await openWardrobe(page);
    await expect(sheet(page).locator('[data-testid^="outfit-"]')).toHaveCount(11);
    await expect(item(page, 'auto')).toHaveAccessibleName(/auto/i);
    for (const outfit of OUTFIT_IDS) {
      const entry = item(page, outfit);
      await expect(entry, outfit).toBeAttached();
      await expect(entry, `${outfit} has a label`).toHaveAccessibleName(/\S/);
      const thumbnails = entry.locator('svg, img, canvas');
      expect(await thumbnails.count(), `${outfit} has a thumbnail`).toBeGreaterThan(0);
      const broken = await entry
        .locator('img')
        .evaluateAll(
          (images) => images.filter((image) => !(image as HTMLImageElement).naturalWidth).length,
        );
      expect(broken, `${outfit} thumbnail images load`).toBe(0);
    }
  });

  test('E-WRD-02 a pick shows at once in the stand pose and Auto restores the default', async ({
    page,
  }) => {
    await openApp(page, { at: `${DAY}T09:30` });
    await expectScene(page, 'morning');
    await pick(page, 'beach');
    await expect(stage(page)).toHaveAttribute('data-outfit', 'beach');
    await expectCurrent(page, 'beach');

    await pick(page, 'auto');
    await expect(stage(page)).toHaveAttribute('data-outfit', 'hoodie');
    await expectCurrent(page, 'auto');
  });

  test('E-WRD-03 the pick lasts until the scene ends, then Auto resumes (ADR-012)', async ({
    page,
  }) => {
    await page.clock.install({ time: local(`${DAY}T10:59:00`) });
    await page.clock.pauseAt(local(`${DAY}T10:59:40`));
    await openApp(page, { debug: true });
    await expectScene(page, 'morning');
    await pick(page, 'sporty');
    await expect(stage(page)).toHaveAttribute('data-outfit', 'sporty');

    await page.clock.runFor(15_000); // 10:59:55, still morning
    await expect(stage(page)).toHaveAttribute('data-outfit', 'sporty');
    await page.clock.runFor(10_000); // 11:00:05, lunch
    await expectScene(page, 'lunch'); // includes the lunch default outfit
    await expectCurrent(page, 'auto');
  });

  test('E-WRD-04 in special poses the sheet shows the note and a pick keeps the scene outfit', async ({
    page,
  }) => {
    const note = sheet(page).getByTestId(CHARACTER_HOOKS.wardrobeNote);
    await openApp(page, { at: `${DAY}T09:30` });
    await expectScene(page, 'morning');
    await openWardrobe(page);
    await expect(note, 'stand pose: no note').toBeHidden();
    await page.keyboard.press('Escape');
    await expect(sheet(page)).toBeHidden();

    for (const { time, scene } of [
      { time: '22:30', scene: 'night-chill' },
      { time: '02:00', scene: 'sleep' },
      { time: '08:10', scene: 'wake-up' },
    ] as const) {
      await page.goto(appUrl({ at: `${DAY}T${time}` }));
      await expectScene(page, scene);
      await openWardrobe(page);
      await expect(note, `${scene}: the sheet says this pose keeps its outfit`).toBeVisible();
      // The card is unavailable (aria-disabled, QA-015) but still there: a tap on it changes nothing.
      const beach = item(page, 'beach');
      if ((await beach.count()) > 0) await beach.click({ force: true });
      if (await sheet(page).isVisible()) await page.keyboard.press('Escape');
      await expect(sheet(page)).toBeHidden();
      await expectScene(page, scene);
      await page.reload();
      await expectScene(page, scene); // nothing was stored either
    }
  });

  test('E-WRD-05 the pick survives a reload until the scene ends', async ({ page }) => {
    await openApp(page, { at: `${DAY}T09:30` });
    await pick(page, 'streetwear');
    await page.reload();
    await expect(stage(page)).toHaveAttribute('data-outfit', 'streetwear');
    await page.goto(appUrl({ at: `${DAY}T11:30` }));
    await expectScene(page, 'lunch');
  });

  test('E-WRD-06 every outfit renders in the stand pose and looks different', async ({ page }) => {
    await openApp(page, { at: `${DAY}T09:30` });
    const shots: string[] = [];
    for (const outfit of OUTFIT_IDS) {
      await pick(page, outfit);
      await expect(stage(page)).toHaveAttribute('data-outfit', outfit);
      await expect(character(page)).toBeVisible();
      const broken = await character(page)
        .locator('img, image')
        .evaluateAll(
          (images) =>
            images.filter((image) =>
              image instanceof HTMLImageElement ? !image.naturalWidth : false,
            ).length,
        );
      expect(broken, `${outfit} images load`).toBe(0);
      await page.waitForTimeout(300); // let the pick settle
      shots.push((await character(page).screenshot()).toString('base64'));
    }
    const similar = await distinctImages(page, shots, 0.005);
    expect(
      similar.map(([a, b]) => `${OUTFIT_IDS[a]} ≈ ${OUTFIT_IDS[b]}`),
      'outfits that look the same',
    ).toEqual([]);
  });

  test('E-WRD-07 a saved pick whose end cannot be read does not outlast its scene', async ({
    page,
  }) => {
    // Regression guard for QA-012 (fixed in f320bd0).
    await openApp(page, { at: `${DAY}T09:30` });
    await putSettings(page, { outfitOverride: { outfit: 'beach', until: 'not-a-date' } });
    // Afternoon is a stand-pose scene, so the default outfit there proves the pick has ended.
    await page.goto(appUrl({ at: `${DAY}T14:00` }));
    await expectScene(page, 'afternoon');
  });

  test('E-WRD-08 a saved pick of an outfit that no longer exists is dropped', async ({ page }) => {
    // ADR-021: the áo dài was removed. A pick an older version saved for it reads as none and is
    // cleared; the same pick with an outfit that exists shows (the control of this test).
    const until = local(`${DAY}T10:59`).toISOString(); // still within the morning scene
    await openApp(page, { at: `${DAY}T09:30` });
    await putSettings(page, { outfitOverride: { outfit: 'beach', until } });
    await page.reload();
    await expect(stage(page), 'control: a valid saved pick shows').toHaveAttribute(
      'data-outfit',
      'beach',
    );

    await putSettings(page, { outfitOverride: { outfit: 'ao-dai', until } });
    await page.reload();
    await expectScene(page, 'morning'); // the morning look: the hoodie
    await expect
      .poll(() => readSetting(page, 'outfitOverride'), { message: 'the stale pick is cleared' })
      .toBeFalsy();
    await expectCurrent(page, 'auto');
  });

  test('E-WRD-09 in a special pose the outfit cards are unavailable, also to assistive technology', async ({
    page,
  }) => {
    // Regression guard for QA-015 (fixed in f7f941d): the cards were dimmed but stayed active buttons.
    await openApp(page, { at: `${DAY}T09:30` });
    await openWardrobe(page);
    await expect(
      sheet(page).locator('[aria-disabled="true"]'),
      'stand pose: every card available',
    ).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(sheet(page)).toBeHidden();

    await page.goto(appUrl({ at: `${DAY}T22:30` }));
    await expectScene(page, 'night-chill');
    await openWardrobe(page);
    const note = sheet(page).getByTestId(CHARACTER_HOOKS.wardrobeNote);
    await expect(note).toBeVisible();
    const why = ((await note.textContent()) ?? '').replace(/\s+/g, ' ').trim();
    for (const outfit of OUTFIT_IDS) {
      await expect(item(page, outfit), `${outfit} is unavailable`).toHaveAttribute(
        'aria-disabled',
        'true',
      );
      await expect(item(page, outfit), `${outfit} says why`).toHaveAccessibleDescription(why);
    }
    await expect(item(page, 'auto'), 'Auto stays available').not.toHaveAttribute(
      'aria-disabled',
      'true',
    );

    // A tap or Enter on an unavailable card changes nothing; the sheet stays open with the focus on it.
    await item(page, 'beach').click({ force: true });
    await expect(sheet(page), 'open after a tap on an unavailable card').toBeVisible();
    await item(page, 'sporty').focus();
    await page.keyboard.press('Enter');
    await expect(sheet(page), 'open after Enter on an unavailable card').toBeVisible();
    await expect(item(page, 'sporty')).toBeFocused();
    await expect(
      sheet(page).locator('[aria-pressed="true"], [aria-checked="true"], [aria-current="true"]'),
    ).toHaveAttribute('data-testid', TEST_IDS.outfitAuto);
    await expectScene(page, 'night-chill');
    await item(page, 'auto').click();
    await expect(sheet(page), 'Auto is a working choice').toBeHidden();
  });
});
