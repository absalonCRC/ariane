import { shortcutLabel, ariaShortcut } from '../i18n/shortcut';
import { t, useLocale } from '../i18n';
import { usePresenceValue } from './Presence';
import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Bold,
  Italic,
  Strikethrough,
  Link2,
  Volume2,
  Square,
  Quote,
  MessageSquare,
  PenLine,
} from 'lucide-react';
import type { MarkdownFormat } from '../editor/formatMarkdown';
import type { SelectionFormats } from '../editor/selectionFormats';
import { useContextMenuOpen } from './ContextMenu';
import { placeSelectionPopover, type SelectionAnchor } from './selectionPopover';

const shortcuts: Partial<Record<MarkdownFormat, string>> = { bold: 'Mod+B', italic: 'Mod+I' };
const actions = [
  ['bold', 'Gras', Bold],
  ['italic', 'Italique', Italic],
  ['strike', 'Barré', Strikethrough],
  ['link', 'Lien', Link2],
  ['quote', 'Citation', Quote],
] as const;

export function SelectionToolbar({
  anchor,
  ...actions
}: SelectionActionsProps & { anchor: SelectionAnchor | null }) {
  useLocale();
  const menuOpen = useContextMenuOpen();
  const ref = useRef<HTMLDivElement>(null);
  const visible = !!anchor && !menuOpen;
  const shown = usePresenceValue(visible ? anchor : null, !menuOpen);
  useLayoutEffect(() => {
    if (anchor && visible && ref.current) placeSelectionPopover(ref.current, anchor);
  }, [anchor, visible]);
  if (!shown.value) return null;
  return createPortal(
    <div
      ref={ref}
      className="selection-toolbar"
      data-phase={shown.exiting ? 'exit' : 'open'}
      inert={shown.exiting}
      aria-hidden={shown.exiting || undefined}
      style={{ left: shown.value.left, top: shown.value.top }}
    >
      <SelectionActions {...actions} />
    </div>,
    document.body,
  );
}

export interface SelectionActionsProps {
  formats?: SelectionFormats;
  onListen?: () => void;
  reading?: boolean;
  needsVoice?: boolean;
  onFormat: (format: MarkdownFormat) => void;
  onAnnotate?: () => void;
  onTry?: () => void;
  onReturn?: () => void;
}

export function SelectionActions({
  formats,
  onFormat,
  onListen,
  reading,
  needsVoice,
  onAnnotate,
  onTry,
  onReturn,
  expanded,
}: SelectionActionsProps & { expanded?: 'annotation' | 'trial' | 'link' }) {
  useLocale();
  return (
    <div
      role="toolbar"
      aria-label={t('Mettre en forme la sélection')}
      className="selection-actions"
      onMouseDown={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && onReturn && !event.nativeEvent.isComposing) {
          event.preventDefault();
          event.stopPropagation();
          onReturn();
          return;
        }
        const buttons = [...event.currentTarget.querySelectorAll('button')];
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const next =
          event.key === 'ArrowRight'
            ? (index + 1) % buttons.length
            : event.key === 'ArrowLeft'
              ? (index - 1 + buttons.length) % buttons.length
              : event.key === 'Home'
                ? 0
                : event.key === 'End'
                  ? buttons.length - 1
                  : null;
        if (next !== null) {
          event.preventDefault();
          event.stopPropagation();
          buttons[next]?.focus();
        }
      }}
    >
      {onAnnotate && (
        <button
          type="button"
          aria-label={t('Annoter la sélection')}
          aria-haspopup="dialog"
          aria-expanded={expanded === 'annotation'}
          onClick={(event) => {
            const draft =
              expanded === 'annotation' &&
              event.currentTarget.closest('[role="dialog"]')?.querySelector('textarea');
            if (draft) draft.focus({ preventScroll: true });
            else onAnnotate();
          }}
        >
          <MessageSquare size={15} strokeWidth={1.6} />
        </button>
      )}
      {onListen && (
        <button
          type="button"
          aria-label={
            reading
              ? t('Arrêter la lecture')
              : needsVoice
                ? t('Choisir une voix de lecture')
                : t('Écouter la sélection')
          }
          onClick={onListen}
        >
          {reading ? <Square size={15} /> : <Volume2 size={15} />}
        </button>
      )}
      {onTry && (
        <button
          type="button"
          aria-label={t('Essayer une formulation')}
          aria-haspopup="dialog"
          aria-expanded={expanded === 'trial'}
          onClick={onTry}
        >
          <PenLine size={15} strokeWidth={1.6} />
        </button>
      )}
      {actions.map(([format, label, Icon]) => (
        <button
          key={format}
          type="button"
          aria-label={t(label)}
          aria-haspopup={format === 'link' ? 'dialog' : undefined}
          aria-expanded={format === 'link' ? expanded === 'link' : undefined}
          aria-keyshortcuts={ariaShortcut(shortcuts[format])}
          data-format={format}
          data-format-state={formats?.[format]}
          aria-pressed={format === 'link' ? undefined : formats?.[format]}
          aria-description={
            format === 'link' && formats?.link
              ? t(
                  formats.link === 'mixed'
                    ? 'Sur une partie de la sélection'
                    : 'Sur toute la sélection',
                )
              : undefined
          }
          data-tooltip={
            formats?.[format] === 'mixed' ? t('{0} · sélection mixte', { 0: t(label) })
              : t(label) + (shortcuts[format] ? ' · ' + shortcutLabel(shortcuts[format]) : '')
          }
          onClick={() => onFormat(format)}
        >
          <Icon size={15} strokeWidth={1.6} />
        </button>
      ))}
    </div>
  );
}
