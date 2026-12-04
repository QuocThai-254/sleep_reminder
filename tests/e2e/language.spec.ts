/**
 * UI language (owner: session 06): TEST_PLAN §5.14, PROJECT F12 (AC12.1–AC12.4, ADR-020). The chrome
 * follows the device language until the user picks one in Settings; the character's lines, the
 * notification texts, the app name and the debug panel stay as they are. The tests never copy the string
 * catalogues (AC12.5 is the unit test `src/i18n/catalogs.test.ts`): they read the same screen on an
 * English and on a Vietnamese device and compare. A part that has not landed yet is `notLanded` with the
 * area that owns it, so that area's change lands green; QA enables the test after a `QA_STRICT=1` run.
 */
import type { Browser, Page, TestInfo } from '@playwright/test';
import type { SleepLogEntry } from '../../src/contracts/index.ts';
import { LANGUAGE_SETTING, TEST_IDS } from '../../src/contracts/index.ts';
import {
  DAY,
  FIXED_LINES,
  TIME_ZONE,
  bubble,
  expectSameDocument,
  markDocument,
  openApp,
} from './support/app';
import { openDebugPanel } from './support/debug';
import { expect, notLanded, test } from './support/fixtures';
import { Gestures, requireZonePoint } from './support/gestures';
import { AREA_HOOKS, DEBUG_HOOKS } from './support/hooks';
import { putSettings, putSleepEntries, readSetting } from './support/storage';

/**
 * Words and phrases that are the same in both languages: the app name (AC12.4), the language names and
 * the bilingual label of the language control (AC12.1), and loanwords Vietnamese uses as they are.
 * Extending this list needs the supervisor's approval (TEST_PLAN §5.14).
 */
const SAME_IN_BOTH = [
  'Sleep Reminder',
  'English',
  'Tiếng Việt',
  'Language',
  'Ngôn ngữ',
  'Hoodie',
  'chibi',
  'Android',
  'app',
  'web',
  'debug',
  'internet',
];
/** Letters that only Vietnamese uses. */
const VIETNAMESE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/iu;
const NIGHT: SleepLogEntry = {
  night: '2026-12-03',
  at: '2026-12-03T23:10:00+07:00',
  value: 'khò khò',
  source: 'usage-events',
  createdAt: '2026-12-04T00:30:00.000Z',
};

const byTestId = (id: string): string => `[data-testid="${id}"]`;
const TOOLBAR = `nav:has(${byTestId(TEST_IDS.wardrobeButton)})`;

/** Whole words of three or more ASCII letters, lower case: English words, never Vietnamese ones. */
const asciiWords = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((word) => /^[a-z]{3,}$/.test(word));

/** The texts of `vi` that still use a word of the English screen `en` (SAME_IN_BOTH excepted). */
function leftInEnglish(vi: readonly string[], en: readonly string[]): string[] {
  const allowed = new Set(SAME_IN_BOTH.flatMap(asciiWords));
  const english = new Set(en.flatMap(asciiWords).filter((word) => !allowed.has(word)));
  return vi.filter((text) => asciiWords(text).some((word) => english.has(word)));
}

/** The texts with Vietnamese letters once the SAME_IN_BOTH phrases are taken out. */
function inVietnamese(texts: readonly string[]): string[] {
  return texts.filter((text) => {
    let rest = text;
    for (const phrase of SAME_IN_BOTH) rest = rest.split(phrase).join(' ');
    return VIETNAMESE.test(rest);
  });
}

/**
 * Text, `aria-label`, `title` and `alt` of the chrome under `scope` (and not under `without`), whitespace
 * collapsed, only strings with letters. Skipped: the debug panel and, in an English UI, content marked
 * `lang="vi"` inside the scope (the character's lines and the notification texts, AC12.4). A Vietnamese UI
 * may mark its own chrome `lang="vi"` (a sheet in the UI language), so nothing is skipped there; the
 * content is Vietnamese anyway.
 */
function chromeTexts(page: Page, scope: string, without?: string): Promise<string[]> {
  return page.evaluate(
    ({ scopeSelector, withoutSelector, debugId }) => {
      const found = new Set<string>();
      const add = (value: string | null | undefined): void => {
        const text = value?.replace(/\s+/g, ' ').trim();
        if (text && /\p{L}/u.test(text)) found.add(text);
      };
      const vietnameseUi = document.documentElement.lang === 'vi';
      for (const root of document.querySelectorAll(scopeSelector)) {
        for (const node of [root, ...root.querySelectorAll('*')]) {
          if (node.closest(`[data-testid="${debugId}"]`)) continue;
          if (withoutSelector && node.closest(withoutSelector)) continue;
          const marked = node.closest('[lang]');
          const content = marked?.getAttribute('lang') === 'vi' && root.contains(marked);
          if (content && !vietnameseUi) continue;
          add(node.getAttribute('aria-label'));
          add(node.getAttribute('title'));
          if (node instanceof HTMLImageElement) add(node.alt);
          for (const child of node.childNodes) {
            if (child.nodeType === Node.TEXT_NODE) add(child.textContent);
          }
        }
      }
      return [...found].sort();
    },
    { scopeSelector: scope, withoutSelector: without ?? null, debugId: TEST_IDS.debugPanel },
  );
}

