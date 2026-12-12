import type { EntityMention } from '../../contracts/entities';
import type { Source } from '../../contracts/sources';
import { normalizeText, normalizedTerm, originalOffsets } from '../../editor/normalizedSearch';
import { searchableText } from '../../sources/occurrences';

export function previewEntityMentions(text: string, sources: Source[]): EntityMention[] {
  const owners = new Map<string, Source | null>();
  for (const source of sources) {
    if (!source.path.toLowerCase().endsWith('.md')) continue;
    for (const name of [source.title, ...source.aliases]) {
      const term = normalizedTerm(name);
      if (Array.from(term).length < 3) continue;
      const previous = owners.get(term);
      owners.set(term, previous === undefined || previous?.id === source.id ? source : null);
    }
  }
  if (!text || !owners.size) return [];
  const names = [...owners.keys()]
    .sort((a, b) => b.length - a.length)
    .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}_])(?:${names.join('|')})(?![\\p{L}\\p{N}_])`,
    'gu',
  );
  const body = normalizeText(searchableText(text));
  const offset = originalOffsets(body);
  return Array.from(body.value.matchAll(pattern)).flatMap((match) => {
    const source = owners.get(match[0]);
    if (!source) return [];
    return [{
      from: offset(match.index),
      to: offset(match.index + match[0].length, true),
      title: source.title,
      kind: source.kind,
      sourceId: source.id,
      entityId: null,
    }];
  });
}
