// @vitest-environment jsdom
import { titleContexts } from '../src/project/titleContexts';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { Palette } from '../src/app/Palette';

describe('navigation des résultats de la palette', () => {
  it('garde le focus dans le champ et exécute le résultat choisi au clavier', async () => {
    (
      globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    const host = document.createElement('div');
    const panel = document.createElement('div');
    document.body.append(host, panel);
    const root = createRoot(host);
    const first = vi.fn();
    const second = vi.fn();
    await act(async () =>
      root.render(
        <Palette
          commands={[
            { id: 'alpha', label: 'Alpha', action: first },
            { id: 'beta', label: 'Beta', action: second },
          ]}
          open
          onOpen={() => {}}
          onClose={() => {}}
          searchScope="project"
          onTextSearch={() => {}}
          onNextMatch={() => {}}
          panel={panel}
        />,
      ),
    );
    const input = panel.querySelector('input')!;
    expect(document.activeElement).toBe(input);
    const reveal = vi.fn();
    panel.querySelector<HTMLElement>('#palette-result-1')!.scrollIntoView = reveal;
    await act(async () =>
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })),
    );
    expect(input.getAttribute('aria-activedescendant')).toBe('palette-result-1');
    expect(reveal).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(input);
    await act(async () =>
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })),
    );
    expect(second).toHaveBeenCalledOnce();
    expect(first).not.toHaveBeenCalled();
    await act(async () => root.unmount());
    host.remove();
    panel.remove();
  });
});

it('moves between editor occurrences immediately without displaying a result list', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement('div'),
    panel = document.createElement('div');
  document.body.append(host, panel);
  const root = createRoot(host),
    onNextMatch = vi.fn(),
    onTextSearch = vi.fn(),
    onClose = vi.fn();
  try {
    await act(async () =>
      root.render(
        <Palette
          commands={[]}
          open
          textSearch
          initialQuery="lune"
          position={{ query: 'lune', index: 1, total: 3, singleScene: true }}
          onOpen={() => {}}
          onClose={onClose}
          searchScope="project"
          onTextSearch={onTextSearch}
          onNextMatch={onNextMatch}
          panel={panel}
        />,
      ),
    );
    const input = panel.querySelector('input')!;
    expect(onTextSearch).toHaveBeenCalledWith('lune');
    expect(input.getAttribute('role')).toBe('searchbox');
    expect(panel.querySelector('[role=listbox]')).toBeNull();
    await act(async () =>
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })),
    );
    expect(onNextMatch).toHaveBeenLastCalledWith('lune', false);
    await act(async () =>
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })),
    );
    expect(onNextMatch).toHaveBeenLastCalledWith('lune', true);
    expect(document.activeElement).toBe(input);
    for (const [label, backwards] of [
      ['Occurrence suivante', false],
      ['Occurrence précédente', true],
    ] as const) {
      const arrow = panel.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!;
      arrow.focus();
      await act(async () => arrow.click());
      expect(onNextMatch).toHaveBeenLastCalledWith('lune', backwards);
      expect(document.activeElement).toBe(input);
      expect(input.value).toBe('lune');
    }
    expect(onClose).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    panel.remove();
  }
});

it('announces an empty search across both scopes only once source results are known', async () => {
  const host = document.createElement('div'), panel = document.createElement('div');
  document.body.append(host, panel);
  const root = createRoot(host);
  const render = (sourcesEmpty: boolean) => act(async () => root.render(
    <Palette
      commands={[]} open textSearch initialQuery="brume"
      position={{ query: 'brume', index: 0, total: 0, singleScene: true }}
      onOpen={() => {}} onClose={() => {}} searchScope="project"
      onTextSearch={() => {}} onNextMatch={() => {}}
      panel={panel} sourcesEmpty={sourcesEmpty}
    />,
  ));
  try {
    await render(false);
    expect(panel.querySelector('.palette-scope')?.textContent).toBe('Aucune occurrence dans cette scène');
    await render(true);
    expect(panel.querySelector('.palette-scope')?.textContent).toBe(
      'Aucun résultat dans cette scène ni dans les sources',
    );
    expect(panel.querySelectorAll('[role="status"]')).toHaveLength(1);
    expect(panel.querySelector('input')).toBe(document.activeElement);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    panel.remove();
  }
});

it('disambiguates repeated section titles with the shortest ancestry after a rename', () => {
  const sections = [
    { id: 'n', title: 'Nord', parent: null }, { id: 's', title: 'Sud', parent: null },
    { id: 'v1', title: 'Veille', parent: 'n' }, { id: 'v2', title: 'Veille', parent: 's' },
    { id: 'a', title: 'Matin', parent: 'v1' }, { id: 'b', title: 'Matin', parent: 'v2' },
    { id: 'c', title: 'Unique', parent: null },
  ];
  const contexts = titleContexts(sections, 'Livre', 'Sans titre');
  expect([contexts.get('a'), contexts.get('b'), contexts.get('c')]).toEqual(['Nord › Veille', 'Sud › Veille', undefined]);
  expect(titleContexts(sections.map(s => s.id === 'n' ? { ...s, title: 'Ouest' } : s), 'Livre', 'Sans titre').get('a')).toBe('Ouest › Veille');
});

