import { useEffect, useState } from 'react';
import type { Project } from '../contracts/project';
import type { Source } from '../contracts/sources';
import { native, request } from '../platform/client';

interface VaultResults {
  path: string;
  term: string;
  version: number;
  sources: Source[];
  busy: boolean;
  error: string;
}

export function useVaultSearch(project: Project | null, query: string, version = 0) {
  const path = project?.path;
  const term = query.trim();
  const [attempt, setAttempt] = useState(0);
  const retry = () => setAttempt((n) => n + 1);
  const [result, setResult] = useState<VaultResults | null>(null);
  useEffect(() => {
    setResult(null);
    if (!path || !term) return;
    let active = true;
    let titles: Source[] = [];
    const started = performance.now();
    const publish = (sources: Source[], busy: boolean, error = '') => {
      if (active) setResult({ path, term, version, sources, busy, error });
    };
    async function fullSearch() {
      try {
        const sources = await request('search', { query: term, projectPath: path });
        if (!active) return;
        if (!titles.length) {
          publish(sources, false);
          return;
        }
        // Keep the visible cards on their original page when the ranked results arrive.
        const byId = new Map(titles.map((source) => [source.id, source]));
        for (const source of sources) byId.set(source.id, source);
        publish(Array.from(byId.values()), false);
      } catch (error) {
        publish(titles, false, String(error));
      }
    }
    let timer = setTimeout(async () => {
      if (!native) {
        await fullSearch();
        return;
      }
      try {
        titles = await request('search', { query: term, projectPath: path, titlesOnly: true });
        if (titles.length) publish(titles, true);
      } catch {
        // The complete search can still succeed if the title lookup failed.
      }
      if (active) timer = setTimeout(fullSearch, Math.max(0, 220 - (performance.now() - started)));
    }, 75);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [path, term, version, attempt]);
  if (result && result.path === path && result.term === term && result.version === version)
    return { ...result, retry };
  return { retry, sources: [], busy: !!path && !!term, error: '' };
}
