import { useEffect, useMemo, useRef, useState } from 'react';
import { request } from '../platform/client';
import type { Section } from '../contracts/project';
import type { Source } from '../contracts/sources';
import type { SaveState } from '../app/workspace/types';
import type { VisibleText } from '../editor/Editor';
import { passageKey, visibleSuggestionLines, type SuggestionLine } from './passages';

const cacheKey = (line: SuggestionLine) => JSON.stringify([line.section, line.signature]);

interface Entry {
  signature: string;
  version: string;
  depth: number;
  sources: Source[];
}

function sourcesAtDepth(block: SuggestionLine, entry: Entry | undefined, depth: number): Source[] {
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
  const from = viewport?.from, text = viewport?.text;
  const blocks = useMemo(
    () => from === undefined || text === undefined ? [] : visibleSuggestionLines(sections, { from, text }),
    [sections, from, text],
  );
  const signature = useMemo(() => JSON.stringify(blocks.map(cacheKey)), [blocks]);
  const positions = useMemo(() => JSON.stringify(blocks.map((block) =>
    [passageKey(block), block.from, block.to, block.lineOffset, block.lineIndex])), [blocks]);
  const [revision, setRevision] = useState(0);
  const latest = useRef(blocks);
  latest.current = blocks;
  const current = useMemo(() => blocks.flatMap((block) => {
    const sources = sourcesAtDepth(block, cache.current.get(cacheKey(block)), depth);
    return sources.length ? [{ block, sources }] : [];
  }), [path, signature, positions, revision, depth]);

  useEffect(() => {
    const values = latest.current.flatMap((p) =>
      sourcesAtDepth(p, cache.current.get(cacheKey(p)), depth),
    );
    onSources(enabled ? values : []);
  }, [signature, revision, enabled, path, depth, onSources]);

  useEffect(() => {
    if (!path || !enabled || status !== 'saved') return;
    let alive = true;
    const pending = new Map(blocks.filter((p) => {
      const old = cache.current.get(cacheKey(p));
      return old?.signature !== p.signature || old.depth !== depth || old.version !== version;
    }).map((block) => [cacheKey(block), block]));
    if (!pending.size) {
      onStatus('ready');
      return;
    }
    onStatus('loading');
    const timer = setTimeout(() => {
      void (async () => {
        try {
          for (const [key, block] of pending) {
            const sources = block.text.trim()
              ? await request('suggest', {
                  text: block.text.slice(0, 8000),
                  depth,
                  allowEnd: true,
                  anchor: passageKey(block) + '\u001f' + block.lineIndex,
                })
              : [];
            if (!alive || scope.current !== path) return;
            const previous = cache.current.get(key);
            const unchanged = previous?.signature === block.signature && previous.depth === depth &&
              JSON.stringify(previous.sources) === JSON.stringify(sources);
            cache.current.set(key, {
              signature: block.signature,
              version,
              depth,
              sources: unchanged ? previous.sources : sources,
            });
            if (cache.current.size > 500) cache.current.delete(cache.current.keys().next().value!);
            if (!unchanged) setRevision((n) => n + 1);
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