/** A second device with `locale`: a context of its own with the suite's phone settings. */
async function devicePage(browser: Browser, testInfo: TestInfo, locale: string): Promise<Page> {
  const { baseURL, viewport, isMobile, hasTouch } = testInfo.project.use;
  const context = await browser.newContext({
    baseURL,
    viewport,
    isMobile,
    hasTouch,
    timezoneId: TIME_ZONE,
    locale,
  });
  return context.newPage();
}

async function openSheet(page: Page, button: string, sheet: string): Promise<void> {
  await page.getByTestId(button).click();
  await expect(page.getByTestId(sheet)).toBeVisible();
}

/** The `aria-label` of the toolbar landmark: a string of the shell in the active language. */
const toolbarName = (page: Page): Promise<string | null> =>
  page.locator(TOOLBAR).getAttribute('aria-label');

/**
 * Picks a language in Settings. The control (AC12.1: "English" and "Tiếng Việt") is found by the
 * language's own name, as a select option, a radio button or a toggle button.
 */
async function chooseLanguage(page: Page, name: 'English' | 'Tiếng Việt'): Promise<void> {
  await openSheet(page, TEST_IDS.settingsButton, TEST_IDS.settings);
  const settings = page.getByTestId(TEST_IDS.settings);
  const select = settings.getByRole('combobox').filter({ has: page.getByRole('option', { name }) });
  const choice = settings.getByRole('radio', { name }).or(settings.getByRole('button', { name }));
  await expect(select.or(choice).first(), `Settings offers "${name}" (AC12.1)`).toBeVisible({
    timeout: 5_000,
  });
  if ((await select.count()) > 0) await select.first().selectOption({ label: name });
  else await choice.first().click();
  await page.keyboard.press('Escape');
}

interface Surface {
  name: string;
  /** The area that still has to translate it: the test is `notLanded` until it removes this. */
  pending?: string;
  /** Brings the surface on screen and names the chrome to read. */
  show(page: Page): Promise<{ scope: string; without?: string }>;
}

const SURFACES: readonly Surface[] = [
  {
    name: 'toolbar',
    async show(page) {
      await openApp(page, { at: `${DAY}T09:30` });
      return { scope: TOOLBAR };
    },
  },
  {
    name: 'wardrobe',
    pending: '02: wardrobe title, outfit names, Auto and the special-pose note',
    async show(page) {
      await openApp(page, { at: `${DAY}T22:30` }); // a special pose, so the note shows too
      await openSheet(page, TEST_IDS.wardrobeButton, TEST_IDS.wardrobe);
      return { scope: byTestId(TEST_IDS.wardrobe) };
    },
  },
  {
    name: 'settings',
    async show(page) {
      await openApp(page, { at: `${DAY}T09:30` });
      await openSheet(page, TEST_IDS.settingsButton, TEST_IDS.settings);
      return { scope: byTestId(TEST_IDS.settings) };
    },
  },
  {
    name: 'sleep diary',
    async show(page) {
      await openApp(page, { at: `${DAY}T09:30` });
      await putSleepEntries(page, [NIGHT]);
      await openSheet(page, TEST_IDS.settingsButton, TEST_IDS.settings);
      await page.getByTestId(TEST_IDS.settings).getByTestId(AREA_HOOKS.openDiary).click();
      await expect(page.getByTestId(TEST_IDS.diary)).toBeVisible();
      return { scope: byTestId(TEST_IDS.diary) };
    },
  },
  {
    name: 'first-run dialog',
    async show(page) {
      await openApp(page, { at: `${DAY}T19:30`, debug: true });
      const panel = await openDebugPanel(page, 'app');
      await panel.locator(DEBUG_HOOKS.action('onboarding')).click();
      await expect(page.getByTestId(AREA_HOOKS.onboarding)).toBeVisible();
      return { scope: byTestId(AREA_HOOKS.onboarding) };
    },
  },
  {
    name: 'scene',
    async show(page) {
      await openApp(page, { at: `${DAY}T09:30` });
      return { scope: byTestId(TEST_IDS.stage), without: byTestId(TEST_IDS.character) };
    },
  },
  {
    name: 'character',
    pending: "02: the character's accessible name",
    async show(page) {
      await openApp(page, { at: `${DAY}T09:30` });
      return { scope: byTestId(TEST_IDS.character) };
    },
  },
  {
    name: 'in-app notification',
    async show(page) {
      await openApp(page, { at: `${DAY}T09:30`, debug: true });
      const panel = await openDebugPanel(page, 'plan');
      await panel.locator(DEBUG_HOOKS.notify('morning')).click();
      await expect(page.getByTestId(TEST_IDS.toast).first()).toBeVisible();
      return { scope: byTestId(TEST_IDS.toast) };
    },
  },
];

