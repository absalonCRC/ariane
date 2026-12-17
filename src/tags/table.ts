import type { Project } from '../contracts/project';
import type { EntityBatch } from '../contracts/entities';
import type { TagPassage } from './passages';
import { effectiveTags } from './model';
import { lineDetails, type LineProperty } from './properties';
export function tagTableProjection(
  project: Project,
  passages: TagPassage[],
  batches: EntityBatch[],
) {
  const rows = passages.map((passage) => {
    const details = passage.node
      ? lineDetails(project, passage.section, passage.node, batches)
      : null;
    // Legacy passages lack a stable line identity. Only tag defaults can be attributed to them.
    const tags =
      details?.tags ?? effectiveTags(project.smartTags ?? [], project.sections, passage.section);
    const properties =
      details?.properties ??
      tags.flatMap(({ tag }) =>
        (tag.properties ?? []).map((field): LineProperty => ({
          field,
          tag: tag.id,
          value: field.defaultValue ?? null,
          origin: 'default',
        })),
      );
    return {
      passage,
      tags,
      conflicts: details?.conflicts,
      properties: new Map(properties.map((property) => [property.field.id, property])),
    };
  });
  const columns = [
    ...new Map(
      rows.flatMap((row) =>
        [...row.properties.values()].map((property) => [property.field.id, property] as const),
      ),
    ).values(),
  ];
  return { rows, columns, preferredWidth: 900 + columns.length * 180 };
}
export type TagTableProjection = ReturnType<typeof tagTableProjection>;
