import { describe, expect, it, vi } from 'vitest';
import { addToolbarButton, createSheet, createShell } from '.';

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
});
