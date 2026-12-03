import { ChangeSet } from '@codemirror/state';
import { diffChars } from 'diff';
import type { Section } from '../contracts/project';
import type { EntityBatch, EntityMention } from '../contracts/entities';
import { passageIndexAt, passageNodes } from './passages';

const word = /[\p{L}\p{N}_]/u;

function passageChanges(before: string, after: string) {
  let offset = 0;
  const edits: { from: number; to?: number; insert?: string }[] = [];
  for (const part of diffChars(before, after)) {
    if (part.added) edits.push({ from: offset, insert: part.value });
    else {
      if (part.removed) edits.push({ from: offset, to: offset + part.value.length });
      offset += part.value.length;
    }
  }
  return ChangeSet.of(edits, before.length);
}

/** Keep literal mentions in their original passage, even when that passage moves. */
export function rebaseEntities(batch: EntityBatch, section: Section): EntityBatch {
  if (batch.text === section.text)
    return batch.revision === section.revision ? batch : { ...batch, revision: section.revision };
  const old = passageNodes(batch.outline);
  const current = passageNodes(section.outline);
  const byId = new Map(current.map((node, index) => [node.id, index] as const));
  const groups = new Map<number, EntityMention[]>();
  for (const mention of batch.mentions) {
    const index = passageIndexAt(old, mention.from);
    if (
      mention.from < old[index].start ||
      mention.to <= mention.from ||
      mention.to > (old[index + 1]?.start ?? batch.text.length)
    )
      continue;
    const group = groups.get(index);
    if (group) group.push(mention);
    else groups.set(index, [mention]);
  }
  const mentions: EntityMention[] = [];
  for (const [index, node] of old.entries()) {
    const group = groups.get(index);
    if (!group) continue;
    const next = byId.get(node.id);
    if (next === undefined) continue;
    const start = current[next].start;
    const before = batch.text.slice(node.start, old[index + 1]?.start);
    const after = section.text.slice(start, current[next + 1]?.start);
    if (before === after) {
      const shift = start - node.start;
      for (const m of group)
        mentions.push(shift ? { ...m, from: m.from + shift, to: m.to + shift } : m);
      continue;
    }
    const changes = passageChanges(before, after);
    for (const m of group) {
      const oldFrom = m.from - node.start,
        oldTo = m.to - node.start;
      const from = changes.mapPos(oldFrom, 1),
        to = changes.mapPos(oldTo, -1);
      if (from >= to || after.slice(from, to) !== before.slice(oldFrom, oldTo)) continue;
      if (word.test(after[from - 1] ?? '') && !word.test(before[oldFrom - 1] ?? '')) continue;
      if (word.test(after[to] ?? '') && !word.test(before[oldTo] ?? '')) continue;
      mentions.push({ ...m, from: start + from, to: start + to });
    }
  }
  return {
    section: section.id,
    text: section.text,
    revision: section.revision,
    outline: section.outline,
    mentions,
  };
}
