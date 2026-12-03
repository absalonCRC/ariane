// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { EntityManager } from '../src/entities/EntityManager';
import type { EntityManagerController } from '../src/entities/useEntityManager';
import type { Source } from '../src/contracts/sources';
const mocks = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('../src/platform/client', () => ({ native: false, request: mocks.request }));
it('preserves a newly linked card when saving aliases and opens its full text for editing', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
  const full = 'Un texte complet. '.repeat(100);
  const source: Source = {
    id: 'source',
    vaultId: 'owned',
    path: 'Notes/fiche.md',
    title: 'Fiche',
    kind: 'Note',
    aliases: [],
    tags: [],
    fields: {},
    text: full.slice(0, 240),
    page: null,
    matched: null,
    score: 0,
    fingerprint: 'full-hash',
  };
  const entity = {
    id: 'entity',
    title: 'Fiche',
    kind: 'Note',
    aliases: [],
    sourceIds: [],
    detectedIds: [],
    confirmed: true,
  };
  const manager = {
    catalog: { revision: 1, entities: [entity], relations: [] },
    sources: [source],
    batches: [],
    detections: [],
    owned: ['owned'],
    merges: [],
    views: [],
    busy: false,
    error: '',
    run: async (fn: () => Promise<unknown>) => fn(),
    apply: vi.fn().mockResolvedValue(undefined),
  } as unknown as EntityManagerController;
  mocks.request.mockResolvedValue({ ...source, text: full });
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const render = () => act(async () =>
    root.render(
      <EntityManager
        project={{
          path: 'synthetic',
          name: 'Synthetic',
          sections: [],
          settings: {},
          recovered: false,
        }}
        manager={manager}
        batches={[]}
        onClose={() => {}}
        onError={() => {}}
        onPassage={() => {}}
        onSource={() => {}}
        onChanged={() => {}}
      />,
    ),
  );
  await render();
  const entry = [...host.querySelectorAll<HTMLButtonElement>('aside button')].find(
    (button) => button.querySelector('strong')?.textContent === entity.title,
  )!;
  await act(async () => entry.click());
  const linked = { ...entity, sourceIds: [source.id] };
  manager.catalog = { ...manager.catalog, entities: [linked] };
  await render();
  const alias = [...host.querySelectorAll('label')].find((label) => label.textContent === 'Alias')!
    .querySelector('input')!;
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  for (const character of 'La Vigie, Le Phare') {
    await act(async () => {
      setValue.call(alias, alias.value + character);
      alias.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }
  expect(alias.value).toBe('La Vigie, Le Phare');
  await act(async () => alias.form!.requestSubmit());
  expect(manager.apply).toHaveBeenCalledWith({
    action: 'save',
    entity: { ...linked, aliases: ['La Vigie', 'Le Phare'] },
  });
  const edit = [...host.querySelectorAll('button')].find(
    (b) => b.textContent === 'Modifier la fiche',
  )!;
  await act(async () => edit.click());
  expect(mocks.request).toHaveBeenCalledWith('source', { id: 'source' });
  expect(host.querySelector('textarea')?.value).toBe(full);
  await act(async () => root.unmount());
  host.remove();
});
