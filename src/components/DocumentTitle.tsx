import { useId, useLayoutEffect, useRef } from 'react';
import { useReducedMotion } from './useReducedMotion';
import { t, useLocale } from '../i18n';
import { useContextMenu } from './ContextMenu';
import { Copy, List, Pencil } from 'lucide-react';
import { useTitleTagInput, type TitleTagInput } from '../tags/useTitleTagInput';
import { TagChip } from '../tags/TagChip';

// Keep the pen stroke mounted for the lifetime of the page, including tag edits.
function TitleThread({ paint = 'var(--theme-accent)' }: { paint?: string }) {
  const mask = useId();
  const ink = useRef<HTMLSpanElement>(null);
  const previous = useRef(paint);
  const reduced = useReducedMotion();
  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = paint;
    const surface = ink.current;
    if (!surface) return;
    if (reduced) {
      for (const layer of surface.children) {
        layer.getAnimations?.().forEach((animation) => animation.cancel());
      }
      surface.replaceChildren();
      return;
    }
    if (from === paint || !surface.animate) return;
    // A solid color and gradients with different stop counts cannot interpolate in CSS.
    // Put the previous ink below any fade already running so rapid edits stay continuous.
    const layer = document.createElement('span');
    layer.style.background = from;
    surface.prepend(layer);
    const fade = layer.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 360,
      easing: 'ease-in-out',
      fill: 'forwards',
    });
    fade.onfinish = fade.oncancel = () => layer.remove();
  }, [paint, reduced]);
  return (
    <span className="title-thread" aria-hidden="true">
      <svg width="0" height="0" focusable="false">
        <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="72" height="12">
          <path
            d="M1 7C15 7 28 7 39 7C54 7 55 1 51 1C46 1 42 11 51 11C58 11 60 6 71 6"
            fill="none"
            stroke="white"
            strokeWidth="1.25"
            strokeLinecap="round"
            pathLength="1"
          />
        </mask>
      </svg>
      <span ref={ink} className="title-thread-ink" style={{ mask: `url(#${mask})` }} />
    </span>
  );
}

export function DocumentTitle({
  title,
  readOnly,
  onCommit,
  autoFocus = false,
  onAutoFocus,
  onEnter,
  tagInput,
}: {
  title: string;
  readOnly: boolean;
  onCommit: (title: string) => void | Promise<void>;
  autoFocus?: boolean;
  onAutoFocus?: () => void;
  onEnter?: () => void;
  tagInput?: TitleTagInput;
}) {
  useLocale();
  const openMenu = useContextMenu();
  const draft = useTitleTagInput(title, readOnly, onCommit, tagInput);
  const value = draft.value;
  const colors = tagInput?.tags.map((tag) => tag.color) ?? [];
  const thread = colors.length > 1 ? `linear-gradient(to right, ${colors.join(', ')})` : colors[0];
  return (
    <div className="document-title-row" style={{ '--title-thread': thread } as React.CSSProperties}>
      <span className="document-title-input">
        <span className="document-title-measure" aria-hidden="true">
          {value || t('Titre de la page')}
        </span>
        <textarea
          rows={1}
          aria-multiline={false}
          ref={draft.input}
          className="document-title"
          aria-label={t('Titre de la section')}
          placeholder={readOnly ? undefined : t('Titre de la page')}
          autoFocus={autoFocus}
          onFocus={() => {
            if (autoFocus) onAutoFocus?.();
          }}
          value={value}
          readOnly={readOnly}
          onContextMenu={(event) => {
            const input = event.currentTarget;
            openMenu(event, {
              title: t('Titre'),
              groups: [
                [
                  ...(!readOnly
                    ? [
                        {
                          label: t('Modifier le titre'),
                          icon: Pencil,
                          run: () => {
                            input.focus();
                            input.select();
                          },
                        },
                      ]
                    : []),
                  ...(tagInput?.showProperties && !readOnly
                    ? [
                        {
                          label: t('Propriétés du texte'),
                          icon: List,
                          run: tagInput.showProperties,
                        },
                      ]
                    : []),
                  ...(typeof navigator.clipboard?.writeText === 'function'
                    ? [
                        {
                          label: t('Copier le titre'),
                          icon: Copy,
                          run: () => navigator.clipboard.writeText(value),
                        },
                      ]
                    : []),
                ],
              ],
            });
          }}
          onChange={(event) => {
            // Soft wrap is visual only. Keep the former single-line paste and caret semantics.
            const field = event.currentTarget;
            const value = field.value.replace(/[\r\n]/g, '');
            if (value !== field.value) {
              const caret = field.value
                .slice(0, field.selectionStart)
                .replace(/[\r\n]/g, '').length;
              field.value = value;
              field.setSelectionRange(caret, caret);
            }
            draft.change(value);
          }}
          onCompositionStart={() => draft.composition(true)}
          onCompositionEnd={() => draft.composition(false)}
          onBlur={draft.blur}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'Escape') draft.dismiss();
            if (e.key === 'Enter') {
              e.preventDefault();
              e.currentTarget.blur();
              onEnter?.();
            }
          }}
        />
      </span>
      {!!tagInput?.tags.length && (
        <div className="document-title-tags">
          {tagInput?.tags.map((tag) => (
            <TagChip
              tag={tag}
              key={tag.id}
              onOpen={() => tagInput.open(tag.id)}
              onRemove={tagInput.remove ? () => tagInput.remove!(tag.id) : undefined}
              removeLabel={tagInput.removalLabel?.(tag.id)}
              onError={tagInput.onError}
            />
          ))}
        </div>
      )}
      <TitleThread paint={thread} />
    </div>
  );
}
