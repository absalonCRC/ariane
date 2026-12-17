import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { t } from '../i18n';

export function ReaderPages({
  page,
  total,
  onPage,
}: {
  page: number;
  total: number;
  onPage: (page: number) => void;
}) {
  const [draft, setDraft] = useState<string>();
  const field = useRef<HTMLInputElement>(null);
  const range = useId();
  const [submitted, setSubmitted] = useState(false);
  const number = Number(draft);
  const valid = draft === undefined || (/^\d+$/.test(draft) && number >= 1 && number <= total);
  const showError = !valid && submitted;
  useLayoutEffect(() => {
    if (draft === undefined && document.activeElement === field.current) field.current?.select();
  }, [page, draft]);
  function go(next: number) {
    setDraft(undefined);
    setSubmitted(false);
    if (next !== page && next >= 1 && next <= total) onPage(next);
  }
  return (
    <nav className="reader-pages" aria-label={t('Pages de la source')}>
      <button
        type="button"
        disabled={page <= 1}
        aria-label={t('Page précédente')}
        onClick={() => {
          if (page === 2) field.current?.focus({ preventScroll: true });
          go(page - 1);
        }}
      >
        <ChevronLeft size={15} aria-hidden="true" />
      </button>
      <input
        ref={field}
        aria-label={t('Aller à la page')}
        inputMode="numeric"
        aria-invalid={!valid || undefined}
        aria-describedby={showError ? range : undefined}
        value={draft ?? page}
        style={{ width: Math.max(3, String(total).length + 2) + 'ch' }}
        onFocus={(event) => event.currentTarget.select()}
        onMouseDown={(event) => {
          if (event.button !== 0 || document.activeElement === event.currentTarget) return;
          // WebKit places the caret after focus, undoing the initial selection.
          event.preventDefault();
          event.currentTarget.focus({ preventScroll: true });
        }}
        onChange={(event) => {
          setDraft(event.currentTarget.value);
          setSubmitted(false);
        }}
        onBlur={() => go(page)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || event.keyCode === 229) return;
          const key = event.key;
          if (key === 'Escape' && draft === undefined) return;
          if (!['Enter', 'Escape', 'ArrowUp', 'ArrowDown'].includes(key)) return;
          event.stopPropagation();
          event.preventDefault();
          if (key === 'Escape') go(page);
          else if (key === 'Enter') {
            if (valid && draft !== undefined) go(number);
            else if (!valid) setSubmitted(true);
          } else go(page + (key === 'ArrowUp' ? 1 : -1));
          event.currentTarget.select();
        }}
      />
      <span aria-live="polite">
        <span className="sr-only">{page}</span> / {total}
      </span>
      {showError && (
        <span className="reader-page-range" role="status" id={range}>
          {t('Choisissez une page de 1 à {0}.', { 0: total })}
        </span>
      )}
      <button
        type="button"
        disabled={page >= total}
        aria-label={t('Page suivante')}
        onClick={() => {
          if (page + 1 === total) field.current?.focus({ preventScroll: true });
          go(page + 1);
        }}
      >
        <ChevronRight size={15} aria-hidden="true" />
      </button>
    </nav>
  );
}
