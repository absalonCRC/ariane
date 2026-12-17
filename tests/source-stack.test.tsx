// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Source } from '../src/contracts/sources';
import { SourceStack } from '../src/sources/margin/SourceStack';

const sources: Source[] = Array.from({ length: 7 }, (_, i) => ({
  id: String(i),
  title: 'Fiche ' + i,
  text: 'Extrait ' + i,
  kind: 'Lieu',
  score: 100,
  aliases: [],
  fields: {},
  path: i + '.md',
  vaultId: 'v',
  fingerprint: String(i),
  tags: [],
  page: null,
  matched: 'Fiche ' + i,
}));
const read = vi.fn(),
  highlight = vi.fn(),
  remove = vi.fn();
let host: HTMLDivElement, root: ReturnType<typeof createRoot>;
function Stack({
  above = 50,
  below = 500,
  previewSource,
}: {
  above?: number;
  below?: number;
  previewSource?: string;
}) {
  const [selection, select] = useState<string | null>(null);
  return (
    <SourceStack
      group={{
        id: 'passage',
        top: 100,
        sources,
        previewSource,
        gapAbove: Infinity,
        gapBelow: Infinity,
      }}
      above={above}
      below={below}
      selection={selection}
      select={select}
      pinIds={new Set(['6'])}
      colors={{}}
      busy={false}
      blocked={false}
      onHighlight={highlight}
      onRemove={remove}
      onRead={read}
      onMenu={vi.fn()}
    />
  );
}
const front = () => host.querySelector<HTMLButtonElement>('.source-label')!;
const key = (key: string) =>
  act(() => {
    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key }));
  });
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.useFakeTimers();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.clearAllMocks();
});

it('ignores a passing pointer and reveals every source without a click on sustained hover', () => {
  act(() => root.render(<Stack />));
  const hover = () =>
    act(() => {
      front().dispatchEvent(new MouseEvent('pointerover', { bubbles: true }));
    });
  hover();
  act(() => {
    front().dispatchEvent(
      new MouseEvent('pointerout', { bubbles: true, relatedTarget: document.body }),
    );
    vi.advanceTimersByTime(200);
  });
  expect(host.querySelector('.source-stack-panel')).toBeNull();
  hover();
  act(() => {
    vi.advanceTimersByTime(150);
  });
  expect(host.querySelectorAll('[data-stack-entry]')).toHaveLength(7);
  expect(host.querySelector('.source-stack-count')?.textContent).toBe('7');
  expect(read).not.toHaveBeenCalled();
  expect(highlight).toHaveBeenLastCalledWith('passage', ['Fiche 0']);
  expect(front().getAttribute('aria-description')).toContain('7');
  expect(document.getElementById(front().getAttribute('aria-controls')!))
    .toBe(host.querySelector('.source-stack-panel'));
  const previous = document.activeElement;
  key('Escape');
  expect(front().getAttribute('aria-expanded')).toBe('false');
  expect(document.activeElement).toBe(previous);
});

it('previews, unpins and opens the last source from its own passage with a stable anchor', () => {
  act(() => root.render(<Stack above={450} below={50} />));
  act(() => front().focus());
  expect(host.querySelector('.source-stack')?.getAttribute('data-up')).toBe('true');
  key('ArrowUp');
  expect(document.activeElement?.textContent).toBe('Fiche 6');
  expect(host.textContent).not.toContain('Extrait');
  expect(highlight).toHaveBeenLastCalledWith('passage', ['Fiche 6']);
  act(() => host.querySelector<HTMLButtonElement>('.margin-unpin')!.click());
  expect(remove).toHaveBeenCalledWith('6');
  key('Escape');
  expect(document.activeElement).toBe(front());
  expect(front().getAttribute('aria-expanded')).toBe('false');
  expect(highlight).toHaveBeenLastCalledWith('passage', []);
  key('ArrowDown');
  key('End');
  act(() => (document.activeElement as HTMLButtonElement).click());
  expect(read).toHaveBeenCalledWith(sources[6], front());
});
it('brings a manuscript mention to the front temporarily without duplicating it', () => {
  act(() => root.render(<Stack previewSource="4" />));
  expect(front().textContent).toContain('Fiche 4');
  expect(host.querySelectorAll('[data-stack-entry]')).toHaveLength(7);
  act(() => root.render(<Stack />));
  expect(front().textContent).toContain('Fiche 0');
  expect(front().getAttribute('aria-expanded')).toBe('false');
});