it('matches accents and ligatures, preserves the displayed title and keeps focus after clearing', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement('div'), panel = document.createElement('div');
  document.body.append(host, panel);
  const root = createRoot(host), action = vi.fn(), onClose = vi.fn();
  try {
    await act(async () => root.render(
      <Palette
        commands={[
          { id: 'one', label: 'Au cœur de l’été', action },
          { id: 'two', label: 'Scène', context: 'Cœur de l’été', action },
        ]}
        open textSearch initialQuery="/coeur de l'ete"
        onOpen={() => {}} onClose={onClose} searchScope="project"
        onTextSearch={() => {}} onNextMatch={() => {}} panel={panel}
      />,
    ));
    const input = panel.querySelector('input')!;
    expect([...panel.querySelectorAll('[role=option] mark')].map(m => m.textContent))
      .toEqual(['cœur de l’été', 'Cœur de l’été']);
    await act(async () => input.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, isComposing: true, key: 'Enter' }),
    ));
    expect(action).not.toHaveBeenCalled();
    const clear = panel.querySelector<HTMLButtonElement>('[aria-label="Effacer la recherche"]')!;
    clear.focus();
    await act(async () => clear.click());
    expect(input.value).toBe('');
    expect(document.activeElement).toBe(input);
    expect(onClose).not.toHaveBeenCalled();
    expect(panel.querySelector('[role=listbox]')).toBeNull();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    panel.remove();
  }
});

it('matches separate words across title, parent and type, keeping the chosen ID on refresh', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement('div'), panel = document.createElement('div');
  document.body.append(host, panel);
  const root = createRoot(host);
  const north = vi.fn(), south = vi.fn();
  const commands = [
    { id: 'n', label: 'Le cœur', context: 'La vallée du Nord', action: north },
    { id: 's', label: 'Le cœur', context: 'La vallée du Sud', action: south },
  ].map(c => ({ ...c, sectionKind: 'scene' as const, detail: 'Scène' }));
  const render = (items: typeof commands) => act(async () => root.render(
    <Palette commands={items} open sections onOpen={vi.fn()} onClose={vi.fn()}
      searchScope="synthetic" onTextSearch={vi.fn()} onNextMatch={vi.fn()} panel={panel} />,
  ));
  const key = (key: string) => act(async () => {
    panel.querySelector('input')!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
  try {
    await render(commands);
    const input = panel.querySelector('input')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'vallee scene coeur');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect([...panel.querySelectorAll('[aria-selected=true] mark')].map(e => e.textContent))
      .toEqual(['cœur', 'vallée', 'Scène']);
    await key('PageDown');
    expect(panel.querySelector('.palette-rank')?.textContent).toBe('2 / 2');
    await render([...commands].reverse());
    expect(panel.querySelector('[aria-selected=true]')?.textContent).toContain('Sud');
    await key('Enter');
    expect(south).toHaveBeenCalledOnce();
    await render([commands[0]]);
    await key('Enter');
    expect(north).not.toHaveBeenCalled();
    await key('ArrowDown');
    await key('Enter');
    expect(north).toHaveBeenCalledOnce();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    panel.remove();
  }
});

it('keeps a bounded list and an accessible active option when jumping across 2,000 sections', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement('div'), panel = document.createElement('div');
  document.body.append(host, panel);
  const root = createRoot(host);
  const open = vi.fn();
  const commands = Array.from({ length: 2000 }, (_, i) => ({
    id: String(i), label: 'Scène ' + i, sectionText: '**Mer** calme', sectionKind: 'scene' as const, action: () => open(i),
  }));
  try {
    await act(async () => root.render(
      <Palette commands={commands} open sections onOpen={vi.fn()} onClose={vi.fn()}
        searchScope="synthetic" onTextSearch={vi.fn()} onNextMatch={vi.fn()} panel={panel} />,
    ));
    const input = panel.querySelector('input')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'scene');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const key = (key: string) => act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    });
    await key('ArrowUp');
    const active = document.getElementById(input.getAttribute('aria-activedescendant')!)!;
    expect(active.querySelector('.section-excerpt')?.textContent).toBe('Mer calme');
    expect(active.getAttribute('aria-posinset')).toBe('2000');
    expect(active.getAttribute('aria-setsize')).toBe('2000');
    expect(panel.querySelectorAll('[role=option]').length).toBeLessThan(25);
    expect(document.activeElement).toBe(input);
    await key('Enter');
    expect(open).toHaveBeenCalledWith(1999);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    panel.remove();
  }
});
