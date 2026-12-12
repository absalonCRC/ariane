import { useEffect, useLayoutEffect, useMemo, useState, type ComponentProps } from 'react';
import type { Project } from '../../contracts/project';
import type { Source } from '../../contracts/sources';
import type { EntityHover } from '../../editor/types';
import type { MemoryController } from '../../enrichment/useMemory';
import { usePresenceValue } from '../../components/Presence';
import type { NoteActivityController } from '../../notes/useNoteActivity';
import { request } from '../../platform/client';
import { t } from '../../i18n';
import { useMarginPins } from '../useMarginPins';
import type { DocumentaryMargin } from './DocumentaryMargin';
import { withMarginPins } from '../marginLayout';
import { mergeDetectedSources } from '../marginGroups';
import type { EntityBatch } from '../../contracts/entities';
import type { Section } from '../../contracts/project';
import type { VisibleText } from '../../editor/types';

type MarginProps = ComponentProps<typeof DocumentaryMargin>;
interface RailInput extends Pick<MarginProps, 'card' | 'setGroupOpen'> {
  project: Project | null;
  active: string | null;
  continuous: boolean;
  pinSection: string | undefined;
  sourceVersion: number;
  activity: Pick<NoteActivityController, 'record'>;
  bounds: MarginProps['workspaceMarginBounds'];
  groups: NonNullable<MarginProps['sourcePresence']['value']>;
  groupOpen: string | number | null;
  sourceCatalog: readonly Source[];
  batches?: EntityBatch[];
  scenes?: Section[];
  viewport?: VisibleText | null;
  memory: Pick<MemoryController, 'top' | 'suggestion' | 'result'>;
}
export function useDocumentaryRail({
  project,
  active,
  continuous,
  pinSection,
  sourceVersion,
  card,
  groupOpen,
  setGroupOpen,
  activity,
  bounds,
  groups,
  sourceCatalog,
  batches = [],
  scenes = [],
  viewport = null,
  memory,
}: RailInput) {
  const [associated, setAssociated] = useState<Set<string>>(new Set());
  const [entityHover, setEntityHover] = useState<EntityHover | null>(null);
  const [associationVersion, setAssociationVersion] = useState(0);
  const marginPins = useMarginPins(project?.path, pinSection, sourceVersion, activity);
  const pinIds = new Set(marginPins.sources.map((s) => s.id));
  const pinSource = (source: Source) =>
    void marginPins.pin(source).then((added) => {
      if (added) setGroupOpen('pinned');
    });
  const marginPinFor = (source: Source) => ({
    canPin: !!pinSection,
    busy: marginPins.busy,
    pinned: pinIds.has(source.id),
    error: marginPins.error,
    onPin: () => pinSource(source),
  });
  const detectedGroups = useMemo(
    () => mergeDetectedSources(groups, viewport, scenes, batches, sourceCatalog),
    [groups, viewport, scenes, batches, sourceCatalog],
  );
  const visibleGroups = withMarginPins(
    detectedGroups.filter(g => g.sources.length), marginPins.sources, bounds?.top ?? 55, groupOpen,
  );
  const sourcePresence = usePresenceValue(visibleGroups.length ? visibleGroups : null);
  const cardPresence = usePresenceValue(card);
  const [expandedHeight, setExpandedHeight] = useState(400);
  const [groupHeights, setGroupHeights] = useState(() => new Map<string, number>());
  const [railScroll, setRailScroll] = useState(0);
  useLayoutEffect(() => {
    if (!card) return;
    const panel = document.querySelector<HTMLElement>('.source-card');
    if (!panel) return;
    const measure = () => setExpandedHeight(Math.max(54, panel.offsetHeight));
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(panel);
    return () => observer?.disconnect();
  }, [card?.source.id]);
  useEffect(() => {
    let alive = true;
    setAssociated(new Set());
    if (project && active && !continuous) {
      void request('links', { projectPath: project.path, section: active })
        .then((links) => {
          if (alive) setAssociated(new Set(links.map((source) => source.id)));
        })
        .catch(() => {
          /* Association status is unknown when links cannot be loaded. */
        });
    }
    return () => {
      alive = false;
    };
  }, [project?.path, active, continuous, associationVersion]);
  const recallSection =
    memory.suggestion?.kind === 'recall' ? memory.suggestion.passage.section : null;
  const suggestionExcerpt =
    memory.suggestion?.kind === 'recall'
      ? memory.suggestion.passage.quote
      : memory.suggestion?.kind === 'evidence'
        ? memory.suggestion.evidence.quote
        : '';
  const suggestionTitle =
    memory.suggestion?.kind === 'recall'
      ? project?.sections.find((section) => section.id === recallSection)?.title ||
        t('Dans votre manuscrit')
      : memory.suggestion?.kind === 'evidence'
        ? memory.suggestion.evidence.title
        : memory.result?.entities[0]?.title || t('Fiche du manuscrit');
  const railLeft = bounds ? Math.max(bounds.right + 32, innerWidth - 215) : 0;
  const railWidth = Math.max(0, Math.min(190, innerWidth - railLeft - 25));
  const railVisible = !!bounds && railWidth >= 150;
  return {
    railVisible,
    entityHover,
    setEntityHover,
    entitySource: entityHover
      ? sourceCatalog.find((source) => source.id === entityHover.sourceId)
      : undefined,
    memoryTop: memory.top,
    groupHeights,
    suggestionTitle,
    pinIds,
    pinSource,
    marginPinFor,
    marginPins,
    refreshAssociations: () => setAssociationVersion((version) => version + 1),
    layout: {
      workspaceMarginBounds: bounds,
      railLeft,
      railWidth,
      sourcePresence,
      cardPresence,
      groupOpen,
      setGroupOpen,
      setGroupHeights,
      setRailScroll,
      expandedHeight,
      associated,
      pinIds,
      marginPins,
      railScroll,
      suggestionExcerpt,
    },
  };
}
