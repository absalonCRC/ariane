import { t, useLocale } from '../i18n';
import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Layers3 } from 'lucide-react';
import { depthLevel } from './depthLevels';

export function DepthControl({
  value,
  onChange,
  canPeek,
  disabled = false,
}: {
  value: number;
  onChange: (value: number) => void;
  canPeek?: () => boolean;
  disabled?: boolean;
}) {
  useLocale();
  const [mode, setMode] = useState<'closed' | 'peek' | 'adjust'>('closed');
  const expanded = mode !== 'closed' && !disabled;
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const range = useRef<HTMLInputElement>(null);
  const closing = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const { index: level, label } = depthLevel(value);
  const adjust = () => {
    if (expanded) range.current?.focus({ preventScroll: true });
    else setMode('adjust');
  };
  useLayoutEffect(() => {
    if (disabled) setMode('closed');
    else if (mode === 'adjust') range.current?.focus({ preventScroll: true });
    return () => clearTimeout(closing.current);
  }, [disabled, mode]);
  return (
    <div
      className="depth-control"
      data-open={expanded}
      onPointerEnter={(event) => {
        clearTimeout(closing.current);
        if (
          !disabled &&
          !expanded &&
          !event.buttons &&
          event.pointerType !== 'touch' &&
          canPeek?.() !== false
        )
          setMode('peek');
      }}
      onPointerLeave={(event) => {
        // The small-window range opens diagonally above the icon.
        const control = event.currentTarget;
        if (!expanded || (event.buttons && range.current?.matches(':active'))) return;
        clearTimeout(closing.current);
        closing.current = setTimeout(() => {
          if (!control.contains(document.activeElement)) setMode('closed');
        }, 150);
      }}
      onFocus={() => {
        if (!disabled && !expanded) setMode('peek');
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setMode('closed');
      }}
      onKeyDown={(event) => {
        if (
          disabled ||
          event.defaultPrevented ||
          event.nativeEvent.isComposing ||
          event.nativeEvent.keyCode === 229
        )
          return;
        if (expanded && event.key === 'Escape') {
          trigger.current?.focus({ preventScroll: true });
          setMode('closed');
          event.preventDefault();
          event.stopPropagation();
        } else if (
          event.target === trigger.current &&
          !event.altKey &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.shiftKey &&
          ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)
        ) {
          adjust();
          event.preventDefault();
          event.stopPropagation();
        }
      }}
    >
      <button
        ref={trigger}
        className="depth-label"
        disabled={disabled}
        aria-label={t('Profondeur {0} : {1}. Régler la profondeur', { 0: level, 1: label })}
        aria-expanded={expanded}
        aria-controls={id}
        onClick={adjust}
      >
        <Layers3 size={15} aria-hidden="true" />
        <span>{label}</span>
      </button>
      <div id={id} className="depth-slider" aria-hidden={!expanded} inert={!expanded}>
        <span aria-hidden="true" data-label={label}>
          {level}
        </span>
        <input
          ref={range}
          aria-label={t('Profondeur des sources')}
          aria-valuetext={t('Niveau {0} : {1}', { 0: level, 1: label })}
          type="range"
          disabled={disabled}
          min="0"
          max="5"
          value={level}
          style={{ '--reading-fill': level * 20 + '%' } as CSSProperties}
          onPointerUp={adjust}
          onPointerCancel={() => setMode('closed')}
          onChange={(event) => {
            if (!disabled) onChange(+event.target.value);
          }}
        />
      </div>
    </div>
  );
}
