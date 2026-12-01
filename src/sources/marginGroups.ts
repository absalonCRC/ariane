import type { VisibleText } from '../editor/types';
import { suggestionLineKey, visibleSuggestionLines, type SuggestionLine } from '../enrichment/passages';
import type { EntityBatch } from '../contracts/entities';
import type { Section } from '../contracts/project';
import type { Source } from '../contracts/sources';
import type { MarginGroup } from './marginLayout';

export function marginGroups(
  viewport: VisibleText | null,
  entries: { block: SuggestionLine; sources: Source[] }[],
  openGroup: string | number | null,
) {
  if (!viewport) return [];
  const groups = entries.flatMap(({ block, sources }) => {
    const line = viewport.paragraphs.find((paragraph) => {
      if (paragraph.from === undefined || paragraph.from < block.from || paragraph.from >= block.to)
        return false;
      return block.text.slice(paragraph.from - block.from).startsWith(paragraph.text);
    });
    if (!line || !Number.isFinite(line.top) || !sources.length) return [];
    return [{
      id: suggestionLineKey(block), top: line.top, sources,
      anchor: { section: block.section, node: block.node, from: block.lineOffset, to: block.lineEnd },
    }];
  }).sort((a, b) => a.top - b.top);
  let bottom = -Infinity;
  return groups.map((group) => {
    const top = Math.max(bottom, group.top);
    bottom = top + (openGroup === group.id
      ? Math.min(group.sources.length * 54, 250) + 34
      : Math.min(group.sources.length, 2) * 54 + (group.sources.length > 2 ? 24 : 0)) + 12;
    return { ...group, top };
  });
}

export function mergeDetectedSources(
  groups: MarginGroup[],
  viewport: VisibleText | null,
  sections: Section[],
  batches: EntityBatch[],
  catalog: readonly Source[],
) {
  if (!viewport || !batches.length || !catalog.length) return groups;
  const lines = visibleSuggestionLines(sections, viewport);
  const byId = new Map(groups.map((group) => [group.id, { ...group, sources: [...group.sources] }]));
  const sources = new Map(catalog.map((source) => [source.id, source]));
  for (const batch of batches) {
    const section = sections.find((item) => item.id === batch.section);
    if (!section || section.text !== batch.text) continue;
    for (const mention of batch.mentions) {
      const source = mention.sourceId && sources.get(mention.sourceId);
      if (!source) continue;
      const line = lines.find((item) =>
        item.section === batch.section && item.lineOffset <= mention.from && mention.from < item.lineEnd,
      );
      if (!line) continue;
      const paragraph = viewport.paragraphs.find((item) =>
        item.from !== undefined && item.from >= line.from && item.from < line.to &&
        line.text.slice(item.from - line.from).startsWith(item.text),
      );
      if (!paragraph || !Number.isFinite(paragraph.top)) continue;
      const id = suggestionLineKey(line);
      const group = byId.get(id) ?? {
        id, top: paragraph.top, sources: [],
        anchor: { section: line.section, node: line.node, from: line.lineOffset, to: line.lineEnd },
      };
      const detected = { ...source, matched: section.text.slice(mention.from, mention.to), score: 100 };
      const existing = group.sources.findIndex((item) => item.id === source.id);
      if (existing >= 0) group.sources[existing] = detected;
      else group.sources.unshift(detected);
      byId.set(id, group);
    }
  }
  return [...byId.values()].sort((a, b) => a.top - b.top);
}
