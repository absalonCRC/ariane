import type { PanelOrigin } from '../../components/useSharedPanel';
import type { OpenMenu } from '../../components/ContextMenu';
import type { Surface } from '../../app/workspace/types';
import type { Dispatch, ReactNode, SetStateAction } from 'react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { plainExcerpt } from '../../enrichment/excerpts';
import { entityTint } from '../../enrichment/entityTypes';
import { t } from '../../i18n';
import { panelOrigin } from '../../components/useSharedPanel';
import { Plus, Pin, PinOff } from 'lucide-react';
import type { Source } from '../../contracts/sources';
import { sourceContext, sourceExcerpt } from '../contextMenu';
import type { Settings } from '../../contracts/settings';
import type { MarginGroup, marginLayout } from '../marginLayout';
function previewText(source: Source) {
  const description = source.fields?.Description ?? source.fields?.description;
  return plainExcerpt(
    typeof description === 'string' && description.trim() ? description : sourceExcerpt(source),
    180,
  );
}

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
  cardPresence: {
    value: { source: Source; top: number; origin?: PanelOrigin; groupId?: string } | null;
    exiting: boolean;
  };
  expandedHeight: number;
  openMenu: OpenMenu;
  read: (s: Source) => Promise<void>;
  cite: (s: Source, text: string) => Promise<void>;
  card: { source: Source; top: number; origin?: PanelOrigin; groupId?: string } | null;
  setSurface: (value: Surface) => void;
  setCard: Dispatch<SetStateAction<{ source: Source; top: number; origin?: PanelOrigin; groupId?: string } | null>>;
  associated: Set<string>;
  pinIds: ReadonlySet<string>;
  marginPins: {
    sources: Source[];
    busy: boolean;
    error: string;
    pin: (source: Source) => Promise<boolean>;
    remove: (id: string) => Promise<boolean>;
  };
  setGroupOpen: Dispatch<SetStateAction<string | number | null>>;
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
  cardPresence,
  expandedHeight,
  openMenu,
  read,
  cite,
  card,
  setSurface,
  setCard,
  associated,
  pinIds,
  marginPins,
  setGroupOpen,
  hasSuggestion,
  contextTop,
  railScroll,
  suggestionExcerpt,
  onHighlight,
  annotations,
}: Props) {
  const [hoveredRow, setHoveredRow] = useState<string | null>(null);
  const rail = useRef<HTMLDivElement>(null);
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
  // The preview wraps at the actual rail width. Keep subsequent passage groups
  // clear even when a pinned action, keyboard focus or a wider excerpt opens it.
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
      onPointerMove={annotationsAvailable && !annotations.editing ? (event) => {
        const row = annotations.rows.find((item, index) =>
          item.top <= event.clientY &&
          event.clientY < Math.min(item.top + 26, annotations.rows[index + 1]?.top ?? Infinity));
        setHoveredRow(row?.id ?? null);
      } : undefined}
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
          data-expanded={g.open}
          data-phase={g.sources.length && sourcePresence.exiting && annotationsAvailable ? 'exit' : undefined}
          inert={g.sources.length > 0 && sourcePresence.exiting}
          key={g.id}
          style={{ top: g.top - (workspaceMarginBounds?.top ?? 0) }}
        >
          {annotations.slots.get(String(g.id))?.content}
          {g.visible.map((s) => {
            const excerpt = previewText(s);
            const terms = [s.title, ...(s.aliases ?? []), ...(s.score === 100 && s.matched ? [s.matched] : [])];
            const pinned = pinIds.has(s.id);
            const via = !pinned && !associated.has(s.id) && s.score !== 100 && s.via;
            return (
              <div
                key={s.id}
                className="margin-source-item"
                data-pinned={pinned}
                data-entity-preview={s.id === g.previewSource || undefined}
              >
                <button
                  className="source-label margin-mention entity-tinted"
                  style={{
                    ...entityTint(s.kind, colors),
                    ...(cardPresence.value?.source.id === s.id &&
                    (!cardPresence.value.groupId || cardPresence.value.groupId === String(g.id))
                      ? { height: expandedHeight, minHeight: expandedHeight }
                      : {}),
                  }}
                  key={s.id}
                  onPointerEnter={() => onHighlight(String(g.id), terms)}
                  onPointerLeave={(event) => {
                    if (!event.currentTarget.matches(':focus-visible')) onHighlight(String(g.id), []);
                  }}
                  onFocus={(event) => {
                    if (event.currentTarget.matches(':focus-visible')) onHighlight(String(g.id), terms);
                  }}
                  onBlur={() => onHighlight(String(g.id), [])}
                  onContextMenu={(event) =>
                    openMenu(
                      event,
                      sourceContext(s, {
                        onRead: () => read(s),
                        onCite: (quote) => cite(s, quote),
                      }),
                    )
                  }
                  data-expanded={card?.source.id === s.id && (!card.groupId || card.groupId === String(g.id))}
                  onClick={(event) => {
                    setSurface('none');
                    setCard({
                      source: s,
                      top: g.top,
                      groupId: String(g.id),
                      origin: panelOrigin(event.currentTarget, s.title),
                    });
                  }}
                >
                  <span>{s.title}</span>
                  <small>
                    {t(s.kind)}
                    <span className={via ? undefined : 'suggestion-reason'}>
                      {' · '}
                      {via ? t('via {0}', { 0: via }) : pinned
                        ? t('Ajoutée à la marge')
                        : associated.has(s.id)
                          ? t('associée à cette section')
                          : s.score === 100
                            ? t('mention détectée')
                            : s.score === 80 || s.score === 40
                              ? t('lien entre sources')
                              : 'suggestion'}
                    </span>
                  </small>
                  {excerpt && <span className="suggestion-excerpt">{excerpt}</span>}
                </button>
                {pinned && (
                  <button
                    className="margin-unpin icon-button"
                    disabled={marginPins.busy}
                    aria-label={t('Retirer {0} de la marge', { 0: s.title })}
                    onClick={() => void marginPins.remove(s.id)}
                  >
                    <Pin size={12} aria-hidden="true" />
                    <PinOff size={12} aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })}
          {g.hasToggle && (
            <button
              className="more-sources"
              aria-expanded={g.open}
              aria-label={
                g.open
                  ? t('Réduire les sources')
                  : t('Afficher les {0} autres sources', { 0: g.hidden })
              }
              onClick={() => setGroupOpen(g.open ? null : g.id)}
            >
              {g.open ? t('Réduire') : '+' + g.hidden}
            </button>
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
