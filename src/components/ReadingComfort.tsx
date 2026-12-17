import { useId, useLayoutEffect, useRef, useState } from 'react';
import { AnimatedDetails } from './AnimatedDetails';
import { ChevronDown, RotateCcw } from 'lucide-react';
import type { ComponentProps, CSSProperties } from 'react';
import { t, useLocale, localeTag } from '../i18n';
import { defaultSettings, marginFontSize, type Settings } from '../contracts/settings';

type ReadingProps = {
  value: Settings;
  onChange: (patch: Partial<Settings>) => void;
};

function ReadingScale({
  label,
  value,
  min,
  max,
  pixels = true,
  reset,
  apply,
  onPointerUp,
  ...input
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  pixels?: boolean;
  reset: number;
  apply: (next: number) => void;
} & Pick<
  ComponentProps<'input'>,
  | 'step'
  | 'onChange'
  | 'onBlur'
  | 'onPointerUp'
  | 'onPointerCancel'
  | 'onKeyDown'
  | 'aria-description'
>) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const editing = draft !== null;
  useLayoutEffect(() => {
    if (editing) field.current?.select();
  }, [editing]);
  const number = value.toLocaleString(localeTag());
  const display = number + (pixels ? ' px' : '');
  const step = Number(input.step ?? 1);
  const proposed = Number(draft?.trim().replace(',', '.'));
  const valid =
    draft !== null &&
    /^\d+(?:[.,]\d+)?$/.test(draft.trim()) &&
    proposed >= min &&
    proposed <= max &&
    Math.abs((proposed - min) / step - Math.round((proposed - min) / step)) < 1e-7;
  const bounds = t('De {0} à {1}, par pas de {2}', {
    0: min.toLocaleString(localeTag()),
    1: max.toLocaleString(localeTag()),
    2: step.toLocaleString(localeTag()),
  });
  const fill = ((value - min) / (max - min)) * 100;
  return (
    <div className="settings-row reading-scale">
      <label htmlFor={id} className="settings-label">
        {label}
      </label>
      <input
        id={id}
        data-hint={t('Double-clic pour rétablir la valeur par défaut')}
        onDoubleClick={() => apply(reset)}
        aria-label={label}
        aria-valuetext={display}
        type="range"
        min={min}
        max={max}
        value={value}
        style={{ '--reading-fill': fill + '%' } as CSSProperties}
        onPointerUp={(event) => {
          if (event.button === 0 && document.activeElement === document.body)
            event.currentTarget.focus({ preventScroll: true });
          onPointerUp?.(event);
        }}
        {...input}
      />
      <input
        className="reading-value"
        type="text"
        inputMode={pixels ? 'numeric' : 'decimal'}
        aria-label={t('Modifier la valeur de « {0} »', { 0: label })}
        aria-description={bounds}
        aria-invalid={draft !== null && !valid}
        data-hint={bounds}
        value={draft ?? display}
        ref={field}
        onFocus={() => setDraft(number)}
        onMouseDown={(event) => {
          if (event.currentTarget !== document.activeElement) {
            event.preventDefault();
            event.currentTarget.focus();
          }
        }}
        onChange={(event) => setDraft(event.currentTarget.value)}
        onBlur={() => {
          if (valid && proposed !== value) apply(proposed);
          setDraft(null);
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
          if (!['Enter', 'Escape'].includes(event.key)) return;
          if (event.key === 'Escape' && draft === number) return;
          event.stopPropagation();
          event.preventDefault();
          if (event.key === 'Escape') {
            setDraft(number);
            event.currentTarget.select();
          } else if (valid) {
            if (proposed !== value) apply(proposed);
            setDraft(proposed.toLocaleString(localeTag()));
            event.currentTarget.select();
          }
        }}
      />
      {draft !== null && !valid && (
        <small className="reading-bounds" role="status">
          {bounds}
        </small>
      )}
    </div>
  );
}

export function TextSizes({ value, onChange }: ReadingProps) {
  useLocale();
  return (
    <>
      <ReadingScale
        label={t('Taille du texte')}
        min={17}
        reset={defaultSettings.fontSize}
        apply={(fontSize) => onChange({ fontSize })}
        max={30}
        value={value.fontSize}
        onChange={(event) => onChange({ fontSize: +event.currentTarget.value })}
      />
      <ReadingScale
        label={t('Taille de la marge')}
        min={10}
        reset={defaultSettings.marginFontSize!}
        apply={(marginFontSize) => onChange({ marginFontSize })}
        max={20}
        value={marginFontSize(value.marginFontSize)}
        onChange={(event) => onChange({ marginFontSize: +event.currentTarget.value })}
      />
    </>
  );
}

export function ReadingComfort({
  value,
  onChange,
  preview,
  onPreview,
}: ReadingProps & {
  preview?: number | null;
  onPreview?: (height: number | null) => void;
}) {
  useLocale();
  const width = value.columnWidth ?? defaultSettings.columnWidth!;
  const saved = value.lineHeight ?? defaultSettings.lineHeight!;
  const height = preview ?? saved;
  const commit = (next: number) => {
    if (next !== saved) onChange({ lineHeight: next });
    onPreview?.(null);
  };
  const hint = t('Entrée pour appliquer, Échap pour annuler');
  return (
    <AnimatedDetails
      className="reading-comfort"
      open
      summary={
        <>
          <ChevronDown size={14} aria-hidden="true" />
          {t('Confort de lecture')}
        </>
      }
    >
      <ReadingScale
        label={t('Largeur de la colonne')}
        min={560}
        reset={defaultSettings.columnWidth!}
        apply={(columnWidth) => onChange({ columnWidth })}
        max={900}
        step={10}
        value={width}
        onChange={(event) => onChange({ columnWidth: +event.currentTarget.value })}
      />
      <ReadingScale
        label={t('Interligne')}
        min={1.3}
        reset={defaultSettings.lineHeight!}
        apply={commit}
        max={1.9}
        step={0.1}
        value={height}
        pixels={false}
        aria-description={onPreview ? hint : undefined}
        onChange={(event) =>
          onPreview ? onPreview(+event.currentTarget.value) : commit(+event.currentTarget.value)
        }
        onBlur={() => onPreview?.(null)}
        onPointerCancel={() => onPreview?.(null)}
        onPointerUp={(event) => {
          if (onPreview) commit(+event.currentTarget.value);
        }}
        onKeyDown={(event) => {
          if (!onPreview || preview == null) return;
          if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
          if (event.key === 'Enter') commit(height);
          else if (event.key === 'Escape') onPreview(null);
          else return;
          event.preventDefault();
          event.stopPropagation();
        }}
      />
      <div className="comfort-actions">
        <button
          type="button"
          className="comfort-reset"
          onClick={() =>
            onChange({
              columnWidth: defaultSettings.columnWidth,
              lineHeight: defaultSettings.lineHeight,
            })
          }
        >
          <RotateCcw size={13} aria-hidden="true" />
          {t('Valeurs par défaut')}
        </button>
        {preview != null && <span className="comfort-hint">{hint}</span>}
      </div>
    </AnimatedDetails>
  );
}
