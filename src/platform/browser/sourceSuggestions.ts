import type { Source } from '../../contracts/sources';
import { normalizeText, normalizedTerm } from '../../editor/normalizedSearch';

const genericTags = new Set(['personne', 'lieu', 'concept']);
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const linkName = (target: string) =>
  normalizedTerm((target.split('/').at(-1) ?? '').trim().replace(/\.md$/i, ''));

export function previewSourceSuggestions(
  text: string,
  sources: Source[],
  depth: number,
  allowEnd: boolean,
): Source[] {
  if (!text.trim()) return [];
  const { value: input } = normalizeText(text);
  const next = allowEnd ? '(?![\\p{L}\\p{N}_])' : '(?![\\p{L}\\p{N}_]|$)';
  const notes = sources.map((source) => ({ source, title: normalizedTerm(source.title) }));
  const results = new Map<string, Source>();
  function add(source: Source, matched: string | null, score: number, via?: string) {
    if (!results.has(source.id)) results.set(source.id, { ...source, matched, score, via });
  }

  for (const { source, title } of notes) {
    const matched = [title, ...source.aliases.map(normalizedTerm)].find(
      (name) => name && new RegExp(`(?<![\\p{L}\\p{N}_])${escape(name)}${next}`, 'u').test(input),
    );
    if (matched) add(source, matched, 100);
  }

  function addLinks(seed: Source, score: number) {
    const titles = new Set(
      Array.from(seed.text.matchAll(/\[\[([^\]|#]+)[^\]]*\]\]/gu), ([, target]) =>
        linkName(target),
      ),
    );
    for (const { source, title } of notes) {
      if (titles.has(title)) add(source, seed.matched, score, seed.title);
    }
  }

  const mentioned = [...results.values()];
  if (depth >= 1) {
    for (const seed of mentioned) addLinks(seed, 80);
  }
  if (depth >= 2) {
    for (const seed of mentioned) {
      const tags = new Set(seed.tags.map(normalizedTerm).filter((tag) => !genericTags.has(tag)));
      for (const { source } of notes) {
        if (source.tags.some((tag) => tags.has(normalizedTerm(tag)))) add(source, seed.matched, 50, seed.title);
      }
    }
  }
  if (depth >= 4) {
    for (const seed of [...results.values()]) {
      if (seed.score < 100) addLinks(seed, 40);
    }
  }
  return [...results.values()]
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
    .slice(0, 18);
}
