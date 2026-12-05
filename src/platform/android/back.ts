/**
 * Android Back: the button and the back gesture (ARCHITECTURE §9). Without a `backButton` listener the
 * App plugin swallows Back, so the app registers one. Back acts on the topmost shown modal dialog
 * (`[aria-modal="true"]`: the sheets and the first-run flow). If the dialog has its own back control
 * (`[data-back]`, e.g. the diary's "‹ Settings"), Back activates it. Otherwise Back works like Escape,
 * which every dialog handles on its root (it closes and gives the focus back, or skips the tour). With
 * no dialog open, the app goes to the background as Android does for a root activity; it keeps running.
 */

/** The App plugin calls Back needs (`@capacitor/app`; a fake in tests). */
export interface BackButtonApp {
  addListener(eventName: 'backButton', listener: () => void): Promise<unknown>;
  minimizeApp(): Promise<void>;
}

/** Shown: not `hidden` or `inert` itself or inside such a container (closed sheets stay in the DOM). */
function shown(node: HTMLElement): boolean {
  return (
    !node.closest('[hidden], [inert]') &&
    (typeof node.checkVisibility !== 'function' ||
      node.checkVisibility({ checkVisibilityCSS: true, visibilityProperty: true }))
  );
}

/** The dialog Back acts on: the last shown modal in document order (the first-run flow comes last). */
export function topmostModal(doc: Document): HTMLElement | null {
  const modals = [...doc.querySelectorAll<HTMLElement>('[aria-modal="true"]')].filter(shown);
  return modals.at(-1) ?? null;
}

/** One Back press: the topmost dialog's back control, else Escape on that dialog, else `leave()`. */
export function handleBack(doc: Document, leave: () => void): void {
  const modal = topmostModal(doc);
  if (!modal) {
    leave();
    return;
  }
  const back = [...modal.querySelectorAll<HTMLElement>('[data-back]')].find(
    (node) => shown(node) && !(node instanceof HTMLButtonElement && node.disabled),
  );
  if (back) {
    back.click();
    return;
  }
  modal.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }),
  );
}

export function registerBackButton(app: BackButtonApp, doc: Document = document): void {
  void app.addListener('backButton', () => {
    handleBack(doc, () => {
      app.minimizeApp().catch((error: unknown) => {
        console.warn('Sleep Reminder: leaving the app on Back failed.', error);
      });
    });
  });
}
