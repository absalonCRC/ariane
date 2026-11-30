import type { Source } from '../contracts/sources';
export interface MarginGroup {
  id: number | string;
  top: number;
  sources: Source[];
  annotationHeight?: number;
}

// Preserve passage anchors, then reserve the actual expanded card height.
export function marginLayout(
  groups: MarginGroup[],
  openGroup: number | string | null,
  expandedId: string | undefined,
  expandedHeight: number,
  measuredHeights?: ReadonlyMap<string, number>,
) {
  const gap = 12;
  let annotationBottom = -Infinity;
  const annotations = groups
    .filter((group) => group.annotationHeight !== undefined)
    .map((group) => {
      const top = Math.max(group.top, annotationBottom);
      const height = measuredHeights?.get(String(group.id)) ?? group.annotationHeight!;
      annotationBottom = top + height + gap;
      return { ...group, top, height };
    });
  let sourceBottom = -Infinity;
  let nextAnnotation = 0;
  const sources = groups
    .filter((group) => group.annotationHeight === undefined)
    .map((group) => {
      const count =
        openGroup === group.id ? group.sources.length : Math.min(2, group.sources.length);
      const visible = group.sources.slice(0, count);
      const expanded = visible.some((source) => source.id === expandedId);
      const height =
        measuredHeights?.get(String(group.id)) ??
        count * 54 +
          (expanded ? Math.max(0, expandedHeight - 54) : 0) +
          (group.sources.length > 2 ? 24 : 0);
      let top = Math.max(group.top, sourceBottom);
      while (
        nextAnnotation < annotations.length &&
        annotations[nextAnnotation].top < top + height + gap
      ) {
        const note = annotations[nextAnnotation++];
        top = Math.max(top, note.top + note.height + gap);
      }
      sourceBottom = top + height + gap;
      return { ...group, top, height };
    });
  return [...annotations, ...sources];
}