test.describe('UI language on an English device (AC12.2)', () => {
  test('E-LNG-01 an English device starts in English', async ({ page }) => {
    await openApp(page, { at: `${DAY}T09:30` });
    expect(await page.evaluate(() => navigator.language)).toBe('en-US');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    const texts = [...(await chromeTexts(page, TOOLBAR))];
    for (const [button, sheet] of [
      [TEST_IDS.wardrobeButton, TEST_IDS.wardrobe],
      [TEST_IDS.settingsButton, TEST_IDS.settings],
    ] as const) {
      await openSheet(page, button, sheet);
      texts.push(...(await chromeTexts(page, byTestId(sheet))));
      await page.keyboard.press('Escape');
    }
    expect(texts.length, 'chrome texts read').toBeGreaterThan(5);
    expect(inVietnamese(texts), 'Vietnamese chrome on an English device').toEqual([]);
  });

  test('E-LNG-03 the language picked in Settings applies at once and is kept', async ({
    page,
    browser,
  }, testInfo) => {
    test.slow();
    const reference = await devicePage(browser, testInfo, 'vi-VN');
    try {
      await openApp(reference, { at: `${DAY}T09:30` });
      const vietnamese = await toolbarName(reference);
      await openApp(page, { at: `${DAY}T09:30` });
      const english = await toolbarName(page);
      expect(vietnamese, 'the two languages differ').not.toBe(english);

      await markDocument(page);
      await chooseLanguage(page, 'Tiếng Việt');
      await expect
        .poll(() => toolbarName(page), { message: 'the chrome switches' })
        .toBe(vietnamese);
      await expectSameDocument(page); // at once, without a reload
      await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
      await expect.poll(() => readSetting(page, LANGUAGE_SETTING)).toBe('vi');
      await page.reload();
      await expect.poll(() => toolbarName(page), { message: 'after a reload' }).toBe(vietnamese);

      await chooseLanguage(page, 'English');
      await expect.poll(() => toolbarName(page)).toBe(english);
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect.poll(() => readSetting(page, LANGUAGE_SETTING)).toBe('en');
    } finally {
      await reference.context().close();
    }
  });

  test('E-LNG-09 "Reset local data" forgets the picked language', async ({
    page,
    browser,
  }, testInfo) => {
    test.slow();
    const reference = await devicePage(browser, testInfo, 'vi-VN');
    try {
      await openApp(reference, { at: `${DAY}T09:30` });
      const vietnamese = await toolbarName(reference);
      await openApp(page, { at: `${DAY}T09:30`, debug: true });
      const english = await toolbarName(page);
      await putSettings(page, { [LANGUAGE_SETTING]: 'vi' });
      await page.reload();
      await expect.poll(() => toolbarName(page)).toBe(vietnamese);
      const panel = await openDebugPanel(page, 'app');
      const reset = panel.locator(DEBUG_HOOKS.action('reset'));
      await reset.click();
      await reset.click(); // erases the local data and reloads the page
      await expect
        .poll(() => toolbarName(page), { message: 'the device language again' })
        .toBe(english);
    } finally {
      await reference.context().close();
    }
  });
});

