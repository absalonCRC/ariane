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
  const render = () =>
    act(async () =>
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
  const alias = [...host.querySelectorAll('label')]
    .find((label) => label.textContent === 'Alias')!
    .querySelector('input')!;
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  for (const character of 'La Vigie, Le Phare') {
    await act(async () => {
      setValue.call(alias, alias.value + character);
      alias.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }
  expect(alias.value).toBe('La Vigie, Le Phare');
  alias.focus();
  alias.setSelectionRange(3, 8);
  manager.busy = true;
  await render();
  expect(alias.readOnly).toBe(true);
  expect(document.activeElement).toBe(alias);
  manager.busy = false;
  await render();
  expect([alias.selectionStart, alias.selectionEnd]).toEqual([3, 8]);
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
  const body = host.querySelector('textarea')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(
      body,
      'Brouillon de fiche',
    );
    body.dispatchEvent(new Event('input', { bubbles: true }));
  });
  mocks.request.mockRejectedValueOnce(new Error('Conflit'));
  await act(async () => body.form!.requestSubmit());
  expect(mocks.request).toHaveBeenLastCalledWith(
    'updateSourceCard',
    expect.objectContaining({ body: 'Brouillon de fiche', fingerprint: 'full-hash' }),
  );
  await act(async () => host.querySelector<HTMLButtonElement>('.entity-new')!.click());
  await act(async () => entry.click());
  expect(host.querySelector('textarea')?.value).toBe('Brouillon de fiche');
  await act(async () => root.unmount());
  host.remove();
});

it('retains failed identity edits, protects relation drafts and opens the actual second occurrence', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  const host = document.createElement('div'),
    root = createRoot(host);
  document.body.append(host);
  const a = {
    id: 'a',
    title: 'Élise',
    kind: 'Personne',
    confirmed: true,
    aliases: ['Lise'],
    sourceIds: [],
    detectedIds: [],
  };
  const b = { ...a, id: 'b', title: 'Le pont', kind: 'Lieu', aliases: [] };
  const text = 'Élise revint au pont. 🌿 La lumière guidait Élise.';
  const apply = vi.fn().mockRejectedValueOnce(new Error('Échec')).mockResolvedValue(undefined);
  const manager = {
    catalog: {
      revision: 1,
      entities: [a, b],
      relations: [
        {
          id: 'r',
          from: 'a',
          to: 'b',
          name: 'Traverse',
          status: 'confirmed',
          provenance: { quote: 'Reflet' },
        },
      ],
    },
    sources: [],
    batches: [],
    owned: [],
    merges: [],
    views: [],
    busy: false,
    error: '',
    apply,
  } as unknown as EntityManagerController;
  const onPassage = vi.fn(),
    onChanged = vi.fn();
  const project = {
    path: 'synthetic',
    name: 'SYNTHÉTIQUE',
    settings: {},
    recovered: false,
    sections: [
      {
        id: 's',
        parent: null,
        title: 'Le soir',
        text,
        kind: 'scene' as const,
        position: 0,
        revision: 1,
        goal: 0,
        synopsis: '',
        status: '',
      },
    ],
  };
  const query = (selector: string) => host.querySelector<HTMLInputElement>(selector)!;
  const click = (selector: string) => act(async () => query(selector).click());
  const fill = (input: HTMLInputElement, value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  const key = (key: string) =>
    act(async () => {
      document.activeElement?.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
      );
    });
  const button = (name: string) =>
    Array.from(host.querySelectorAll('button')).find((el) => el.textContent === name)!;
  try {
    await act(async () =>
      root.render(
        <EntityManager
          project={project}
          manager={manager}
          batches={[]}
          onClose={vi.fn()}
          onError={vi.fn()}
          onPassage={onPassage}
          onSource={vi.fn()}
          onChanged={onChanged}
        />,
      ),
    );
    const search = query('.catalog-search input');
    search.focus();
    await fill(search, 'personne elise');
    await key('ArrowDown');
    expect(document.activeElement).toBe(query('.entity-list button'));
    await click('.entity-list button');
    await fill(search, '');
    await click('.entity-hits > div:nth-child(2) .entity-hit');
    expect(onPassage).toHaveBeenCalledWith('s', null, 'Élise', text.lastIndexOf('Élise'));
    const aliases = '.entity-identity label:nth-of-type(3) input';
    await fill(query(aliases), 'Lise, Lisette');
    await click('.entity-identity .primary');
    expect(apply).toHaveBeenCalledOnce();
    expect(onChanged).not.toHaveBeenCalled();
    await click('.entity-list button:last-child');
    await click('.entity-list button:first-child');
    expect(query(aliases).value).toBe('Lise, Lisette');
    expect(query('.entity-merge').textContent).toContain('avant la fusion');
    query(aliases).focus();
    await key('Escape');
    expect(query(aliases).value).toBe('Lise');
    const modify = button('Modifier');
    await act(async () => modify.click());
    await fill(query('.entity-relations form input'), 'Retrouve');
    await click('.entity-list button:last-child');
    await click('.entity-list button:first-child');
    expect(query('.entity-relations form input').value).toBe('Retrouve');
    expect(query('.entity-relations form textarea').value).toBe('Reflet');
    expect(query('.entity-merge').textContent).toContain('avant la fusion');
    await key('Escape');
    const edit = button('Modifier');
    await act(async () => edit.click());
    await key('Escape');
    expect(document.activeElement).toBe(edit);
    await act(async () => button('Retirer').click());
    expect(apply).toHaveBeenCalledOnce();
    await key('Escape');
    expect(document.activeElement).toBe(button('Retirer'));
    await act(async () => button('Retirer').click());
    await click('.entity-remove .danger');
    expect(apply).toHaveBeenLastCalledWith({ action: 'removeRelation', id: 'r' });
    expect(apply).toHaveBeenCalledTimes(2);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
