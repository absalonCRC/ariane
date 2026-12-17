// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { ShortcutSettings } from '../src/app/commands/ShortcutSettings';
import { effectiveBindings, resetShortcuts } from '../src/app/commands/shortcuts';

it('finds unassigned commands, reports collisions and restores only the requested shortcut', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<ShortcutSettings onError={vi.fn()} />));
    const input = host.querySelector<HTMLInputElement>('.shortcut-filter input')!;
    const search = (value: string) =>
      act(async () => {
        input.focus();
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
          input,
          value,
        );
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
    const key = (key: string, metaKey = false) =>
      act(async () => {
        document.activeElement?.dispatchEvent(
          new KeyboardEvent('keydown', {
            key,
            metaKey,
            bubbles: true,
            cancelable: true,
          }),
        );
      });
    await search('scene ajouter');
    expect(host.querySelectorAll('[data-command]')).toHaveLength(1);
    await key('Enter');
    expect(document.activeElement).toBe(host.querySelector('[data-command=add] input'));
    await key('k', true);
    expect(host.querySelector('[role=alert]')?.textContent).toContain('Commandes');
    expect(effectiveBindings().add).toBeNull();
    await key('j', true);
    expect(effectiveBindings().add).toBe('Mod+J');
    expect(host.querySelector('[role=alert]')).toBeNull();
    await key('Escape');
    expect(document.activeElement).toBe(input);
    await key('Escape');
    expect(input.value).toBe('');
    await search('enregistrer');
    await key('ArrowDown');
    await key('u', true);
    expect(effectiveBindings().save).toBe('Mod+U');
    const restore = host.querySelector<HTMLButtonElement>(
      '[data-command=save] button[aria-label^="Rétablir"]',
    )!;
    await act(async () => restore.click());
    expect(effectiveBindings()).toMatchObject({ save: 'Mod+S', add: 'Mod+J' });
    await search('introuvable');
    expect(host.querySelector('.shortcut-empty')?.textContent).toContain('Aucune commande');
    await act(async () => host.querySelector<HTMLButtonElement>('.catalog-clear')!.click());
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('');
  } finally {
    await act(async () => root.unmount());
    await resetShortcuts();
    host.remove();
  }
});