test.describe('UI language on a Vietnamese device (AC12.2, AC12.3)', () => {
  test.use({ locale: 'vi-VN' });

  test('E-LNG-02 a Vietnamese device starts in Vietnamese', async ({ page }) => {
    await openApp(page, { at: `${DAY}T09:30` });
    expect(await page.evaluate(() => navigator.language)).toBe('vi-VN');
    await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  });

  test('E-LNG-04 a saved language wins over the device language', async ({
    page,
    browser,
  }, testInfo) => {
    test.slow();
    const reference = await devicePage(browser, testInfo, 'en-US');
    try {
      await openApp(page, { at: `${DAY}T09:30` });
      await openApp(reference, { at: `${DAY}T09:30` });
      const vietnamese = await toolbarName(page);
      const english = await toolbarName(reference);
      await putSettings(page, { [LANGUAGE_SETTING]: 'en' });
      await page.reload();
      await expect
        .poll(() => toolbarName(page), { message: 'English saved on a Vietnamese device' })
        .toBe(english);
      await putSettings(reference, { [LANGUAGE_SETTING]: 'vi' });
      await reference.reload();
      await expect
        .poll(() => toolbarName(reference), { message: 'Vietnamese saved on an English device' })
        .toBe(vietnamese);
    } finally {
      await reference.context().close();
    }
  });

  test('E-LNG-05 shell: the toolbar landmark and the close buttons are not left in English', async ({
    page,
    browser,
  }, testInfo) => {
    test.slow();
    /** The toolbar's name, and the words a close button adds to its sheet's title. */
    const shell = async (on: Page): Promise<{ toolbar: string[]; close: string[] }> => {
      await openApp(on, { at: `${DAY}T09:30` });
      const toolbar = await chromeTexts(on, TOOLBAR, 'button');
      const close: string[] = [];
      for (const [button, sheet] of [
        [TEST_IDS.wardrobeButton, TEST_IDS.wardrobe],
        [TEST_IDS.settingsButton, TEST_IDS.settings],
      ] as const) {
        await openSheet(on, button, sheet);
        const dialog = on.getByTestId(sheet);
        const title = asciiWords((await dialog.getAttribute('aria-label')) ?? '');
        const label = (await dialog.locator('header button').getAttribute('aria-label')) ?? '';
        close.push(
          label
            .split(/\s+/)
            .filter((word) => !title.includes(word.toLowerCase()))
            .join(' '),
        );
        await on.keyboard.press('Escape');
      }
      return { toolbar, close };
    };
    const reference = await devicePage(browser, testInfo, 'en-US');
    try {
      const english = await shell(reference);
      const vietnamese = await shell(page);
      expect(english.toolbar.length, 'the English toolbar is named').toBeGreaterThan(0);
      expect(leftInEnglish(vietnamese.toolbar, english.toolbar), 'toolbar landmark').toEqual([]);
      expect(leftInEnglish(vietnamese.close, english.close), 'close buttons').toEqual([]);
    } finally {
      await reference.context().close();
    }
  });

  for (const surface of SURFACES) {
    test(`E-LNG-05 ${surface.name}: no chrome left in English`, async ({
      page,
      browser,
    }, testInfo) => {
      if (surface.pending) notLanded(surface.pending);
      test.slow();
      const reference = await devicePage(browser, testInfo, 'en-US');
      try {
        const seen = await surface.show(reference);
        const english = await chromeTexts(reference, seen.scope, seen.without);
        const shown = await surface.show(page);
        const vietnamese = await chromeTexts(page, shown.scope, shown.without);
        expect(english.length, `${surface.name}: English chrome read`).toBeGreaterThan(0);
        expect(vietnamese.length, `${surface.name}: Vietnamese chrome read`).toBeGreaterThan(0);
        expect(
          leftInEnglish(vietnamese, english),
          `${surface.name} on a Vietnamese device`,
        ).toEqual([]);
      } finally {
        await reference.context().close();
      }
    });
  }

  for (const size of [
    { width: 360, height: 800 },
    { width: 320, height: 640 },
  ]) {
    test.describe(`${size.width}×${size.height}`, () => {
      test.use({ viewport: size });

      test(`E-LNG-06 the Vietnamese sheets fit at ${size.width}×${size.height}`, async ({
        page,
      }) => {
        await openApp(page, { at: `${DAY}T09:30` });
        for (const [button, sheet] of [
          [TEST_IDS.wardrobeButton, TEST_IDS.wardrobe],
          [TEST_IDS.settingsButton, TEST_IDS.settings],
        ] as const) {
          await openSheet(page, button, sheet);
          // Text that sticks out of its element sideways is cut off or spills over its neighbours (a
          // clipped or ellipsised label too: the text's own box stays wider than the element).
          const problems = await page.getByTestId(sheet).evaluate((root) => {
            const found: string[] = [];
            if (document.documentElement.scrollWidth > window.innerWidth + 0.5)
              found.push(`page ${document.documentElement.scrollWidth} px wide`);
            const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
            for (let text = walker.nextNode(); text; text = walker.nextNode()) {
              const owner = text.parentElement;
              if (!owner || !text.textContent?.trim() || !owner.checkVisibility()) continue;
              const range = document.createRange();
              range.selectNodeContents(text);
              const glyphs = range.getBoundingClientRect();
              const box = owner.getBoundingClientRect();
              if (glyphs.width === 0) continue;
              if (
                glyphs.left < box.left - 1 ||
                glyphs.right > box.right + 1 ||
                glyphs.right > window.innerWidth + 0.5
              ) {
                found.push(
                  `"${text.textContent.trim().slice(0, 40)}" ${Math.round(glyphs.width)} px in ` +
                    `${owner.tagName.toLowerCase()} ${Math.round(box.width)} px`,
                );
              }
            }
            return found;
          });
          expect(problems, `${sheet}: text cut off or overflowing`).toEqual([]);
          await page.keyboard.press('Escape');
        }
      });
    });
  }

  test('E-LNG-07 every landmark, dialog and control keeps a name in Vietnamese', async ({
    page,
  }) => {
    await openApp(page, { at: `${DAY}T09:30` });
    await expect(page.getByRole('main')).toHaveAccessibleName(/\S/);
    await expect(page.locator(TOOLBAR)).toHaveAccessibleName(/\S/);
    for (const id of [TEST_IDS.wardrobeButton, TEST_IDS.settingsButton, TEST_IDS.character]) {
      await expect(page.getByTestId(id), id).toHaveAccessibleName(/\S/);
    }
    for (const [button, sheet] of [
      [TEST_IDS.wardrobeButton, TEST_IDS.wardrobe],
      [TEST_IDS.settingsButton, TEST_IDS.settings],
    ] as const) {
      await openSheet(page, button, sheet);
      const dialog = page.getByTestId(sheet);
      await expect(dialog).toHaveAttribute('role', 'dialog');
      await expect(dialog).toHaveAccessibleName(/\S/);
      for (const control of await dialog.getByRole('button').all()) {
        await expect(control).toHaveAccessibleName(/\S/);
      }
      await page.keyboard.press('Escape');
    }
  });
});

