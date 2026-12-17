import { RotateCcw, Search, X } from 'lucide-react';
import { useId, useState, useEffect, useLayoutEffect, useRef } from 'react';
import { t, localizeMessage, useLocale } from '../../i18n';
import { labelSearch } from '../../editor/normalizedSearch';
import { shortcutLabel } from '../../i18n/shortcut';
import {
  availableCommands,
  useShortcuts,
  effectiveBindings,
  shortcutFromEvent,
  setShortcut,
  resetShortcuts,
  beginShortcutRecording,
  endShortcutRecording,
} from './shortcuts';
export function ShortcutSettings({
  onError,
  scope,
}: {
  onError: (e: unknown) => void;
  scope?: 'global';
}) {
  useEffect(
    () => () => {
      void endShortcutRecording().catch(onError);
    },
    [],
  );
  useLocale();
  const overrides = useShortcuts(),
    bindings = effectiveBindings(overrides),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const descriptionId = useId();
  const errorId = useId();
  const [failedId, setFailedId] = useState<string>();
  const [query, setQuery] = useState('');
  const filter = useRef<HTMLInputElement>(null);
  const term = query.trim();
  function clearFilter() {
    setQuery('');
    filter.current?.focus({ preventScroll: true });
  }
  const section = useRef<HTMLElement>(null);
  const moving = useRef<{ id: string; control: HTMLElement } | null>(null);
  useLayoutEffect(() => {
    const previous = moving.current;
    if (!previous) return;
    moving.current = null;
    if (previous.control.isConnected || document.activeElement !== document.body) return;
    const field = section.current?.querySelector<HTMLInputElement>(
      `[data-command="${previous.id}"] input`,
    );
    const closed = field?.closest('details:not([open])');
    (closed?.querySelector('summary') ?? field)?.focus();
  }, [overrides]);
  const run = async (action: () => Promise<void>, id?: string) => {
    setFailedId(id);
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      moving.current = null;
      setError(localizeMessage(e));
    } finally {
      setBusy(false);
    }
  };
  function change(id: string, value: string | null, control: HTMLElement) {
    moving.current = { id, control };
    void run(() => setShortcut(id, value), id);
  }
  const commands = availableCommands.filter((c) => !scope || c.scope === scope);
  const matches = labelSearch(term);
  const matching = commands.filter((command) => matches([t(command.label)]));
  const unassigned = commands.filter((c) => !bindings[c.id]);
  function row(c: (typeof availableCommands)[number]) {
    const binding = bindings[c.id];
    const restore = !scope && c.shortcut !== binding ? c.shortcut : null;
    const invalid = !!error && failedId === c.id;
    return (
      <div key={c.id} data-command={c.id} data-custom={binding !== c.shortcut || undefined}>
        <label>
          {t(c.label)}
          <input
            readOnly
            aria-label={t('Raccourci : {0}', { 0: t(c.label) })}
            aria-describedby={invalid ? errorId : descriptionId}
            aria-invalid={invalid || undefined}
            value={binding ? shortcutLabel(binding) : t('Non attribué')}
            data-assigned={!!binding}
            onFocus={() => {
              void beginShortcutRecording().catch((e) => {
                setFailedId(c.id);
                setError(localizeMessage(e));
              });
            }}
            onBlur={() => void endShortcutRecording().catch(onError)}
            onKeyDown={(e) => {
              if (e.key === 'Tab' || e.nativeEvent.isComposing) return;
              if (e.key === 'Escape') {
                if (term) {
                  e.preventDefault();
                  e.stopPropagation();
                  filter.current?.focus();
                }
                return;
              }
              e.preventDefault();
              e.stopPropagation();
              if (busy || e.repeat) return;
              const value = shortcutFromEvent(e);
              if (value) change(c.id, value, e.currentTarget);
            }}
          />
        </label>
        <div className="shortcut-actions">
          {restore && (
            <button
              className="icon-button"
              aria-label={t('Rétablir {0} pour « {1} »', {
                0: shortcutLabel(restore),
                1: t(c.label),
              })}
              disabled={busy}
              onClick={(event) => {
                event.currentTarget.focus();
                change(c.id, c.shortcut, event.currentTarget);
              }}
            >
              <RotateCcw size={14} aria-hidden="true" />
            </button>
          )}
          {binding && (
            <button
              className="icon-button shortcut-remove"
              aria-label={t('Retirer le raccourci de {0}', { 0: t(c.label) })}
              disabled={busy}
              onClick={(event) => {
                event.currentTarget.focus();
                change(c.id, null, event.currentTarget);
              }}
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>
        {invalid && (
          <p className="error-text" id={errorId} role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }
  return (
    <section className="shortcut-settings" ref={section}>
      <header className="shortcut-heading">
        <h2>{t('Raccourcis')}</h2>
        {!scope && (
          <div className="catalog-filter shortcut-filter">
            <Search size={16} aria-hidden="true" />
            <input
              ref={filter}
              aria-label={t('Filtrer les commandes')}
              placeholder={t('Rechercher une commande…')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing || event.altKey || event.metaKey || event.ctrlKey)
                  return;
                if (event.key === 'Escape' && query) {
                  event.stopPropagation();
                  event.preventDefault();
                  clearFilter();
                } else if (event.key === 'ArrowDown' || event.key === 'Enter') {
                  event.preventDefault();
                  section.current?.querySelector<HTMLInputElement>('[data-command] input')?.focus();
                }
              }}
            />
            {query && (
              <button
                type="button"
                className="icon-button catalog-clear"
                aria-label={t('Effacer la recherche')}
                onClick={clearFilter}
              >
                <X size={15} aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </header>
      <p className="settings-description" id={descriptionId}>
        {t('Sélectionnez un raccourci puis appuyez sur la combinaison souhaitée.')}
      </p>
      {!scope && !Object.values(bindings).includes('F6') && (
        <p className="settings-description">
          {t('F6 passe à la zone suivante du projet. Maj + F6 revient à la précédente.')}
        </p>
      )}
      {error && !failedId && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
      {!scope && (
        <p role="status" className={term && !matching.length ? 'shortcut-empty' : 'sr-only'}>
          {term &&
            (matching.length
              ? t('{0} sur {1}', { 0: matching.length, 1: commands.length })
              : t('Aucune commande ne correspond à cette recherche.'))}
        </p>
      )}
      {(scope || term ? matching : commands.filter((c) => bindings[c.id])).map(row)}
      {!scope && !term && unassigned.length > 0 && (
        <details className="unassigned-shortcuts">
          <summary>{t('Commandes sans raccourci ({0})', { 0: unassigned.length })}</summary>
          <div className="shortcut-list">{unassigned.map(row)}</div>
        </details>
      )}
      {!term && (
        <button
          disabled={busy || !commands.some((c) => c.shortcut !== bindings[c.id])}
          onClick={() =>
            void run(
              scope === 'global'
                ? () => setShortcut('capture-open', 'Mod+Shift+Space')
                : resetShortcuts,
            )
          }
        >
          <RotateCcw size={15} aria-hidden="true" />
          {t('Rétablir les raccourcis par défaut')}
        </button>
      )}
    </section>
  );
}
