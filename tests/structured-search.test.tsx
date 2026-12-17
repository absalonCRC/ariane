// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { Palette } from '../src/app/Palette';
import { StructuredSearch } from '../src/search/StructuredSearch';
import { emptyCatalog } from '../src/entities/model';
import type { EntityManagerController } from '../src/entities/useEntityManager';
import type { SavedView } from '../src/contracts/savedViews';

const project = {
  path: 'synthetic',
  name: 'SYNTHÉTIQUE',
  recovered: false,
  sections: [],
  settings: {},
  smartTags: [{ id: 'tag', name: 'À revoir', color: '#445566', category: 'Suivi' }],
};
const entity = {
  title: 'Élise',
  kind: 'Personne',
  confirmed: true,
  sourceIds: [],
  detectedIds: [],
};
const catalog = {
  ...emptyCatalog(),
  entities: [
    { ...entity, id: 'a', aliases: ['La voyageuse'] },
    { ...entity, id: 'b', aliases: ['La libraire'] },
  ],
};
const view: SavedView = {
  id: 'v',
  name: 'Rencontre',
  query: { version: 1, groups: [[{ kind: 'entity', id: 'b' }], [{ kind: 'entity', id: 'a' }]] },
};
const key = (el: Element, key: string, isComposing = false) =>
  act(async () => {
    el.dispatchEvent(
      new KeyboardEvent('keydown', { key, isComposing, bubbles: true, cancelable: true }),
    );
  });
const fill = (el: HTMLInputElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
let cleanup: (() => Promise<void>) | undefined;
afterEach(async () => {
  await cleanup?.();
  vi.unstubAllGlobals();
});
async function setup(views: SavedView[] = []) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.createElement('div'),
    panel = document.createElement('div');
  document.body.append(host, panel);
  const root = createRoot(host),
    saveView = vi.fn().mockResolvedValue(undefined),
    onOpen = vi.fn(),
    onClose = vi.fn();
  const manager = {
    catalog,
    views,
    saveView,
    busy: false,
    error: '',
  } as unknown as EntityManagerController;
  cleanup = async () => {
    await act(async () => root.unmount());
    host.remove();
    panel.remove();
  };
  await act(async () =>
    root.render(
      <Palette
        commands={[]}
        open
        textSearch
        panel={panel}
        searchScope="test"
        onOpen={() => {}}
        onClose={onClose}
        onTextSearch={() => {}}
        onNextMatch={() => {}}
        extraResults={(query, onQuery) => (
          <StructuredSearch
            query={query}
            onQuery={onQuery}
            project={project}
            manager={manager}
            onOpen={onOpen}
          />
        )}
      />,
    ),
  );
  const input = panel.querySelector<HTMLInputElement>('.palette-field input')!;
  const click = (selector: string) =>
    act(async () => panel.querySelector<HTMLButtonElement>(selector)!.click());
  return { panel, input, click, saveView, onOpen, onClose };
}

it('keeps focus for a partial alias, explicitly disambiguates homonyms and ignores IME keys', async () => {
  const { panel, input, click, onOpen, onClose } = await setup();
  expect(panel.querySelector('.structured-search')).toBeNull();
  await fill(input, '@');
  expect(input.value).toBe('@');
  expect(panel.querySelectorAll('.query-suggestions button')).toHaveLength(2);
  await fill(input, '@elise');
  expect(panel.textContent).toContain('Plusieurs identités');
  await key(input, 'Enter', true);
  expect(document.activeElement).toBe(input);
  await key(input, 'Enter');
  const results = panel.querySelectorAll<HTMLButtonElement>('.query-suggestions button');
  expect(document.activeElement).toBe(results[0]);
  expect(onOpen).not.toHaveBeenCalled();
  await key(results[0], 'ArrowDown');
  expect(document.activeElement).toBe(results[1]);
  await act(async () => results[1].click());
  expect(input.value).toBe('@"Élise"');
  expect(document.activeElement).toBe(input);
  await key(input, 'Enter');
  expect(onOpen).toHaveBeenLastCalledWith({ version: 1, groups: [[{ kind: 'entity', id: 'b' }]] });
  await fill(input, '@');
  await fill(input, '@"Élise"');
  expect(panel.querySelector('[data-search-submit]')).toBeNull();
  await fill(input, '@voyag');
  await key(input, 'Enter');
  expect(input.value).toBe('@"Élise"');
  await click('.query-actions button:nth-child(2)');
  await click('.search-modes button:first-child');
  expect(input.value).toBe('@"Élise" + #');
  await key(input, 'Enter');
  expect(input.value).toBe('@"Élise" + #"À revoir"');
  await key(input, 'Enter');
  expect(onOpen).toHaveBeenLastCalledWith({
    version: 1,
    groups: [
      [
        { kind: 'entity', id: 'a' },
        { kind: 'tag', id: 'tag' },
      ],
    ],
  });
  expect(onClose).not.toHaveBeenCalled();
});