test.describe('content that never changes with the language (AC12.4)', () => {
  test('E-LNG-08 lines, notification texts and the debug panel are the same in both languages', async ({
    page,
    browser,
  }, testInfo) => {
    test.slow();
    interface Unchanged {
      line: string;
      lineLang: string | null;
      toast: string[];
      panel: string[];
      appName: { title: string; main: string | null };
    }
    /** The evening line, the morning notification, the app name and the debug panel's labels. */
    const read = async (on: Page): Promise<Unchanged> => {
      await openApp(on, { at: `${DAY}T19:30`, debug: true });
      const appName = {
        title: await on.title(),
        main: await on.getByRole('main').getAttribute('aria-label'),
      };
      const gestures = await Gestures.attach(on);
      await gestures.tap(await requireZonePoint(on, 'body'));
      await expect(bubble(on)).toBeVisible();
      const line = ((await bubble(on).textContent()) ?? '').trim();
      const lineLang = await bubble(on).evaluate(
        (node) => node.closest('[lang]')?.getAttribute('lang') ?? null,
      );
      const panel = await openDebugPanel(on, 'plan');
      await panel.locator(DEBUG_HOOKS.notify('morning')).click();
      const toast = on.getByTestId(TEST_IDS.toast).first();
      await expect(toast).toBeVisible();
      const texts = await toast.locator('[lang="vi"]').allTextContents();
      const labels = await panel
        .locator('summary, [role="tab"], button')
        .evaluateAll((nodes) =>
          nodes.map((node) => node.textContent?.replace(/\s+/g, ' ').trim() ?? ''),
        );
      return {
        line,
        lineLang,
        toast: texts.map((text) => text.trim()).filter(Boolean),
        panel: labels.filter((label) => label !== '' && !/\d/.test(label)),
        appName,
      };
    };
    const reference = await devicePage(browser, testInfo, 'vi-VN');
    try {
      const english = await read(page);
      const vietnamese = await read(reference);
      for (const [name, seen] of [
        ['English device', english],
        ['Vietnamese device', vietnamese],
      ] as const) {
        expect(seen.line, `${name}: the evening line verbatim`).toBe(FIXED_LINES.evening);
        expect(seen.lineLang, `${name}: the line is marked Vietnamese`).toBe('vi');
        expect(seen.toast.length, `${name}: notification title and text`).toBeGreaterThanOrEqual(2);
        expect(seen.panel.length, `${name}: debug panel labels`).toBeGreaterThan(5);
        expect(seen.appName, `${name}: the app name`).toEqual({
          title: 'Sleep Reminder',
          main: 'Sleep Reminder',
        });
      }
      expect(vietnamese.toast, 'the same notification texts').toEqual(english.toast);
      expect(vietnamese.panel, 'the same debug panel').toEqual(english.panel);
    } finally {
      await reference.context().close();
    }
  });
});
