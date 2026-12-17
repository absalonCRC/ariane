import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { localizeMessage, t, useLocale } from '../i18n';
import { entityTint } from '../enrichment/entityTypes';
import { plainExcerpt } from '../enrichment/excerpts';
import type { Source } from '../contracts/sources';
import { MarginPinAction } from './MarginPinAction';
export function FloatingVaultResults({
  query,
  sources,
  hasTextMatches = false,
  combinedStatus = false,
  busy,
  error,
  colors,
  pinned,
  pinning,
  canPin,
  onRetry,
  onOpen,
  onPin,
}: {
  query: string;
  sources: Source[];
  hasTextMatches?: boolean;
  combinedStatus?: boolean;
  busy: boolean;
  error: string;
  colors?: Record<string, string>;
  pinned: Set<string>;
  pinning: boolean;
  canPin: boolean;
  onRetry?: () => void;
  onOpen: (source: Source) => void;
  onPin: (source: Source) => void;
}) {
  useLocale();
  const [page, setPage] = useState(0);
  const results = useRef<HTMLElement>(null);
  const pending = useRef<number | null>(null);
  useLayoutEffect(() => {
    pending.current = null;
    setPage(0);
  }, [query]);
  useLayoutEffect(() => {
    const index = pending.current;
    pending.current = null;
    if (index === null) return;
    const items = results.current?.querySelectorAll<HTMLButtonElement>('.vault-result-open');
    items?.[Math.min(index, items.length - 1)]?.focus();
  }, [page]);
  if (combinedStatus && !sources.length && !busy && !error) return null;
  const pages = Math.max(1, Math.ceil(sources.length / 2));
  const current = Math.min(page, pages - 1);
  return (
    <aside
      className="floating-vault-results"
      ref={results}
      onKeyDown={(event) => {
        if (
          event.defaultPrevented ||
          event.nativeEvent.isComposing ||
          event.keyCode === 229 ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey
        )
          return;
        const items = Array.from(
          event.currentTarget.querySelectorAll<HTMLButtonElement>('.vault-result-open'),
        );
        const column = items.indexOf(event.target as HTMLButtonElement);
        if (column < 0) return;
        const delta = { ArrowRight: 1, ArrowLeft: -1, PageDown: 2, PageUp: -2 }[event.key];
        if (!delta) return;
        event.preventDefault();
        event.stopPropagation();
        const index = Math.max(0, Math.min(sources.length - 1, current * 2 + column + delta));
        const next = Math.floor(index / 2);
        if (next === current) items[index % 2]?.focus();
        else {
          pending.current = index % 2;
          setPage(next);
        }
      }}
      aria-label={t('Fiches du vault trouvées')}
      aria-busy={busy}
    >
      {sources.length ? (
        <>
          <div className="floating-vault-cards">
            {sources.slice(current * 2, current * 2 + 2).map((source) => (
              <article
                key={source.id}
                className="floating-vault-card entity-tinted"
                style={entityTint(source.kind, colors)}
              >
                <button
                  className="vault-result-open"
                  onClick={() => onOpen(source)}
                  aria-label={t('Ouvrir {0}', { 0: source.title })}
                >
                  <strong>{source.title}</strong>
                  <small>{t(source.kind)}</small>
                  <span>{plainExcerpt(source.text).slice(0, 140)}</span>
                </button>
                <MarginPinAction
                  canPin={canPin}
                  busy={pinning}
                  pinned={pinned.has(source.id)}
                  onPin={() => onPin(source)}
                />
              </article>
            ))}
          </div>
          <div className="vault-result-pages">
            {pages > 1 && (
              <button
                aria-label={t('Fiches précédentes')}
                disabled={current === 0}
                onClick={(event) => {
                  if (!event.detail) pending.current = 0;
                  setPage(current - 1);
                }}
              >
                <ChevronLeft size={14} />
              </button>
            )}
            <small role="status" aria-atomic="true">
              {sources.length === 1
                ? t('1 fiche dans les vaults')
                : t('{0} fiches dans les vaults', { 0: sources.length })}
              {pages > 1 ? ` · ${current + 1}/${pages}` : ''}
            </small>
            {pages > 1 && (
              <button
                aria-label={t('Fiches suivantes')}
                disabled={current === pages - 1}
                onClick={(event) => {
                  if (!event.detail) pending.current = 0;
                  setPage(current + 1);
                }}
              >
                <ChevronRight size={14} />
              </button>
            )}
          </div>
        </>
      ) : (
        !error && (
          <p
            role="status"
            className={hasTextMatches || combinedStatus ? 'sr-only' : 'vault-search-status'}
          >
            {busy ? t('Recherche…') : t('Aucune source correspondante.')}
          </p>
        )
      )}
      {error && (
        <p role="alert" className="vault-search-status">
          {localizeMessage(error)}
          {onRetry && (
            <button type="button" onClick={onRetry}>
              {t('Réessayer')}
            </button>
          )}
        </p>
      )}
    </aside>
  );
}
