// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { TagManager } from '../src/tags/TagManager';
import { ReaderPages } from '../src/sources/ReaderPages';
import type { SmartTag } from '../src/contracts/smartTags';

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});
const type = async (input: HTMLInputElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
async function key(input: HTMLInputElement, key: string, isComposing = false) {
  await act(async () =>
    input.dispatchEvent(new KeyboardEvent('keydown', { key, isComposing, bubbles: true })),
  );
}
it('ignore les pages invalides et la composition, annule localement et permet un saut direct', async () => {
  const go = vi.fn();
  await act(async () => root.render(<ReaderPages page={2} total={12} onPage={go} />));
  const field = host.querySelector('input')!;
  await act(async () =>
    field.dispatchEvent(
      new MouseEvent('mousedown', { button: 0, bubbles: true, cancelable: true }),
    ),
  );
  expect(document.activeElement).toBe(field);
  expect([field.selectionStart, field.selectionEnd]).toEqual([0, 1]);
  await type(field, '13');
  await key(field, 'Enter');
  expect(field.getAttribute('aria-invalid')).toBe('true');
  const range = document.getElementById(field.getAttribute('aria-describedby')!);
  expect(range?.textContent).toContain('1 à 12');
  await key(field, 'Escape');
  expect(field.value).toBe('2');
  expect(field.hasAttribute('aria-describedby')).toBe(false);
  expect([field.selectionStart, field.selectionEnd]).toEqual([0, 1]);
  await type(field, '10');
  await key(field, 'Enter', true);
  expect(go).not.toHaveBeenCalled();
  await key(field, 'Enter');
  expect(go).toHaveBeenCalledExactlyOnceWith(10);
  await act(async () => root.render(<ReaderPages page={10} total={12} onPage={go} />));
  expect([field.selectionStart, field.selectionEnd]).toEqual([0, 2]);
  await key(field, 'ArrowUp');
  expect(go).toHaveBeenLastCalledWith(11);
  await type(field, '12');
  await act(async () => field.blur());
  expect(field.value).toBe('10');
  expect(go).toHaveBeenCalledTimes(2);
});
it('garde le brouillon de chaque tag, même après un échec, et oublie le texte annulé', async () => {
  const drafts = new Map<string, SmartTag>();
  const project = {
    path: 'synthetic',
    name: 'Les rives',
    settings: {},
    recovered: false,
    sections: [],
    smartTags: [
      { id: 'a', name: 'Élise', category: 'Personnages', color: '#556677' },
      { id: 'b', name: 'Pont', category: 'Lieux', color: '#778899' },
    ],
  };
  const save = vi.fn().mockRejectedValueOnce(new Error('Échec')).mockResolvedValue(undefined);
  const render = async () =>
    act(async () =>
      root.render(
        <TagManager
          drafts={drafts}
          project={project}
          onOperation={save}
          onClose={vi.fn()}
          onError={vi.fn()}
        />,
      ),
    );
  await render();
  const filter = host.querySelector<HTMLInputElement>('.catalog-search input')!;
  const name = () => host.querySelector<HTMLInputElement>('.tag-details form input')!;
  const action = (text: string) =>
    [...host.querySelectorAll('button')].find((button) => button.textContent?.trim() === text)!;
  await type(filter, '#personnages elise');
  await key(filter, 'Enter');
  expect(name().value).toBe('Élise');
  await type(name(), 'Élise du Pont');
  await act(async () => action('Enregistrer').click());
  expect(host.querySelector('[role=alert]')?.textContent).toContain('Échec');
  await key(filter, 'Escape');
  await act(async () =>
    host.querySelectorAll<HTMLButtonElement>('.tag-admin-list button')[1].click(),
  );
  expect(name().value).toBe('Pont');
  expect(host.querySelector('[role=alert]')).toBeNull();
  await act(async () => root.render(null));
  await render();
  expect(name().value).toBe('Élise du Pont');
  await act(async () => action('Annuler').click());
  expect(name().value).toBe('Élise');
  expect(drafts.size).toBe(0);
  await type(name(), '  Louise  ');
  await act(async () => action('Enregistrer').click());
  expect(save).toHaveBeenLastCalledWith({
    action: 'save',
    tag: { ...project.smartTags[0], name: 'Louise' },
  });
  expect(drafts.size).toBe(0);
});
