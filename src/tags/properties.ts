import type { EntityBatch } from '../contracts/entities';
import type { Project, OutlineNode, Section } from '../contracts/project';
import type { PropertyValue, TagProperty, PropertyRelation } from '../contracts/lineProperties';
import { entityKind } from '../enrichment/entityTypes';
import { effectiveTags } from './model';
export interface LineProperty {
  field: TagProperty;
  tag: string;
  value: PropertyValue;
  origin: 'direct' | 'inherited' | 'detected' | 'default';
  fromNode?: string;
}
export { validPropertyValue } from './propertyValues';
/** A scene split can move a stable node without rewriting every stored reference. */
export function lineReferenceSection(project: Project, section: string, node: string) {
  const matches = project.sections.filter(
    (s) => !s.trashed && s.outline?.nodes.some((n) => n.id === node),
  );
  return (
    matches.find((s) => s.id === section)?.id ?? (matches.length === 1 ? matches[0].id : undefined)
  );
}
export function lineMentions(
  project: Project,
  sectionId: string,
  nodeId: string,
  batches: EntityBatch[],
): { kind: string; relation: PropertyRelation }[] {
  const section = project.sections.find((s) => s.id === sectionId),
    nodes = section?.outline?.nodes ?? [];
  const index = nodes.findIndex((n) => n.id === nodeId);
  if (!section || index < 0) return [];
  const from = nodes[index].start,
    to = nodes[index + 1]?.start ?? section.text.length;
  const batch = batches.find(
    (b) =>
      b.section === sectionId && b.text.replace(/\n+$/, '') === section.text.replace(/\n+$/, ''),
  );
  return (
    batch?.mentions
      .filter((m) => m.sourceId && m.from >= from && m.to <= to)
      .map((m) => ({
        kind: entityKind(m.kind),
        relation: { kind: 'source', id: m.sourceId!, title: m.title },
      })) ?? []
  );
}
export function lineDetails(
  project: Project,
  sectionId: string,
  nodeId: string | null,
  batches: EntityBatch[] = [],
) {
  const sectionById = (id: string) => project.sections.find((s) => s.id === id);
  const section = sectionById(sectionId),
    nodes = new Map(section?.outline?.nodes.map((n) => [n.id, n]) ?? []),
    node = nodeId === null ? undefined : nodes.get(nodeId);
  if (!section || (nodeId !== null && !node)) return { tags: [], properties: [], mentions: [] };
  const mentions = nodeId === null ? [] : lineMentions(project, sectionId, nodeId, batches);
  const owner = node ?? section;
  const tags = effectiveTags(project.smartTags ?? [], project.sections, sectionId, nodeId);
  const properties = tags.flatMap(({ tag }) =>
    (tag.properties ?? []).map((field): LineProperty => {
      if (Object.prototype.hasOwnProperty.call(owner.properties ?? {}, field.id))
        return { field, tag: tag.id, value: owner.properties![field.id], origin: 'direct' };
      if (field.type === 'relation' && field.entityType) {
        const values = new Map(
          mentions
            .filter((m) => field.entityType === '*' || m.kind === entityKind(field.entityType!))
            .map((m) => [(m.relation as { id: string }).id, m.relation]),
        );
        if (values.size)
          return { field, tag: tag.id, value: [...values.values()], origin: 'detected' };
      }
      let parent: OutlineNode | undefined =
        field.inherit === false || !node?.parent ? undefined : nodes.get(node.parent);
      const seen = new Set<string>();
      while (parent && !seen.has(parent.id)) {
        seen.add(parent.id);
        if (
          Object.prototype.hasOwnProperty.call(parent.properties ?? {}, field.id) &&
          effectiveTags(project.smartTags ?? [], project.sections, sectionId, parent.id).some(
            (v) => v.tag.id === tag.id,
          )
        )
          return {
            field,
            tag: tag.id,
            value: parent.properties![field.id],
            origin: 'inherited',
            fromNode: parent.id,
          };
        parent = parent.parent ? nodes.get(parent.parent) : undefined;
      }
      const startingSection = node ? section.id : section.parent;
      let enclosing: Section | undefined =
        field.inherit === false || !startingSection ? undefined : sectionById(startingSection);
      seen.clear();
      while (enclosing && !seen.has(enclosing.id)) {
        seen.add(enclosing.id);
        if (
          Object.prototype.hasOwnProperty.call(enclosing.properties ?? {}, field.id) &&
          effectiveTags(project.smartTags ?? [], project.sections, enclosing.id).some(
            (v) => v.tag.id === tag.id,
          )
        )
          return {
            field,
            tag: tag.id,
            value: enclosing.properties![field.id],
            origin: 'inherited',
          };
        enclosing = enclosing.parent ? sectionById(enclosing.parent) : undefined;
      }
      return { field, tag: tag.id, value: field.defaultValue ?? null, origin: 'default' };
    }),
  );
  return { tags, properties, mentions, conflicts: node?.propertyConflicts };
}
