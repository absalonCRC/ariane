// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { SourceOccurrences } from '../src/sources/SourceOccurrences';
import { Reader } from '../src/sources/Reader';
import type { Section } from '../src/contracts/project';
import type { Source } from '../src/contracts/sources';
it('shows separate reference and name counts while keeping precise navigation', async () => {
  (
    globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  const source = {
    id: '0123456789-entity',
    fingerprint: 'abcdef012345',
    vaultId: 'v',
    title: 'Élise',
    aliases: [],
    kind: 'Personne',
    fields: {},
    tags: [],
    text: '',
    path: 'Élise.md',
    matched: null,
    page: null,
    score: 0,
  } satisfies Source;
  const text = 'Élise. [@source-0123456789-abcdef01]';
  const section = {
    id: 'scene',
    title: 'Scène',
    text,
    parent: null,
    position: 0,
    kind: 'scene',
    revision: 0,
    synopsis: '',
    status: '',
    goal: 0,
  } satisfies Section;
  const host = document.createElement('div');
  const root = createRoot(host);
  const locate = vi.fn();
  try {
    await act(async () =>
      root.render(<SourceOccurrences source={source} sections={[section]} onLocate={locate} />),
    );
    expect(host.querySelector('summary')?.getAttribute('aria-label')).toBe(
      'Dans le manuscrit : 1 référence explicite et 1 mention du nom',
    );
    expect(host.textContent).toContain('ne confirment ni l’identité ni une association');
    const buttons = host.querySelectorAll<HTMLButtonElement>('.source-occurrences > button');
    expect(buttons).toHaveLength(2);
    expect(buttons[0].querySelector('mark')?.textContent).toBe('Référence');
    expect(buttons[1].querySelector('mark')?.textContent).toBe('Élise');
    await act(async () => buttons[0].click());
    expect(locate).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'reference', from: 7, to: text.length }),
    );
    const repeated = { ...section, text: text + ' Élise'.repeat(20) };
    await act(async () => root.render(<SourceOccurrences source={source} sections={[repeated]} onLocate={locate} />));
    expect(host.querySelector('summary')?.getAttribute('aria-label')).toContain('21 mentions du nom');
    expect(host.querySelectorAll('.source-occurrences > button:not(.occurrences-more)')).toHaveLength(13);
    await act(async () => host.querySelector<HTMLButtonElement>('.occurrences-more')!.click());
    const last = [...host.querySelectorAll<HTMLButtonElement>('.source-occurrences > button')].at(-1)!;
    expect(last.querySelector('mark')?.nextSibling?.textContent ?? '').toBe('');
    await act(async () => last.click());
    expect(locate).toHaveBeenLastCalledWith(expect.objectContaining({ from: repeated.text.lastIndexOf('Élise'), kind: 'mention' }));
  } finally {
    await act(async () => root.unmount());
  }
});

it('keeps one reference block after source text when the reader rerenders', async () => {
  (
    globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  const source = {
    id: '0123456789-entity',
    fingerprint: 'abcdef012345',
    vaultId: 'v',
    title: 'Élise',
    aliases: [],
    kind: 'Note',
    fields: {},
    tags: [],
    text: 'Le texte de la source.',
    path: 'Élise.md',
    matched: null,
    page: null,
    score: 0,
  } satisfies Source;
  const section = {
    id: 'scene',
    title: 'Scène',
    text: 'Élise.',
    parent: null,
    position: 0,
    kind: 'scene',
    revision: 0,
    synopsis: '',
    status: '',
    goal: 0,
  } satisfies Section;
  const host = document.createElement('div');
  const root = createRoot(host);
  const props = {
    source,
    sections: [section],
    onOccurrence: vi.fn(),
    onClose: vi.fn(),
    projectPath: 'project',
    onChange: vi.fn(),
    onRead: vi.fn(),
    onLocate: vi.fn(),
  };
  try {
    await act(async () => root.render(<Reader {...props} />));
    await act(async () =>
      root.render(<Reader {...props} sections={[{ ...section, text: 'Élise revient.' }]} />),
    );
    expect(host.querySelectorAll('.source-occurrences')).toHaveLength(1);
    const prose = host.querySelector('.read-prose');
    const references = host.querySelector('.source-occurrences');
    expect(prose?.textContent).toContain('Le texte de la source.');
    expect(
      prose!.compareDocumentPosition(references!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    const description = 'Le texte de la source.';
    const card = { ...source, text: '# Élise\n\n' + description, fields: { Description: description } };
    await act(async () => root.render(<Reader {...props} source={card} />));
    expect(host.querySelectorAll('h1, h2')).toHaveLength(1);
    expect(host.querySelector('.read-prose p')?.textContent).toBe(description);
    expect(host.querySelector('.reader-fields')).toBeNull();
    const distinct = { ...card, text: '# Journal\n\nUne nuit.\n\n# Élise' };
    await act(async () => root.render(<Reader {...props} source={distinct} />));
    expect([...host.querySelectorAll('.read-prose h1')].map((h) => h.textContent)).toEqual([
      'Journal', 'Élise',
    ]);
    expect(host.querySelector('.reader-fields')?.textContent).toContain(description);
  } finally {
    await act(async () => root.unmount());
  }
});
