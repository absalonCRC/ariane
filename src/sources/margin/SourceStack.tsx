import { Layers, Pin, PinOff } from 'lucide-react';
import { useEffect, useId, useRef, type MouseEvent, type KeyboardEvent } from 'react';
import { useExitPresence } from '../../components/useExitPresence';
import type { Settings } from '../../contracts/settings';
import type { Source } from '../../contracts/sources';
import { entityTint } from '../../enrichment/entityTypes';
import { t } from '../../i18n';
import type { MarginGroup } from '../marginLayout';

interface Props {
  group: MarginGroup & { gapAbove: number; gapBelow: number };
  above: number;
  below: number;
  colors: Settings['entityColors'];
  pinIds: ReadonlySet<string>;
  busy: boolean;
  blocked: boolean;
  selection: string | null;
  select: (id: string | null) => void;
  onRemove: (id: string) => void;
  onRead: (source: Source, anchor: HTMLButtonElement) => void;
  onMenu: (event: MouseEvent, source: Source) => void;
  onHighlight: (group: string, terms: string[]) => void;
}

export function SourceStack({
  group,
  above,
  below,
  colors,
  pinIds,
  busy,
  blocked,
  selection,
  select,
  onRemove,
  onRead,
  onMenu,
  onHighlight,
}: Props) {
  const panelId = useId();
  const front = useRef<HTMLButtonElement>(null);
  const intent = useRef<number | undefined>(undefined);
  const cancelIntent = () => window.clearTimeout(intent.current);
  const { sources, previewSource } = group;
  const first = sources.find((s) => s.id === previewSource) ?? sources[0];
  const current = sources.find((s) => s.id === selection) ?? first;
  const open = !blocked && (!!selection || !!previewSource);
  const stacked = sources.length > 1;
  const present = useExitPresence(open && stacked, !blocked && stacked, 160);
  // Prefer empty paper over covering the next line, even with room below the stack.
  const needed = Math.min(234, 10 + (sources.length - 1) * 34);
  const freeAbove = Math.min(above, group.gapAbove);
  const freeBelow = Math.min(below, group.gapBelow);
  const up = freeBelow < needed && (freeAbove >= needed || (below < needed && above > below));
  const room = Math.max(0, (up ? above : below) - 6);
  // Crossing the rail on the way to another passage should not open a fan.
  useEffect(() => cancelIntent, [blocked, group.id, first.id]);
  function enter(id: string) {
    cancelIntent();
    if (blocked) return;
    if (open) select(id);
    else intent.current = window.setTimeout(() => select(id), 100);
  }

  useEffect(() => {
    if (!selection || blocked) return;
    const terms = new Set([current.title, ...(current.aliases ?? [])]);
    if (current.score === 100 && current.matched) terms.add(current.matched);
    onHighlight(String(group.id), [...terms]);
    return () => onHighlight(String(group.id), []);
  }, [selection, blocked, group.id, current, onHighlight]);

  useEffect(() => {
    if (!selection || blocked || !stacked) return;
    const dismissHover = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      if (front.current?.closest('.source-stack')?.contains(document.activeElement)) return;
      if (document.querySelector('dialog[open], .context-menu, [aria-modal="true"]')) return;
      event.preventDefault();
      event.stopPropagation();
      select(null);
    };
    document.addEventListener('keydown', dismissHover, true);
    return () => document.removeEventListener('keydown', dismissHover, true);
  }, [selection, blocked, stacked, select]);

  function read(source: Source) {
    if (!front.current) return;
    cancelIntent();
    front.current.focus({ preventScroll: true });
    select(null);
    onRead(source, front.current);
  }
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.keyCode === 229 ||
        event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      front.current?.focus({ preventScroll: true });
      select(null);
      return;
    }
    if (!stacked || !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (!open) {
      select(first.id);
      return;
    }
    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[data-stack-entry]'),
    );
    const index = Math.max(0, items.indexOf(document.activeElement as HTMLButtonElement));
    const forward = event.key === 'ArrowDown';
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? items.length - 1
          : (index + (forward ? 1 : -1) + items.length) % items.length;
    items[next]?.focus({ preventScroll: true });
    const list = items[next]?.closest('.source-stack-list');
    if (list) {
      const row = items[next].getBoundingClientRect();
      const bounds = list.getBoundingClientRect();
      if (row.top < bounds.top) list.scrollTop += row.top - bounds.top;
      else if (row.bottom > bounds.bottom) list.scrollTop += row.bottom - bounds.bottom;
    }
  }

  function entry(s: Source, lead: boolean) {
    const pin = pinIds.has(s.id);
    return (
      <div
        key={s.id}
        className={lead ? 'margin-source-item' : 'source-stack-row'}
        data-pinned={pin}
        data-current={current.id === s.id}
        onPointerEnter={() => enter(s.id)}
        onFocus={() => {
          cancelIntent();
          if (!blocked) select(s.id);
        }}
      >
        <button
          ref={lead ? front : undefined}
          className={lead ? 'source-label margin-mention entity-tinted' : 'source-stack-option'}
          data-stack-entry=""
          style={entityTint(s.kind, colors)}
          aria-expanded={lead && stacked ? open : undefined}
          aria-controls={lead && present ? panelId : undefined}
          aria-description={lead && stacked ? t('Sources du passage ({0})', { 0: sources.length }) : undefined}
          onClick={() => read(s)}
          onContextMenu={(event) => onMenu(event, s)}
        >
          <span>{s.title}</span>
          {lead && stacked && (
            <span className="source-stack-marks" aria-hidden="true">
              {sources
                .filter((other) => other.id !== first.id)
                .slice(0, 6)
                .map((other) => (
                  <i key={other.id} style={entityTint(other.kind, colors)} />
                ))}
            </span>
          )}
          {lead && <small>{t(s.kind)}</small>}
        </button>
        {lead && !stacked && (
          <span className="source-stack-count" aria-hidden="true">
            1
          </span>
        )}
        {lead && stacked && (
          <button
            className="source-stack-count"
            aria-label={t('Sources du passage ({0})', { 0: sources.length })}
            aria-expanded={open}
            aria-controls={present ? panelId : undefined}
            onClick={(event) => {
              const stack = event.currentTarget.closest('.source-stack');
              stack
                ?.querySelector<HTMLButtonElement>('.source-stack-option')
                ?.focus({ preventScroll: true });
            }}
          >
            <Layers size={13} aria-hidden="true" />
            {sources.length}
          </button>
        )}
        {pin && (
          <button
            className="margin-unpin icon-button"
            disabled={busy}
            aria-label={t('Retirer {0} de la marge', { 0: s.title })}
            onClick={() => onRemove(s.id)}
          >
            <Pin size={12} aria-hidden="true" />
            <PinOff size={12} aria-hidden="true" />
          </button>
        )}
      </div>
    );
  }
  return (
    <div
      className="source-stack"
      data-stacked={stacked}
      data-up={up}
      data-open={open}
      data-entity-preview={!!previewSource || undefined}
      onKeyDown={navigate}
      onPointerLeave={(event) => {
        cancelIntent();
        if (!event.currentTarget.querySelector(':focus-visible')) select(null);
      }}
      onBlur={(event) => {
        if (
          !event.currentTarget.contains(event.relatedTarget) &&
          !event.currentTarget.matches(':hover')
        )
          select(null);
      }}
    >
      {entry(first, true)}
      {present && (
        <div id={panelId} className="source-stack-panel" inert={!open} style={{ maxHeight: room }}>
          <div className="source-stack-list">
            {sources.filter((s) => s.id !== first.id).map((s) => entry(s, false))}
          </div>
        </div>
      )}
    </div>
  );
}
