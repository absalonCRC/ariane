import { useCallback, useEffect, useRef, type ComponentProps } from 'react';
import { useContextMenu } from '../../components/ContextMenu';
import { Presence } from '../../components/Presence';
import type { Settings } from '../../contracts/settings';
import type { Source } from '../../contracts/sources';
import type { VisibleText } from '../../editor/types';
import { passageKey } from '../../enrichment/passages';
import { MemorySuggestion } from '../../enrichment/MemorySuggestion';
import type { InlineAnnotationTools } from '../../project/useInlineAnnotations';
import { marginLayout, previewMarginSource, type MarginGroup } from '../../sources/marginLayout';
import { DocumentaryMargin } from '../../sources/margin/DocumentaryMargin';
import type { useDocumentaryRail } from '../../sources/margin/useDocumentaryRail';
import { useMarginAnnotations } from './useMarginAnnotations';

type Props = Pick<
  ComponentProps<typeof DocumentaryMargin>,
  'read' | 'cite' | 'setSurface' | 'card' | 'setCard'
> &
  Pick<ComponentProps<typeof MemorySuggestion>, 'editor' | 'memory' | 'fail'> & {
    rail: ReturnType<typeof useDocumentaryRail>;
    settings: Settings;
    hidden: boolean;
    annotationsOpen: boolean;
    reader: Source | null;
    words: number;
    viewport: VisibleText | null;
    annotationTools?: InlineAnnotationTools;
  };
export function WorkspaceMargin({
  rail,
  viewport,
  annotationTools,
  settings,
  hidden,
  annotationsOpen,
  reader,
  words,
  memory,
  editor,
  fail,
  read,
  cite,
  card,
  setCard,
  setSurface,
}: Props) {
  const openMenu = useContextMenu();
  useEffect(() => {
    if (hidden || annotationsOpen || reader) editor.current?.highlightMarginMatch(null, null, []);
    return () => editor.current?.highlightMarginMatch(null, null, []);
  }, [editor, hidden, annotationsOpen, reader]);
  const groupsRef = useRef<MarginGroup[] | null>(rail.layout.sourcePresence.value);
  groupsRef.current = rail.layout.sourcePresence.value;
  const highlight = useCallback((group: string, terms: string[]) => {
    const anchor = groupsRef.current?.find((item) => String(item.id) === group)?.anchor;
    if (anchor) {
      editor.current?.highlightMarginMatch(anchor.section, anchor.node, terms, anchor.from);
      return;
    }
    const [section, node, offset] = group.split('\u001f');
    editor.current?.highlightMarginMatch(
      node === undefined ? null : section,
      node || null,
      terms,
      offset === undefined ? undefined : Number(offset),
    );
  }, [editor]);
  const { railLeft, railWidth, workspaceMarginBounds, sourcePresence, railScroll, suggestionExcerpt } =
    rail.layout;
  const showMargin = !annotationsOpen && !hidden && rail.railVisible &&
    !(reader || (memory.view && !memory.origin));
  const { entityHover, setEntityHover } = rail;
  useEffect(() => {
    if (!showMargin) setEntityHover(null);
  }, [showMargin, setEntityHover]);
  const annotations = useMarginAnnotations(annotationTools, viewport, editor, showMargin, fail);
  const sourceGroups: MarginGroup[] = sourcePresence.value ?? [];
  const hoverGroup = entityHover && sourceGroups.find((group) => {
    const anchor = group.anchor;
    return anchor?.section === entityHover.section &&
      anchor.from <= entityHover.from && entityHover.from < anchor.to;
  });
  const previewGroups =
    showMargin && !card && entityHover
      ? previewMarginSource(
          sourcePresence.exiting ? [] : sourceGroups,
          String(hoverGroup?.id ?? `${passageKey(entityHover)}\u001f${entityHover.from}\u001f${entityHover.from + 1}`),
          entityHover.sourceId,
          editor.current?.passageTop(entityHover.section, entityHover.from) ??
            editor.current?.contextTop(entityHover.section, entityHover.node) ??
            null,
          rail.entitySource,
        )
      : sourceGroups;
  const hasPreview = previewGroups.some((g) => g.previewSource);
  const annotationGroups = Array.from(annotations.slots, ([id, slot]) => ({
    id, top: slot.top, annotationHeight: slot.height, sources: [],
  }));
  const railGroups = marginLayout(
    [...annotationGroups, ...previewGroups],
    rail.layout.groupOpen, rail.layout.cardPresence.value?.source.id,
    rail.layout.expandedHeight, rail.groupHeights, rail.layout.cardPresence.value?.groupId,
  );
  const contextTop = rail.memoryTop === null ? null :
    Math.max(rail.memoryTop, ...railGroups.map((g) => g.top + g.height + 36)) - railScroll;
  const contextVisible = !annotationsOpen && rail.railVisible && contextTop !== null &&
    contextTop + (suggestionExcerpt ? 125 : 80) < (workspaceMarginBounds?.bottom ?? 0);
  return (
    <>
      {showMargin &&
        (words > 0 || annotations.rows.length > 0 || rail.marginPins.sources.length > 0) && (
          <DocumentaryMargin
            {...rail.layout}
            sourcePresence={{ ...sourcePresence, exiting: sourcePresence.exiting && !hasPreview }}
            railGroups={railGroups}
            contextTop={contextTop}
            annotations={annotations}
            onHighlight={highlight}
            colors={settings.entityColors}
            openMenu={openMenu}
            read={read}
            cite={cite}
            card={card}
            setSurface={setSurface}
            setCard={setCard}
            hasSuggestion={!!memory.suggestion}
          />
        )}
      <Presence kind="anchored">
        {!hidden &&
          memory.suggestion &&
          contextTop !== null &&
          contextVisible &&
          settings.focus === 'none' &&
          !memory.view &&
          !reader && (
            <MemorySuggestion
              contextTop={contextTop}
              railLeft={railLeft}
              railWidth={railWidth}
              memory={memory}
              openMenu={openMenu}
              setSurface={setSurface}
              suggestionExcerpt={suggestionExcerpt}
              colors={settings.entityColors}
              suggestionTitle={rail.suggestionTitle}
              fail={fail}
              editor={editor}
              onHighlight={highlight}
            />
          )}
      </Presence>
    </>
  );
}
