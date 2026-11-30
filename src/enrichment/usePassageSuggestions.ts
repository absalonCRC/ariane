import { useEffect, useRef, useState } from 'react';
import { request } from '../platform/client';
import type { Section } from '../contracts/project';
import type { Source } from '../contracts/sources';
import type { SaveState } from '../app/workspace/types';
import type { VisibleText } from '../editor/Editor';
import { passageKey, visiblePassages, type Passage } from './passages';

interface Entry {
  signature: string;
  version: string;
  depth: number;
  sources: Source[];
}

function sourcesAtDepth(block: Passage, entry: Entry | undefined, depth: number): Source[] {
  if (entry?.signature !== block.signature) return [];
  // Literal mentions are part of every level and can stay while the wider set refreshes.
  return entry.depth === depth
    ? entry.sources
    : entry.sources.filter((source) => source.score === 100);
}

export function usePassageSuggestions(
  path: string | undefined,
  sections: Section[],
  viewport: VisibleText | null,
  status: SaveState,
  enabled: boolean,
  depth: number,
  version: string,
  onSources: (sources: Source[]) => void,
  onStatus: (status: 'loading' | 'ready' | 'error') => void,
) {
  const cache = useRef(new Map<string, Entry>());
  const scope = useRef(path);
  if (scope.current !== path) {
    scope.current = path;
    cache.current.clear();
  }
  const blocks = viewport ? visiblePassages(sections, viewport) : [];
  const signature = JSON.stringify(blocks.map((p) => [passageKey(p), p.signature]));
  const [revision, setRevision] = useState(0);
  const latest = useRef(blocks);
  latest.current = blocks;
  const current = blocks.flatMap((block) => {
    const sources = sourcesAtDepth(block, cache.current.get(passageKey(block)), depth);
    return sources.length ? [{ block, sources }] : [];
  });

  useEffect(() => {
    const values = latest.current.flatMap((p) =>
      sourcesAtDepth(p, cache.current.get(passageKey(p)), depth),
    );
    onSources(enabled ? values : []);
  }, [signature, revision, enabled, path, depth, onSources]);

  useEffect(() => {
    if (!path || !enabled || status !== 'saved') return;
    let alive = true;
    const pending = blocks.filter((p) => {
      const old = cache.current.get(passageKey(p));
      return old?.signature !== p.signature || old.depth !== depth || old.version !== version;
    });
    if (!pending.length) {
      onStatus('ready');
      return;
    }
    onStatus('loading');
    const timer = setTimeout(() => {
      void (async () => {
        try {
          for (const block of pending) {
            const sources = block.text.trim()
              ? await request('suggest', {
                  text: block.text.slice(0, 8000),
                  depth,
                  allowEnd: true,
                  anchor: passageKey(block),
                })
              : [];
            if (!alive || scope.current !== path) return;
            cache.current.set(passageKey(block), {
              signature: block.signature,
              version,
              depth,
              sources,
            });
            setRevision((n) => n + 1);
          }
          onStatus('ready');
        } catch {
          if (alive) onStatus('error');
        }
      })();
    }, 100);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [path, signature, status, enabled, depth, version, onStatus]);
  return current;
}
