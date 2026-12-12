// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { useVaultSearch } from '../src/sources/useVaultSearch';
import { FloatingVaultResults } from '../src/sources/FloatingVaultResults';
import type { Project } from '../src/contracts/project';
import type { Source } from '../src/contracts/sources';
const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('../src/platform/client', () => ({ native: true, request }));

it('keeps focused title hits when ranking completes, rejects stale replies and preserves titles on error', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.useFakeTimers();
  const calls: { resolve: (sources: Source[]) => void; reject: (error: Error) => void }[] = [];
  request.mockImplementation(
    () => new Promise<Source[]>((resolve, reject) => calls.push({ resolve, reject })),
  );
  const source = (id: string) => ({ id, title: id, text: id, kind: 'Lieu' }) as Source;
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const props = {
    colors: {},
    pinned: new Set<string>(),
    pinning: false,
    canPin: false,
    onPin: vi.fn(),
    onOpen: vi.fn(),
  };
  function Harness({ term, path }: { term: string; path: string }) {
    const results = useVaultSearch({ path } as Project, term);
    return <FloatingVaultResults {...props} {...results} onRetry={results.retry} query={term} />;
  }
  const render = (term: string, path = 'one') =>
    act(async () => root.render(<Harness term={term} path={path} />));
  const tick = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  const reply = (n: number, ids: string[]) => act(async () => calls[n].resolve(ids.map(source)));
  const fail = (n: number) => act(async () => calls[n].reject(new Error('Index indisponible')));
  const titles = () => [...host.querySelectorAll('strong')].map((e) => e.textContent);
  try {
    await render('port');
    await tick(75);
    expect(request).toHaveBeenLastCalledWith('search', {
      query: 'port',
      titlesOnly: true,
      projectPath: 'one',
    });
    await reply(0, ['Port']);
    const first = host.querySelector<HTMLButtonElement>('.vault-result-open')!;
    first.focus();
    expect(titles()).toEqual(['Port']);
    await tick(145);
    expect(request).toHaveBeenLastCalledWith('search', { query: 'port', projectPath: 'one' });
    await reply(1, ['Quai', 'Port']);
    expect(titles()).toEqual(['Port', 'Quai']);
    expect(document.activeElement).toBe(first);
    await render('ancien');
    await tick(75);
    await reply(2, ['Ancien']);
    await tick(145);
    await render('neuf');
    await tick(75);
    await reply(3, ['Périmé']);
    expect(titles()).toEqual([]);
    await render('neuf', 'two');
    await tick(75);
    await reply(4, ['Autre projet']);
    expect(titles()).toEqual([]);
    await reply(5, ['Neuf']);
    await tick(145);
    await fail(6);
    expect(titles()).toEqual(['Neuf']);
    expect(host.querySelector('[role=alert]')?.textContent).toContain('Index indisponible');
    await render('absent');
    await tick(75);
    await fail(7);
    await tick(145);
    await reply(8, []);
    expect(host.textContent).toContain('Aucune source correspondante');
    await render('');
    await tick(250);
    expect(calls).toHaveLength(9);
    await render('lieu');
    await tick(75);
    await reply(9, Array.from({ length: 20 }, (_, i) => `Lieu ${i + 1}`));
    await tick(145);
    await reply(10, ['Le rivage', 'Lieu 1']);
    expect(titles()).toEqual(['Lieu 1', 'Lieu 2']);
    expect(host.querySelector('.vault-result-pages small')?.textContent).toContain('21');
    await render('marais');
    await tick(75);
    await reply(11, []);
    await tick(145);
    await fail(12);
    const retry = host.querySelector<HTMLButtonElement>('[role=alert] button')!;
    expect(retry.textContent).toBe('Réessayer');
    await act(async () => retry.click());
    await tick(75);
    await reply(13, ['Marais']);
    await tick(145);
    await reply(14, ['Marais', 'Jardin']);
    expect(titles()).toEqual(['Marais', 'Jardin']);
    expect(host.querySelector('[role=alert]')).toBeNull();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.useRealTimers();
  }
});
