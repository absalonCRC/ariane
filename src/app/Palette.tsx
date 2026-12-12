import { t, useLocale } from '../i18n';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Search } from 'lucide-react';
import type { SearchPosition } from '../editor/textSearch';
import { useExitPresence } from '../components/useExitPresence';
export interface Command {
  id: string;
  label: string;
  detail?: string;
  context?: string;
  preview?: { before: string; after: string };
  action: () => void;
}
export function Palette({
  commands,
  open,
  onOpen,
  onOpenPanel,
  onClose,
  sections = false,
  textSearch = false,
  searchScope,
  onTextSearch,
  onNextMatch,
  initialQuery = '',
  panel,
  retainContent = false,
  extraResults,
  position,
}: {
  commands: Command[];
  open: boolean;
  onOpen: () => void;
  onOpenPanel?: () => void;
  onClose: () => void;
  sections?: boolean;
  textSearch?: boolean;
  searchScope: string;
  onTextSearch: (query: string) => void;
  onNextMatch: (query: string, backwards: boolean) => void;
  initialQuery?: string;
  panel: HTMLElement | null;
  retainContent?: boolean;
  extraResults?: ReactNode;
  position?: SearchPosition | null;
}) {
  useLocale();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const activeOption = useRef<HTMLButtonElement>(null);
  const present = useExitPresence(open, retainContent);
  useLayoutEffect(() => {
    if (open && !sections) onOpenPanel?.();
  }, [open, sections, searchScope]);
  useLayoutEffect(() => {
    if (!open) return;
    setSelected(0);
    const initial = !textSearch && !sections ? '/' : sections ? '' : initialQuery;
    setQuery(initial);
    onTextSearch(initial);
    const previouslyFocused = document.activeElement;
    input.current?.focus();
    // Wait for the shared panel to become visible and interactive.
    const timer = window.setTimeout(() => {
      if (document.activeElement === previouslyFocused) input.current?.focus();
    }, 100);
    return () => window.clearTimeout(timer);
  }, [open, sections, textSearch, searchScope, initialQuery]);
  const commandSearch = !sections && (!textSearch || query.startsWith('/'));
  const manuscriptSearch = textSearch && !sections && !commandSearch && !!query.trim() && !/^[#@/]/.test(query.trim());
  const searchTerm = (commandSearch ? query.replace(/^\//, '') : query).trim().toLocaleLowerCase();
  const showResults = commandSearch || (sections && !!searchTerm);
  const filtered =
    showResults
      ? commands.filter((c) =>
          [c.label, c.context].some((v) => v?.toLocaleLowerCase().includes(searchTerm)),
        )
      : [];
  const preview = open ? filtered[selected]?.preview : undefined;
  useLayoutEffect(() => {
    if (open) activeOption.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [open, query, selected, showResults]);
  const count = manuscriptSearch && position?.query === query ? position : null;
  const run = (command: Command) => {
    onClose();
    command.action();
  };
  return (
    <div
      className="header-search"
      data-open={open}
      role="search"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open && !event.nativeEvent.isComposing) {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <button
        className="icon-button header-search-trigger"
        aria-label={open ? t('Fermer la recherche') : t('Rechercher dans les textes et les vaults')}
        data-tooltip={open ? t('Fermer la recherche') : t('Rechercher')}
        aria-expanded={open}
        aria-controls="bottom-writing-panel"
        onClick={() => (open ? onClose() : onOpen())}
      >
        <Search size={17} />
      </button>
      {panel &&
        present &&
        createPortal(
          <div className="header-search-content" data-visible={open}>
            <input
              ref={input}
              aria-label={
                sections
                  ? t('Rechercher une section')
                  : t('Rechercher dans les textes et les vaults')
              }
              placeholder={
                sections
                  ? t('Rechercher une section…')
                  : t('Rechercher dans les textes et les vaults…')
              }
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setSelected(0);
                if (!sections) onTextSearch(event.target.value);
              }}
              role={commandSearch || sections ? 'combobox' : 'searchbox'}
              aria-expanded={commandSearch || sections ? showResults : undefined}
              aria-controls={showResults ? 'palette-results' : undefined}
              aria-describedby={preview ? 'palette-command-preview' : count ? 'palette-match-position' : undefined}
              aria-activedescendant={filtered[selected] ? `palette-result-${selected}` : undefined}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return;
                if (
                  manuscriptSearch &&
                  (event.key === 'ArrowDown' || event.key === 'ArrowUp')
                ) {
                  event.preventDefault();
                  onNextMatch(query, event.key === 'ArrowUp');
                } else if (
                  (event.key === 'ArrowDown' || event.key === 'ArrowUp') &&
                  filtered.length
                ) {
                  event.preventDefault();
                  setSelected(
                    (current) =>
                      (current + (event.key === 'ArrowDown' ? 1 : -1) + filtered.length) %
                      filtered.length,
                  );
                } else if (event.key === 'Enter' && manuscriptSearch) {
                  event.preventDefault();
                  onNextMatch(query, event.shiftKey);
                } else if (event.key === 'Enter' && filtered[selected]) {
                  event.preventDefault();
                  run(filtered[selected]);
                }
              }}
            />
            {count && (
              <span className="palette-match-position" id="palette-match-position" role="status" aria-atomic="true">
                {count.total
                  ? t(count.singleScene ? '{0} sur {1} dans cette scène' : '{0} sur {1} dans les textes affichés',
                      { 0: count.index, 1: count.total })
                  : t(count.singleScene ? 'Aucune occurrence dans cette scène' : 'Aucune occurrence dans les textes affichés')}
              </span>
            )}
            {showResults && (
              <div
                id="palette-results"
                className="header-search-results"
                role="listbox"
                aria-label={t('Résultats de recherche')}
              >
                {filtered.length ? (
                  filtered.map((command, index) => (
                    <button
                      key={command.id}
                      ref={index === selected ? activeOption : undefined}
                      tabIndex={-1}
                      id={`palette-result-${index}`}
                      role="option"
                      aria-selected={index === selected}
                      onMouseMove={() => setSelected(index)}
                      title={command.detail || command.label}
                      onClick={() => {
                        if (command.preview && selected !== index) {
                          setSelected(index);
                          input.current?.focus();
                        } else run(command);
                      }}
                    >
                      {command.label}
                      {command.context && (
                        <small className="section-search-context">{command.context}</small>
                      )}
                    </button>
                  ))
                ) : (
                  <span>{t('Aucun résultat')}</span>
                )}
              </div>
            )}
            {preview && (
              <div className="palette-command-preview" id="palette-command-preview">
                <div>
                  <b>{t('Fin de la première scène')}</b>
                  <p>{preview.before}</p>
                </div>
                <div>
                  <b>{t('Début de la seconde scène')}</b>
                  <p>{preview.after}</p>
                </div>
              </div>
            )}
            {textSearch && !commandSearch && extraResults}
            <span className="sr-only" aria-live="polite">
              {filtered[selected]
                ? `${t('{0} sur {1}', { 0: selected + 1, 1: filtered.length })} · ${filtered[selected].label}`
                : ''}
            </span>
          </div>,
          panel,
        )}
    </div>
  );
}
