// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import type { Project } from '../src/contracts/project';
import { taggedPassages } from '../src/tags/passages';
import { TagFilterView } from '../src/tags/TagFilterView';
it('shows all pages in text or table mode with inherited, default and linked properties', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const tag = {
    id: 'h',
    name: 'histoire',
    color: '#54826b',
    category: '',
    properties: [
      { id: 'name', name: 'Résumé', type: 'text' as const, defaultValue: 'À préciser' },
      { id: 'ref', name: 'Référence', type: 'relation' as const },
    ],
  };
  const scene = (id: string, text: string) => ({
    id,
    text,
    title: id,
    parent: null,
    kind: 'scene' as const,
    position: 0,
    revision: 0,
    synopsis: '',
    status: '',
    goal: 0,
  });
  const p: Project = {
    path: 'test',
    name: 'Pages',
    settings: {},
    recovered: false,
    smartTags: [tag],
    sections: [
      {
        ...scene('Première page', 'Parent\nEnfant'),
        outline: {
          version: 1,
          nodes: [
            {
              id: 'a',
              parent: null,
              start: 0,
              tagIds: ['h'],
              properties: {
                name: 'Secret',
                ref: [{ kind: 'source', id: 'note', title: 'Une note' }],
              },
            },
            { id: 'b', parent: 'a', start: 7 },
          ],
        },
      },
      {
        ...scene('Deuxième page', 'Autre passage'),
        tagIds: ['h'],
        outline: { version: 1, nodes: [{ id: 'c', parent: null, start: 0 }] },
      },
    ],
  };
  const original = structuredClone(p),
    open = vi.fn(),
    relation = vi.fn(),
    host = document.createElement('div'),
    root = createRoot(host);
  document.body.append(host);
  const render = (mode: 'text' | 'table', project = p) => (
    <TagFilterView
      project={project}
      filter={{ kind: 'tag', tag, passages: taggedPassages(project, tag.id) }}
      mode={mode}
      onClose={() => {}}
      onOpen={open}
      onRelation={relation}
      onTag={() => {}}
    />
  );
  try {
    await act(async () => root.render(render('text')));
    expect(host.textContent).toContain('3 passages dans 2 textes');
    expect(host.querySelector('table')).toBeNull();
    expect(host.querySelectorAll('.tag-filter-passage')).toHaveLength(3);
    await act(async () => root.render(render('table')));
    expect(host.querySelectorAll('tbody tr')).toHaveLength(3);
    expect(host.querySelector('thead')?.textContent).toContain('Résumé');
    expect(host.querySelector('th')?.textContent).toBe('Passage');
    expect(host.querySelector('tbody')?.textContent?.match(/Première page/g)).toHaveLength(1);
    expect(host.querySelector('tbody')?.textContent).toContain('Deuxième page');
    expect(host.querySelector('tbody')?.textContent).toContain('Hérité');
    expect(host.querySelector('tbody tr:last-child')?.textContent).toContain('À préciser');
    await act(async () =>
      host.querySelector<HTMLButtonElement>('.tag-table-relations button')!.click(),
    );
    expect(relation).toHaveBeenCalledWith({ kind: 'source', id: 'note', title: 'Une note' });
    await act(async () =>
      host.querySelector<HTMLButtonElement>('tbody tr:last-child .tag-table-passage')!.click(),
    );
    expect(open).toHaveBeenCalledWith(
      expect.objectContaining({ section: 'Deuxième page', node: 'c' }),
    );
    await act(async () =>
      root.render(
        <TagFilterView
          project={p}
          filter={{ kind: 'query', label: '#histoire', name: 'Mes extraits', passages: [] }}
          onOpen={open}
          onClose={() => {}}
          onRelation={relation}
          onTag={() => {}}
        />,
      ),
    );
    expect(host.querySelector('h1')?.textContent).toBe('Mes extraits');
    expect(host.textContent).toContain('Aucun passage ne correspond à cette recherche.');
    expect(host.querySelector('.smart-tag')).toBeNull();
    expect(p).toEqual(original);

    const draft = structuredClone(p);
    draft.sections[1].text = ' \t ';
    draft.sections[1].outline!.nodes[0].tagIds = [tag.id];
    for (const mode of ['text', 'table'] as const) {
      await act(async () => root.render(render(mode, draft)));
      const button = host.querySelector<HTMLElement>(
        '[aria-label="Ouvrir le passage original dans Deuxième page"]',
      )!;
      expect(button.textContent).toBe('Passage vide');
      expect(button.getAttribute('aria-description')).toBe('Passage vide');
      await act(async () => button.click());
      expect(open).toHaveBeenLastCalledWith(expect.objectContaining({ node: 'c', text: ' \t ' }));
    }
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
