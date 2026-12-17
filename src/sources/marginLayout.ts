import type { Source } from '../contracts/sources';
export interface MarginGroup {
  id: number | string;
  top: number;
  sources: Source[];
  anchor?: { section: string; node: string | null; from: number; to: number };
  annotationHeight?: number;
  previewSource?: string;
}

export function previewMarginSource(
  groups: MarginGroup[],
  groupId: string,
  sourceId: string,
  top: number | null,
  fallback?: Source,
): MarginGroup[] {
  const group =
    groups.find((g) => g.id === groupId) ??
    groups.find((g) => g.id === 'pinned' && g.sources.some((s) => s.id === sourceId));
  const present = group?.sources.find((source) => source.id === sourceId);
  const source =
    present ?? groups.flatMap((g) => g.sources).find((s) => s.id === sourceId) ?? fallback;
  if (!source) return groups;
  if (group) {
    const sources = present ? group.sources : [...group.sources, { ...source, score: 100 }];
    return groups.map((g) => (g === group ? { ...g, sources, previewSource: sourceId } : g));
  }
  if (top === null) return groups;
  const index = groups.findIndex((g) => g.id !== 'pinned' && g.top > top);
  const next = [...groups];
  next.splice(index < 0 ? next.length : index, 0, {
    id: groupId,
    top,
    sources: [{ ...source, score: 100 }],
    previewSource: sourceId,
  });
  return next;
}

// Keep each real occurrence. Pins behind a stack remain directly accessible above the text.
export function withMarginPins(groups: MarginGroup[], pins: Source[], top: number): MarginGroup[] {
  if (!pins.length) return groups;
  const visible = new Set(groups.map((group) => group.sources[0]?.id));
  const sources = pins.filter((source) => !visible.has(source.id));
  return sources.length ? [{ id: 'pinned', top, sources }, ...groups] : groups;
}

// Only the resting stack participates in layout. Previews and readers float above it.
export function marginLayout(groups: MarginGroup[], measuredHeights?: ReadonlyMap<string, number>) {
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
      const height = measuredHeights?.get(String(group.id)) ?? 54;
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
  const ordered = [...annotations, ...sources].sort((a, b) => a.top - b.top);
  return ordered.map((group, i) => {
    const previous = ordered[i - 1];
    const next = ordered[i + 1];
    return {
      ...group,
      gapAbove: previous ? group.top - previous.top - previous.height : Infinity,
      gapBelow: next ? next.top - group.top - group.height : Infinity,
    };
  });
}
