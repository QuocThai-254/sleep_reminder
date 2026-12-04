/**
 * STUB written by session 01; owner: session 02 (T24).
 * Wardrobe sheet: "Auto (follow time)" plus the ten outfits with their thumbnails.
 */
import type { OutfitId, WardrobeController } from '../../contracts';
import { TEST_IDS } from '../../contracts';
import { OUTFITS, createOutfitThumbnail } from '../../character';
import { createSheet } from '../shell';
import './wardrobe.css';

type Choice = OutfitId | 'auto';

export function createWardrobe(
  host: HTMLElement,
  opts: { current(): Choice; onPick(choice: Choice): void },
): WardrobeController {
  const sheet = createSheet(host, { testId: TEST_IDS.wardrobe, title: 'Wardrobe' });
  const grid = document.createElement('div');
  grid.className = 'sr-wardrobe';
  const buttons = new Map<Choice, HTMLButtonElement>();

  const addChoice = (choice: Choice, label: string, icon: Element | null): void => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'sr-wardrobe__item';
    button.dataset.testid = choice === 'auto' ? TEST_IDS.outfitAuto : `outfit-${choice}`;
    const caption = document.createElement('span');
    caption.textContent = label;
    if (icon) button.append(icon);
    button.append(caption);
    button.addEventListener('click', () => {
      opts.onPick(choice);
      sheet.close();
    });
    buttons.set(choice, button);
    grid.append(button);
  };

  addChoice('auto', 'Auto (follow time)', null);
  for (const outfit of OUTFITS)
    addChoice(outfit.id, outfit.label, createOutfitThumbnail(outfit.id));
  sheet.body.append(grid);

  return {
    open() {
      const current = opts.current();
      for (const [choice, button] of buttons) {
        button.setAttribute('aria-pressed', String(choice === current));
      }
      sheet.open();
    },
    close: () => sheet.close(),
    destroy: () => sheet.destroy(),
  };
}