it('preserves both IDs and the name on failure, cancels just the form and requires explicit removal', async () => {
  const { panel, input, click, saveView, onClose } = await setup([view]);
  expect(panel.querySelector('.search-modes')).toBeNull();
  expect(panel.querySelector('.saved-query-open')).not.toBeNull();
  const edit = '.saved-query .icon-button',
    remove = '.saved-query .icon-button:last-child';
  await click(edit);
  expect(input.value).toBe('@"Élise", @"Élise"');
  const name = panel.querySelector<HTMLInputElement>('form input')!;
  expect(document.activeElement).toBe(name);
  await fill(name, 'Une rencontre');
  saveView.mockRejectedValueOnce(new Error('Échec'));
  await act(async () => name.form!.requestSubmit());
  expect(saveView).toHaveBeenLastCalledWith({ ...view, name: 'Une rencontre' });
  expect(name.value).toBe('Une rencontre');
  input.focus();
  await key(input, 'Escape');
  expect(onClose).not.toHaveBeenCalled();
  expect(input.value).toBe('');
  await click(remove);
  const cancel = panel.querySelector<HTMLButtonElement>('.query-remove button')!;
  expect(document.activeElement).toBe(cancel);
  await key(cancel, 'Escape');
  expect(document.activeElement).toBe(input);
  expect(saveView).toHaveBeenCalledOnce();
  await click(remove);
  await click('.query-remove .danger');
  expect(saveView).toHaveBeenLastCalledWith(undefined, 'v');
  expect(saveView).toHaveBeenCalledTimes(2);
});

it('lets the writer repair a missing reference and a late save leaves newer input alone', async () => {
  const missing = {
    ...view,
    query: { ...view.query, groups: [[{ kind: 'entity' as const, id: 'absent' }]] },
  };
  const { panel, click, input, saveView } = await setup([missing]);
  expect(panel.querySelector<HTMLButtonElement>('.saved-query-open')!.disabled).toBe(true);
  await click('.saved-query .icon-button');
  const form = panel.querySelector('form')!;
  expect(input.value).toBe('#');
  await click('.query-suggestions button');
  let done!: () => void;
  saveView.mockReturnValueOnce(
    new Promise<void>((resolve) => {
      done = resolve;
    }),
  );
  await act(async () => {
    form.requestSubmit();
    form.requestSubmit();
  });
  expect(saveView).toHaveBeenCalledOnce();
  expect(saveView).toHaveBeenCalledWith({
    ...view,
    query: { version: 1, groups: [[{ kind: 'tag', id: 'tag' }]] },
  });
  await fill(input, 'ma nouvelle recherche');
  await act(async () => done());
  expect(input.value).toBe('ma nouvelle recherche');
  expect(panel.querySelector('form')).toBeNull();
});

it('resolves an earlier homonym in a pasted expression without losing either adjacent term', async () => {
  const { panel, input, click, onOpen } = await setup();
  await fill(input, '#"À revoir", @eli + #"À revoir"');
  expect(panel.textContent).toContain('Précisez le critère « eli »');
  await key(input, 'Enter');
  expect(document.activeElement).toBe(panel.querySelector('.query-suggestions button'));
  await click('.query-suggestions button:last-child');
  expect(input.value).toBe('#"À revoir", @"Élise" + #"À revoir"');
  await key(input, 'Enter');
  expect(onOpen).toHaveBeenLastCalledWith({
    version: 1,
    groups: [
      [{ kind: 'tag', id: 'tag' }],
      [
        { kind: 'entity', id: 'b' },
        { kind: 'tag', id: 'tag' },
      ],
    ],
  });
});

it('asks again after removing an identical label and retains the edited view when rebuilding its criteria', async () => {
  const { panel, input, click, saveView } = await setup([view]);
  await click('.saved-query .icon-button');
  const name = panel.querySelector<HTMLInputElement>('form input')!;
  await fill(name, 'La libraire');
  input.focus();
  await fill(input, '@"Élise"');
  expect(panel.querySelector('[data-search-submit]')).toBeNull();
  expect(panel.querySelectorAll('.query-suggestions button')).toHaveLength(2);
  await fill(input, '');
  expect(panel.querySelector<HTMLInputElement>('form input')!.value).toBe('La libraire');
  expect(panel.querySelector<HTMLButtonElement>('form button:last-child')!.disabled).toBe(true);
  await click('.search-modes button:nth-child(2)');
  await fill(input, '@libraire');
  await key(input, 'Enter');
  await act(async () => panel.querySelector('form')!.requestSubmit());
  expect(saveView).toHaveBeenCalledWith({
    ...view,
    name: 'La libraire',
    query: { version: 1, groups: [[{ kind: 'entity', id: 'b' }]] },
  });
});
