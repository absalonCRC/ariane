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

function marginGroupItems(group: MarginGroup, openGroup: string | number | null) {
  const open = openGroup === group.id;
  const visible = open
    ? group.sources
    : group.sources.filter((source, index) => index < 2 || source.score === 100 || source.id === group.previewSource);
  const hidden = group.sources.length - visible.length;
  return { visible, hidden, open, hasToggle: hidden > 0 || (open && group.sources.some((source, index) => index >= 2 && source.score !== 100)) };
}

// Keep each real occurrence. A pin only needs an extra row when none is visible.
export function withMarginPins(
  groups: MarginGroup[],
  pins: Source[],
  top: number,
  openGroup: string | number | null,
): MarginGroup[] {
  if (!pins.length) return groups;
  const visible = new Set<string>();
  for (const group of groups)
    for (const source of marginGroupItems(group, openGroup).visible) visible.add(source.id);
  const sources = pins.filter(source => !visible.has(source.id));
  return sources.length ? [{ id: 'pinned', top, sources }, ...groups] : groups;
}

// Preserve passage anchors, then reserve the actual expanded card height.
export function marginLayout(
  groups: MarginGroup[],
  openGroup: number | string | null,
  expandedId: string | undefined,
  expandedHeight: number,
  measuredHeights?: ReadonlyMap<string, number>,
  expandedGroup?: string,
) {
  const gap = 12;
  let annotationBottom = -Infinity;
  const annotations = groups
    .filter((group) => group.annotationHeight !== undefined)
    .map((group) => {
      const top = Math.max(group.top, annotationBottom);
      const height = measuredHeights?.get(String(group.id)) ?? group.annotationHeight!;
      annotationBottom = top + height + gap;
      return { ...group, top, height, ...marginGroupItems(group, openGroup) };
    });
  let sourceBottom = -Infinity;
  let nextAnnotation = 0;
  const sources = groups
    .filter((group) => group.annotationHeight === undefined)
    .map((group) => {
      const items = marginGroupItems(group, openGroup);
      const expanded = (!expandedGroup || String(group.id) === expandedGroup) &&
        items.visible.some((source) => source.id === expandedId);
      const height =
        measuredHeights?.get(String(group.id)) ??
        items.visible.length * 54 +
          (expanded ? Math.max(0, expandedHeight - 54) : 0) +
          (items.hasToggle ? 24 : 0);
      let top = Math.max(group.top, sourceBottom);
      while (
        nextAnnotation < annotations.length &&
        annotations[nextAnnotation].top < top + height + gap
      ) {
        const note = annotations[nextAnnotation++];
        top = Math.max(top, note.top + note.height + gap);
      }
      sourceBottom = top + height + gap;
      return { ...group, top, height, ...items };
    });
  return [...annotations, ...sources];
}
