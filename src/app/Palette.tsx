import { t, useLocale } from '../i18n';
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Command as CommandIcon,
  CornerDownLeft,
  Search,
  X,
} from 'lucide-react';
import { commandIcons, sectionIcons } from './commands/icons';
import type { Section } from '../contracts/project';
import { normalizedMatches, normalizedTerm } from '../editor/normalizedSearch';
import type { SearchPosition } from '../editor/textSearch';
import { useExitPresence } from '../components/useExitPresence';
export interface Command {
  id: string;
  label: string;
  detail?: string;
  shortcut?: string;
  context?: string;
  sectionKind?: Section['kind'];
  preview?: { before: string; after: string };
  action: () => void;
}
function highlight(value: string, term: string) {
  if (!term) return value;
  const hit = normalizedMatches(value, term, 1)[0];
  return hit ? (
    <>
      {value.slice(0, hit.from)}
      <mark>{value.slice(hit.from, hit.to)}</mark>
      {value.slice(hit.to)}
    </>
  ) : (
    value
  );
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
  sourcesEmpty,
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
  sourcesEmpty?: boolean;
}) {
  useLocale();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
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
  const manuscriptSearch =
    textSearch && !sections && !commandSearch && !!query.trim() && !/^[#@/]/.test(query.trim());
  const searchTerm = normalizedTerm(commandSearch ? query.replace(/^\//, '') : query);
  const filtered = useMemo(() => {
    if (!commandSearch && !(sections && searchTerm)) return [];
    if (!searchTerm) return commands;
    return commands.filter((c) =>
      [c.label, c.context].some((v) => v && normalizedTerm(v).includes(searchTerm)),
    );
  }, [commandSearch, sections, commands, searchTerm]);
  const emptyQuery = !sections && !textSearch ? '/' : '';
  const updateQuery = (value: string) => {
    setQuery(value);
    setSelected(0);
    if (!sections) onTextSearch(value);
  };
  const preview = open ? filtered[selected]?.preview : undefined;
  const count = manuscriptSearch && position?.query === query ? position : null;
  const FieldIcon = sections ? BookOpen : commandSearch ? CommandIcon : Search;
  useLayoutEffect(() => {
    if (!open || !filtered.length) return;
    results.current?.children[selected]?.scrollIntoView?.({ block: 'nearest' });
  }, [open, query, selected, filtered.length]);
  function navigate(backwards: boolean) {
    input.current?.focus({ preventScroll: true });
    onNextMatch(query, backwards);
  }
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
            <div className="palette-field">
              <FieldIcon size={15} aria-hidden="true" />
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
                onChange={(event) => updateQuery(event.target.value)}
                role={commandSearch || sections ? 'combobox' : 'searchbox'}
                aria-expanded={commandSearch || sections ? !!filtered.length : undefined}
                aria-controls={commandSearch || sections ? 'palette-results' : undefined}
                aria-describedby={
                  preview ? 'palette-command-preview' : count ? 'palette-match-position' : undefined
                }
                aria-activedescendant={
                  filtered[selected] ? `palette-result-${selected}` : undefined
                }
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing) return;
                  if (manuscriptSearch && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
                    event.preventDefault();
                    navigate(event.key === 'ArrowUp');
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
                    navigate(event.shiftKey);
                  } else if (event.key === 'Enter' && filtered[selected]) {
                    event.preventDefault();
                    run(filtered[selected]);
                  }
                }}
              />
              {query && query !== emptyQuery && (
                <button
                  type="button"
                  className="palette-clear"
                  aria-label={t('Effacer la recherche')}
                  data-tooltip={t('Effacer la recherche')}
                  onClick={() => {
                    updateQuery(emptyQuery);
                    input.current?.focus({ preventScroll: true });
                  }}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
              {count && (
                <span
                  className="palette-match-position"
                  id="palette-match-position"
                  role="status"
                  aria-atomic="true"
                >
                  <span className="palette-scope" key={count.index}>
                    {count.total
                      ? t(
                          count.singleScene
                            ? '{0} sur {1} dans cette scène'
                            : '{0} sur {1} dans les textes affichés',
                          { 0: count.index, 1: count.total },
                        )
                      : sourcesEmpty
                        ? t(count.singleScene
                          ? 'Aucun résultat dans cette scène ni dans les sources'
                          : 'Aucun résultat dans les textes affichés ni dans les sources')
                        : t(
                          count.singleScene
                            ? 'Aucune occurrence dans cette scène'
                            : 'Aucune occurrence dans les textes affichés',
                        )}
                  </span>
                  <span key={'compact-' + count.index} aria-hidden="true">
                    {count.total ? count.index + ' / ' + count.total : t('Aucun résultat')}
                  </span>
                </span>
              )}
              {!!count?.total && (
                <>
                  <button
                    type="button"
                    aria-label={t('Occurrence précédente')}
                    onClick={() => navigate(true)}
                  >
                    <ArrowUp size={15} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={t('Occurrence suivante')}
                    onClick={() => navigate(false)}
                  >
                    <ArrowDown size={15} aria-hidden="true" />
                  </button>
                </>
              )}
            </div>
            {(commandSearch || (sections && !!searchTerm)) && (
              <div
                ref={results}
                id="palette-results"
                className="header-search-results"
                role="listbox"
                aria-label={t('Résultats de recherche')}
              >
                {filtered.length ? (
                  filtered.map((command, index) => {
                    const Icon = command.sectionKind
                      ? sectionIcons[command.sectionKind]
                      : (commandIcons.get(command.id) ?? FieldIcon);
                    return (
                      <button
                        key={command.id}
                        id={`palette-result-${index}`}
                        role="option"
                        tabIndex={-1}
                        aria-selected={index === selected}
                        onPointerMove={(e) => {
                          if (e.pointerType === 'mouse' && index !== selected) setSelected(index);
                        }}
                        title={command.detail || command.label}
                        onClick={() => {
                          if (command.preview && selected !== index) {
                            setSelected(index);
                            input.current?.focus();
                          } else run(command);
                        }}
                      >
                        <Icon size={16} aria-hidden="true" strokeWidth={1.6} />
                        <span>
                          {highlight(command.label, searchTerm)}
                          {command.context && (
                            <small className="section-search-context">
                              {highlight(command.context, searchTerm)}
                            </small>
                          )}
                        </span>
                        {command.shortcut ? (
                          <kbd aria-hidden="true">{command.detail}</kbd>
                        ) : (
                          index === selected && <CornerDownLeft size={15} aria-hidden="true" />
                        )}
                      </button>
                    );
                  })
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
                ? `${t('{0} sur {1}', { 0: selected + 1, 1: filtered.length })} : ${filtered[selected].label}`
                : ''}
            </span>
          </div>,
          panel,
        )}
    </div>
  );
}
