import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { MemorySuggestion } from '../src/enrichment/MemorySuggestion';
import type { MemoryController } from '../src/enrichment/useMemory';

it('shows a manuscript card’s type beside its title', () => {
  const memory = {
    suggestion: { kind: 'entity', id: 'jeanne' },
    result: { entities: [{ id: 'jeanne', title: 'Jeanne', kind: 'person' }] },
  } as unknown as MemoryController;
  const html = renderToStaticMarkup(
    <MemorySuggestion contextTop={0} railLeft={0} railWidth={190} memory={memory}
      openMenu={vi.fn()} setSurface={vi.fn()} suggestionExcerpt="" colors={{}}
      suggestionTitle="Jeanne" fail={vi.fn()} editor={{ current: null }} />,
  );
  expect(html).toContain('<span>Jeanne</span>');
  expect(html).toContain('<small>Personne<span class="suggestion-reason">');
  expect(html).toContain('Depuis votre texte');
});
