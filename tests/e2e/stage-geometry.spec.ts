import { expect, test, type Page } from '@playwright/test';

/** Bounding box of the stage once the first scene has rendered. */
async function stageBox(
  page: Page,
): Promise<{ x: number; y: number; width: number; height: number }> {
  await page.goto('./');
  const stage = page.getByTestId('stage');
  await expect(stage).toHaveAttribute('data-scene', /.+/);
  const box = await stage.boundingBox();
  if (!box) throw new Error('The stage is not rendered.');
  return box;
}

for (const size of [
  { width: 390, height: 844 },
  { width: 360, height: 800 },
]) {
  test.describe(`phone ${size.width}x${size.height}`, () => {
    test.use({ viewport: size });

    test('the stage fills the screen without letterbox bars', async ({ page }) => {
      const box = await stageBox(page);
      expect(box.x).toBeCloseTo(0, 0);
      expect(box.y).toBeCloseTo(0, 0);
      expect(box.width).toBeCloseTo(size.width, 0);
      expect(box.height).toBeCloseTo(size.height, 0);
    });
  });
}

test.describe('desktop 1280x800', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

  test('the stage is a centred full-height 9:16 column', async ({ page }) => {
    const box = await stageBox(page);
    const width = (800 * 9) / 16;
    expect(box.y).toBeCloseTo(0, 0);
    expect(box.height).toBeCloseTo(800, 0);
    expect(box.width).toBeCloseTo(width, 0);
    expect(box.x).toBeCloseTo((1280 - width) / 2, 0);
  });
});
