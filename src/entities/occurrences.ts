import type { EntityCatalog, EntityIdentity } from '../contracts/entityIdentity';
import type { Project } from '../contracts/project';
import type { EntityBatch } from '../contracts/entities';
import type { Source } from '../contracts/sources';
import { sectionsForSearch } from '../project/tree';
import { occurrenceExcerpt, sourceOccurrences } from '../sources/occurrences';
import { canonicalEntity } from './model';
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
// Inline batches precede the catalog snapshot. Never let a superseded
// detection choose an identity in a newer revision of the same text.
export function currentEntityBatches(project: Project, batches: EntityBatch[]) {
  const sections = new Map(project.sections.map((s) => [s.id, s]));
  const live = new Map<string, EntityBatch>();
  for (const batch of batches) {
    const s = sections.get(batch.section);
    if (
      s &&
      !s.trashed &&
      s.revision === batch.revision &&
      s.text === batch.text &&
      !live.has(s.id)
    )
      live.set(s.id, batch);
  }
  return live;
}

export function identityOccurrences(
  project: Project,
  catalog: EntityCatalog,
  entity: EntityIdentity,
  live: ReadonlyMap<string, EntityBatch>,
  sources: Source[],
) {
  const synthetic: Source = {
    id: entity.id,
    vaultId: '',
    path: '',
    title: entity.title,
    kind: entity.kind,
    aliases: entity.aliases,
    text: '',
    fields: {},
    tags: [],
    page: null,
    matched: null,
    score: 0,
    fingerprint: '',
  };
  const names = new Set([entity.title, ...entity.aliases].map(fold));
  const homonyms = catalog.entities.filter(
    (e) =>
      !e.redirect && e.id !== entity.id && [e.title, ...e.aliases].some((n) => names.has(fold(n))),
  );
  const assigned = (source: string | null, detected: string | null) => {
    const owners = catalog.entities.filter(
      (e) =>
        !e.redirect &&
        ((source && e.sourceIds.includes(source)) ||
          (!source && detected && e.detectedIds.includes(detected))),
    );
    return owners.length === 1 ? canonicalEntity(catalog, owners[0].id) : undefined;
  };
  const order = new Map(sectionsForSearch(project.sections).map((scene, i) => [scene.id, i]));
  const results = sourceOccurrences(project.sections, synthetic).flatMap((hit) => {
    const from = hit.from,
      to = hit.to,
      section = project.sections.find((s) => s.id === hit.section)!;
    const batch = live.get(hit.section),
      mention = batch?.mentions.find((m) => m.from === from && m.to === to);
    const resolved = mention ? assigned(mention.sourceId, mention.entityId) : undefined;
    if (resolved && resolved.id !== entity.id) return [];
    const matchingSources = sources.filter((s) =>
      [s.title, ...s.aliases].some((n) => fold(n) === fold(hit.matched)),
    );
    const ambiguous =
      !resolved &&
      (homonyms.some((e) => [e.title, ...e.aliases].some((n) => fold(n) === fold(hit.matched))) ||
        matchingSources.length > 1);
    return [
      {
        ...hit,
        from,
        to,
        node:
          [...(section.outline?.nodes ?? [])].reverse().find((n) => n.start <= from)?.id ?? null,
        ambiguous,
      },
    ];
  });
  for (const batch of live.values()) {
    const section = project.sections.find((s) => s.id === batch.section)!;
    for (const mention of batch.mentions) {
      if (
        assigned(mention.sourceId, mention.entityId)?.id !== entity.id ||
        mention.from < 0 ||
        mention.to > batch.text.length ||
        mention.to <= mention.from
      )
        continue;
      const from = mention.from,
        to = mention.to;
      const hit = {
        key: section.id + ':' + from,
        section: section.id,
        title: section.title,
        from,
        to,
        matched: batch.text.slice(from, to),
        kind: 'mention' as const,
        ...occurrenceExcerpt(batch.text, from, to),
        node:
          [...(section.outline?.nodes ?? [])].reverse().find((n) => n.start <= from)?.id ?? null,
        ambiguous: false,
      };
      const i = results.findIndex((r) => r.key === hit.key);
      if (i < 0) results.push(hit);
      else results[i] = hit;
    }
  }
  for (const source of sources.filter((s) => entity.sourceIds.includes(s.id))) {
    for (const hit of sourceOccurrences(project.sections, source).filter(
      (h) => h.kind === 'reference',
    )) {
      if (results.some((r) => r.key === hit.key)) continue;
      const section = project.sections.find((s) => s.id === hit.section)!;
      results.push({
        ...hit,
        from: hit.from,
        to: hit.to,
        node:
          [...(section.outline?.nodes ?? [])].reverse().find((n) => n.start <= hit.from)?.id ??
          null,
        ambiguous: false,
      });
    }
  }
  return results.sort(
    (a, b) =>
      (order.get(a.section) ?? Infinity) - (order.get(b.section) ?? Infinity) || a.from - b.from,
  );
}
