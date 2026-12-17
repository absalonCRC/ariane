import type { VisibleText } from '../editor/types';
import { suggestionLineKey, visibleSuggestionLines, type SuggestionLine } from '../enrichment/passages';
import type { EntityBatch } from '../contracts/entities';
import type { Section } from '../contracts/project';
import type { Source } from '../contracts/sources';
import type { MarginGroup } from './marginLayout';

export function marginGroups(
  viewport: VisibleText | null,
  entries: { block: SuggestionLine; sources: Source[] }[],
) {
  if (!viewport) return [];
  return entries.flatMap(({ block, sources }) => {
    const line = viewport.paragraphs.find((paragraph) => {
      if (paragraph.from === undefined || paragraph.from < block.from || paragraph.from >= block.to)
        return false;
      return block.text.slice(paragraph.from - block.from).startsWith(paragraph.text);
    });
    // Wider retrieval also returns links, shared tags and semantic suggestions.
    // Only literal matches belong to the line; the activity journal keeps the rest.
    const mentions = sources.filter(source => source.score === 100);
    if (!line || !Number.isFinite(line.top) || !mentions.length) return [];
    return [{
      id: suggestionLineKey(block), top: line.top, sources: mentions,
      anchor: { section: block.section, node: block.node, from: block.lineOffset, to: block.lineEnd },
    }];
  }).sort((a, b) => a.top - b.top);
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
  // Historical batches accumulate while reading. Only the sampled sections can
  // have anchors here, even when two scenes have identical text.
  const visible = new Map<string, SuggestionLine[]>();
  for (const line of lines) {
    const sectionLines = visible.get(line.section);
    if (sectionLines) sectionLines.push(line);
    else visible.set(line.section, [line]);
  }
  if (!visible.size) return groups;
  const byId = new Map(groups.map((group) => [group.id, { ...group, sources: [...group.sources] }]));
  const sources = new Map(catalog.map((source) => [source.id, source]));
  for (const batch of batches) {
    const sectionLines = visible.get(batch.section);
    if (!sectionLines) continue;
    const section = sections.find((item) => item.id === batch.section);
    if (!section || section.text !== batch.text) continue;
    const first = sectionLines[0].lineOffset;
    const end = sectionLines[sectionLines.length - 1].lineEnd;
    for (const mention of batch.mentions) {
      if (mention.from < first || mention.from >= end) continue;
      const source = mention.sourceId && sources.get(mention.sourceId);
      if (!source) continue;
      const line = sectionLines.find((item) =>
        item.lineOffset <= mention.from && mention.from < item.lineEnd,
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
