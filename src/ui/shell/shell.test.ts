import { afterEach, describe, expect, it, vi } from 'vitest';
import { addToolbarButton, createSheet, createShell } from '.';
import { getLocale, setLocale } from '../../i18n';
import shellCss from './shell.css?raw';

describe('UI language', () => {
  afterEach(() => {
    setLocale('en');
  });

  it('names the toolbar, its buttons and a sheet in the active language and switches them at once', () => {
    const { toolbar, overlay } = createShell(document.createElement('div'));
    const wardrobe = { en: 'Wardrobe', vi: 'Tủ đồ' };
    const settings = { en: 'Settings', vi: 'Cài đặt' };
    const button = addToolbarButton(toolbar, {
      testId: 'wardrobe-button',
      label: () => wardrobe[getLocale()],
      icon: 'wardrobe',
      onClick: vi.fn(),
    });
    const sheet = createSheet(overlay, { testId: 'settings', title: () => settings[getLocale()] });
    const title = sheet.element.querySelector('.sr-sheet__title');
    const close = sheet.element.querySelector('.sr-sheet__close');
    const names = () => [
      toolbar.getAttribute('aria-label'),
      button.getAttribute('aria-label'),
      button.title,
      sheet.element.getAttribute('aria-label'),
      title?.textContent,
      close?.getAttribute('aria-label'),
    ];
    expect(names()).toEqual([
      'Actions',
      'Wardrobe',
      'Wardrobe',
      'Settings',
      'Settings',
      'Close settings',
    ]);
    setLocale('vi');
    expect(names()).toEqual(['Thao tác', 'Tủ đồ', 'Tủ đồ', 'Cài đặt', 'Cài đặt', 'Đóng cài đặt']);
    sheet.destroy();
    setLocale('en');
    expect(title?.textContent).toBe('Cài đặt');
  });

  it('keeps a fixed sheet title and still translates the close label', () => {
    const sheet = createSheet(document.createElement('div'), { testId: 'diary', title: 'Diary' });
    setLocale('vi');
    expect(sheet.element.querySelector('.sr-sheet__title')?.textContent).toBe('Diary');
    expect(sheet.element.querySelector('.sr-sheet__close')?.getAttribute('aria-label')).toBe(
      'Đóng diary',
    );
    sheet.destroy();
  });
});

describe('createShell', () => {
  it('replaces the root content with stage, toolbar and overlay', () => {
    const root = document.createElement('div');
    root.textContent = 'loading';
    const { stage, overlay, toolbar } = createShell(root);
    expect(root.textContent).toBe('');
    expect(stage.dataset.testid).toBe('stage');
    expect(stage.parentElement).toBe(toolbar.parentElement);
    expect(overlay.parentElement).toBe(stage.parentElement);
    expect(root.contains(stage)).toBe(true);
  });

  it('gives the stage its own stacking context, below the toolbar and the overlay', () => {
    const style = document.createElement('style');
    style.textContent = shellCss;
    document.head.append(style);
    const root = document.createElement('div');
    document.body.append(root);
    const { stage } = createShell(root);
    // Scene layers use z-index inside the stage; isolation keeps all of them below the toolbar
    // (--sr-z-toolbar) and the overlay (--sr-z-overlay), which are positioned siblings with z-index.
    expect(getComputedStyle(stage).isolation).toBe('isolate');
    root.remove();
    style.remove();
  });

  it('adds labelled pastel toolbar buttons', () => {
    const { toolbar } = createShell(document.createElement('div'));
    const onClick = vi.fn();
    const button = addToolbarButton(toolbar, {
      testId: 'wardrobe-button',
      label: 'Wardrobe',
      icon: 'wardrobe',
      onClick,
    });
    const tinted = addToolbarButton(toolbar, {
      testId: 'settings-button',
      label: 'Settings',
      icon: 'settings',
      tone: 'lavender',
      onClick,
    });
    button.click();
    expect(onClick).toHaveBeenCalledOnce();
    expect(button.getAttribute('aria-label')).toBe('Wardrobe');
    expect(button.dataset.testid).toBe('wardrobe-button');
    expect(button.classList.contains('sr-toolbar__button--pink')).toBe(true);
    expect(tinted.classList.contains('sr-toolbar__button--lavender')).toBe(true);
    expect(tinted.querySelector('svg.sr-icon .sr-icon__body')).not.toBeNull();
  });
});

