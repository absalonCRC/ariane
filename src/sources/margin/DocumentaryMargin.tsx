import type { PanelOrigin } from '../../components/useSharedPanel';
import type { OpenMenu } from '../../components/ContextMenu';
import type { Surface } from '../../app/workspace/types';
import type { Dispatch, ReactNode, SetStateAction } from 'react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { SourceStack } from './SourceStack';
import { t } from '../../i18n';
import { panelOrigin } from '../../components/useSharedPanel';
import { Plus } from 'lucide-react';
import type { Source } from '../../contracts/sources';
import { sourceContext } from '../contextMenu';
import type { Settings } from '../../contracts/settings';
import type { MarginGroup, marginLayout } from '../marginLayout';
interface Props {
  setGroupHeights: Dispatch<SetStateAction<Map<string, number>>>;
  setRailScroll: Dispatch<SetStateAction<number>>;
  sourcePresence: {
    value: MarginGroup[] | null;
    exiting: boolean;
  };
  workspaceMarginBounds: { top: number; bottom: number; right: number } | undefined;
  railLeft: number;
  railWidth: number;
  railGroups: ReturnType<typeof marginLayout>;
  colors: Settings['entityColors'];
  openMenu: OpenMenu;
  read: (s: Source) => Promise<void>;
  cite: (s: Source, text: string) => Promise<void>;
  card: { source: Source; top: number; origin?: PanelOrigin; groupId?: string } | null;
  setSurface: (value: Surface) => void;
  setCard: Dispatch<
    SetStateAction<{ source: Source; top: number; origin?: PanelOrigin; groupId?: string } | null>
  >;
  pinIds: ReadonlySet<string>;
  marginPins: {
    sources: Source[];
    busy: boolean;
    error: string;
    pin: (source: Source) => Promise<boolean>;
    remove: (id: string) => Promise<boolean>;
  };
  hasSuggestion: boolean;
  contextTop: number | null;
  railScroll: number;
  suggestionExcerpt: string;
  onHighlight: (group: string, terms: string[]) => void;
  annotations: {
    rows: readonly { id: string; top: number }[];
    slots: ReadonlyMap<string, { content: ReactNode }>;
    editing: boolean;
    start: (id: string) => void;
  };
}
export function DocumentaryMargin({
  setGroupHeights,
  setRailScroll,
  sourcePresence,
  workspaceMarginBounds,
  railLeft,
  railWidth,
  railGroups,
  colors,
  openMenu,
  read,
  cite,
  card,
  setSurface,
  setCard,
  pinIds,
  marginPins,
  hasSuggestion,
  contextTop,
  railScroll,
  suggestionExcerpt,
  onHighlight,
  annotations,
}: Props) {
  const [hoveredRow, setHoveredRow] = useState<string | null>(null);
  const rail = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<{ group: string | number; source: string } | null>(null);
  const blocked = !!card || annotations.editing || sourcePresence.exiting;
  useEffect(() => {
    if (
      active &&
      (blocked ||
        !railGroups.some(
          (g) => g.id === active.group && g.sources.some((s) => s.id === active.source),
        ))
    )
      setActive(null);
  }, [active, blocked, railGroups]);
  const previewGroup = railGroups.find((group) => group.previewSource);
  const previewKey = previewGroup && `${previewGroup.id}:${previewGroup.previewSource}`;
  useLayoutEffect(() => {
    if (!previewKey) return;
    const scroller = rail.current;
    const preview = scroller?.querySelector('[data-entity-preview]');
    if (!scroller || !preview) return;
    const bounds = scroller.getBoundingClientRect();
    const item = preview.getBoundingClientRect();
    if (item.top < bounds.top) scroller.scrollTop += item.top - bounds.top;
    else if (item.bottom > bounds.bottom) scroller.scrollTop += item.bottom - bounds.bottom;
  }, [previewKey]);
  const annotationsAvailable = annotations.rows.length > 0;
  const exitMargin = sourcePresence.exiting && !annotationsAvailable;
  useEffect(() => () => onHighlight('', []), [onHighlight]);
  // Only measure resting anchors and annotations, never the floating preview.
  const measureGroup = useCallback(
    (element: HTMLDivElement | null) => {
      if (!element || typeof ResizeObserver === 'undefined') return;
      const id = element.dataset.anchorLine!;
      const observer = new ResizeObserver(() => {
        const height = element.offsetHeight;
        setGroupHeights((previous) =>
          previous.get(id) === height ? previous : new Map(previous).set(id, height),
        );
      });
      observer.observe(element);
      return () => {
        observer.disconnect();
        setGroupHeights((previous) => {
          if (!previous.has(id)) return previous;
          const next = new Map(previous);
          next.delete(id);
          return next;
        });
      };
    },
    [setGroupHeights],
  );
  return (
    <div
      ref={rail}
      className="source-margin"
      aria-label={t('Sources dans la marge')}
      onScroll={(event) => setRailScroll(event.currentTarget.scrollTop)}
      onPointerMove={
        annotationsAvailable && !annotations.editing
          ? (event) => {
              const row = annotations.rows.find(
                (item, index) =>
                  item.top <= event.clientY &&
                  event.clientY <
                    Math.min(item.top + 26, annotations.rows[index + 1]?.top ?? Infinity),
              );
              setHoveredRow(row?.id ?? null);
            }
          : undefined
      }
      onPointerLeave={() => setHoveredRow(null)}
      data-phase={exitMargin ? 'exit' : 'open'}
      inert={exitMargin}
      aria-hidden={exitMargin || undefined}
      style={
        workspaceMarginBounds
          ? {
              left: railLeft,
              width: railWidth,
              top: workspaceMarginBounds.top,
              height: Math.max(0, workspaceMarginBounds.bottom - workspaceMarginBounds.top),
              bottom: 'auto',
            }
          : { visibility: 'hidden' }
      }
    >
      {annotations.rows.map((row) => (
        <button
          key={row.id}
          type="button"
          className="margin-annotation-add"
          aria-label={t('Annoter cette ligne')}
          data-hovered={hoveredRow === row.id}
          disabled={annotations.editing}
          style={{ top: row.top - (workspaceMarginBounds?.top ?? 0) + railScroll }}
          onClick={() => annotations.start(row.id)}
        >
          <Plus size={12} />
        </button>
      ))}
      {railGroups.map((g) => (
        <div
          className="source-group"
          ref={measureGroup}
          data-anchor-line={g.id}
          data-phase={
            g.sources.length && sourcePresence.exiting && annotationsAvailable ? 'exit' : undefined
          }
          inert={g.sources.length > 0 && sourcePresence.exiting}
          key={g.id}
          style={{ top: g.top - (workspaceMarginBounds?.top ?? 0) }}
        >
          {annotations.slots.get(String(g.id))?.content}
          {g.sources.length > 0 && (
            <SourceStack
              group={g}
              above={g.top - (workspaceMarginBounds?.top ?? 0) - railScroll}
              below={(workspaceMarginBounds?.bottom ?? 0) - g.top - g.height + railScroll}
              colors={colors}
              pinIds={pinIds}
              busy={marginPins.busy}
              blocked={blocked}
              selection={active?.group === g.id ? active.source : null}
              select={(source) =>
                setActive((previous) => {
                  if (!source) return previous?.group === g.id ? null : previous;
                  return previous?.group === g.id && previous.source === source
                    ? previous
                    : { group: g.id, source };
                })
              }
              onRemove={(id) => void marginPins.remove(id)}
              onHighlight={onHighlight}
              onRead={(source, anchor) => {
                setSurface('none');
                setCard({
                  source,
                  top: g.top,
                  groupId: String(g.id),
                  origin: panelOrigin(anchor, source.title),
                });
              }}
              onMenu={(event, source) =>
                openMenu(
                  event,
                  sourceContext(source, {
                    onRead: () => read(source),
                    onCite: (quote) => cite(source, quote),
                  }),
                )
              }
            />
          )}
        </div>
      ))}
      {hasSuggestion && contextTop !== null && (
        <div
          aria-hidden="true"
          className="margin-scroll-end"
          style={{
            top: contextTop + railScroll - (workspaceMarginBounds?.top ?? 0),
            height: suggestionExcerpt ? 145 : 100,
          }}
        />
      )}
    </div>
  );
}