describe('createSheet', () => {
  it('opens as a dialog and closes on ×, backdrop and Escape', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const onClose = vi.fn();
    const sheet = createSheet(host, { testId: 'settings', title: 'Settings', onClose });
    const root = host.querySelector<HTMLElement>('[data-testid="settings"]');
    expect(root?.getAttribute('role')).toBe('dialog');
    expect(sheet.isOpen()).toBe(false);

    sheet.open();
    host.querySelector<HTMLButtonElement>('.sr-sheet__close')?.click();
    sheet.open();
    host.querySelector<HTMLElement>('.sr-sheet__backdrop')?.click();
    sheet.open();
    root?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(sheet.isOpen()).toBe(false);
    expect(onClose).toHaveBeenCalledTimes(3);
    sheet.destroy();
    host.remove();
  });

  it('returns the focus to the control that opened it (QA-002)', () => {
    const host = document.createElement('div');
    const opener = document.createElement('button');
    document.body.append(opener, host);
    const sheet = createSheet(host, { testId: 'wardrobe', title: 'Wardrobe' });
    const closeButton = host.querySelector<HTMLButtonElement>('.sr-sheet__close');

    opener.focus();
    sheet.open();
    expect(document.activeElement).toBe(closeButton);
    closeButton?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.activeElement).toBe(opener);

    opener.focus();
    sheet.open();
    host.querySelector<HTMLElement>('.sr-sheet__backdrop')?.click();
    expect(document.activeElement).toBe(opener);

    // An opener that left the page in the meantime is skipped.
    opener.focus();
    sheet.open();
    opener.remove();
    sheet.close();
    expect(document.activeElement).not.toBe(opener);

    sheet.destroy();
    host.remove();
  });

  it('keeps Tab and Shift+Tab inside the open sheet (QA-003)', () => {
    const outside = document.createElement('button');
    const host = document.createElement('div');
    document.body.append(outside, host);
    const sheet = createSheet(host, { testId: 'settings', title: 'Settings' });
    const root = sheet.element;
    const closeButton = host.querySelector<HTMLButtonElement>('.sr-sheet__close');
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    const last = document.createElement('button');
    const disabled = document.createElement('button');
    disabled.disabled = true;
    const hiddenRow = document.createElement('div');
    hiddenRow.hidden = true;
    hiddenRow.append(document.createElement('button'));
    sheet.body.append(toggle, last, disabled, hiddenRow);
    const tab = (shiftKey = false): boolean => {
      const event = new KeyboardEvent('keydown', {
        key: 'Tab',
        shiftKey,
        bubbles: true,
        cancelable: true,
      });
      document.activeElement?.dispatchEvent(event);
      return event.defaultPrevented;
    };

    sheet.open();
    expect(document.activeElement).toBe(closeButton);
    // Shift+Tab on the first control wraps to the last shown, enabled one.
    expect(tab(true)).toBe(true);
    expect(document.activeElement).toBe(last);
    // Tab on the last control wraps to the first.
    expect(tab()).toBe(true);
    expect(document.activeElement).toBe(closeButton);
    // Between the ends the browser moves the focus itself.
    toggle.focus();
    expect(tab()).toBe(false);
    // With the focus on the dialog itself (a tap on plain text), Tab enters at the first control.
    root.focus();
    expect(tab()).toBe(true);
    expect(document.activeElement).toBe(closeButton);
    expect(outside).not.toBe(document.activeElement);

    sheet.destroy();
    host.remove();
    outside.remove();
  });
});
