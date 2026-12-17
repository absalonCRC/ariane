import { plainExcerpt } from '../enrichment/excerpts';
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
import { labelSearch, normalizedMatches, normalizeText } from '../editor/normalizedSearch';
import type { SearchPosition } from '../editor/textSearch';
import { useExitPresence } from '../components/useExitPresence';
export interface Command {
  id: string;
  label: string;
  detail?: string;
  shortcut?: string;
  context?: string;
  sectionKind?: Section['kind'];
  sectionText?: string;
  preview?: { before: string; after: string };
  action: () => void;
}
function highlight(value: string, terms: string[]) {
  if (!terms.length) return value;
  const text = normalizeText(value);
  const hits = terms
    .flatMap((term) => normalizedMatches(text, term, 1))
    .sort((a, b) => a.from - b.from || b.to - a.to);
  const result: ReactNode[] = [];
  let end = 0;
  for (const hit of hits) {
    if (hit.to <= end) continue;
    if (hit.from > end) result.push(value.slice(end, hit.from));
    const from = Math.max(end, hit.from);
    result.push(<mark key={from}>{value.slice(from, hit.to)}</mark>);
    end = hit.to;
  }
  result.push(value.slice(end));
  return result;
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
  extraResults?: (query: string, update: (value: string) => void) => ReactNode;
  position?: SearchPosition | null;
  sourcesEmpty?: boolean;
}) {
  useLocale();
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const present = useExitPresence(open, retainContent);
  useLayoutEffect(() => {
    if (open && !sections) onOpenPanel?.();
  }, [open, sections, searchScope]);
  useLayoutEffect(() => {
    if (!open) return;
    setSelectedId(undefined);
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
  const searchTerm = (commandSearch ? query.replace(/^\//, '') : query).trim();
  const filtered = useMemo(() => {
    if (!commandSearch && !(sections && searchTerm)) return [];
    const matches = labelSearch(searchTerm);
    return commands.flatMap((command) => {
      const fields = [command.label];
      if (command.context) fields.push(command.context);
      if (command.sectionKind && command.detail) fields.push(command.detail);
      const terms = matches(fields);
      return terms ? [{ command, terms }] : [];
    });
  }, [commandSearch, sections, commands, searchTerm]);
  const selected =
    selectedId === undefined ? 0 : filtered.findIndex(({ command }) => command.id === selectedId);
  // In a long manuscript a single letter can match thousands of titles. Keep
  // the active descendant mounted even when the pointer scrolls far from it.
  const rowHeight = 54;
  const windowed = sections && filtered.length > 50;
  const [offset, setOffset] = useState(0);
  const first = Math.max(0, Math.min(offset - 6, filtered.length - 18));
  const indices = windowed
    ? Array.from({ length: 18 }, (_, i) => first + i)
    : filtered.map((_, i) => i);
  if (windowed && selected >= 0 && !indices.includes(selected)) {
    if (selected < first) indices.unshift(selected);
    else indices.push(selected);
  }
  const option = (index: number) =>
    results.current?.querySelector<HTMLElement>('#palette-result-' + index);
  const active = filtered[selected]?.command;
  const emptyQuery = !sections && !textSearch ? '/' : '';
  const updateQuery = (value: string) => {
    setQuery(value);
    setSelectedId(undefined);
    if (!sections) onTextSearch(value);
  };
  const preview = open ? active?.preview : undefined;
  const count = manuscriptSearch && position?.query === query ? position : null;
  const FieldIcon = sections ? BookOpen : commandSearch ? CommandIcon : Search;
  useLayoutEffect(() => {
    if (!open || !filtered.length) return;
    option(selected)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [open, query, selected, filtered.length, windowed]);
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
        if (
          event.key === 'Escape' &&
          open &&
          !event.nativeEvent.isComposing &&
          event.keyCode !== 229
        ) {
          event.preventDefault();
          event.stopPropagation();
          const cancel = panel?.querySelector<HTMLButtonElement>('[data-search-cancel]:enabled');
          if (cancel) cancel.click();
          else onClose();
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
                    : commandSearch
                      ? t('Commandes')
                      : t('Rechercher dans les textes et les vaults')
                }
                placeholder={
                  sections
                    ? t('Rechercher une section…')
                    : commandSearch
                      ? t('Rechercher une commande…')
                      : t('Rechercher dans les textes et les vaults…')
                }
                value={query}
                onChange={(event) => updateQuery(event.target.value)}
                role={commandSearch || sections ? 'combobox' : 'searchbox'}
                aria-expanded={commandSearch || sections ? commandSearch || !!searchTerm : undefined}
                aria-controls={
                  commandSearch || (sections && !!searchTerm) ? 'palette-results' : undefined
                }
                aria-describedby={
                  preview ? 'palette-command-preview' : count ? 'palette-match-position' : undefined
                }
                aria-activedescendant={active ? `palette-result-${selected}` : undefined}
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                  if (
                    textSearch &&
                    !commandSearch &&
                    !manuscriptSearch &&
                    !sections &&
                    !event.metaKey &&
                    !event.ctrlKey &&
                    !event.altKey &&
                    !event.shiftKey
                  ) {
                    const options = panel.querySelectorAll<HTMLButtonElement>(
                      '[data-search-option]:enabled',
                    );
                    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && options.length) {
                      event.preventDefault();
                      options[event.key === 'ArrowDown' ? 0 : options.length - 1].focus();
                      return;
                    }
                    if (event.key === 'Enter' && query.trim()) {
                      event.preventDefault();
                      const submit = panel.querySelector<HTMLButtonElement>(
                        '[data-search-submit]:enabled',
                      );
                      const name = panel.querySelector<HTMLInputElement>(
                        '.structured-search form input:enabled',
                      );
                      if (submit && name) name.focus();
                      else if (submit) submit.click();
                      else if (options[0]?.hasAttribute('data-requires-choice')) options[0].focus();
                      else options[0]?.click();
                      return;
                    }
                  }
                  if (manuscriptSearch && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
                    event.preventDefault();
                    navigate(event.key === 'ArrowUp');
                  } else if (
                    (event.key === 'ArrowDown' || event.key === 'ArrowUp') &&
                    filtered.length
                  ) {
                    event.preventDefault();
                    const down = event.key === 'ArrowDown';
                    const next =
                      selected < 0
                        ? down
                          ? 0
                          : filtered.length - 1
                        : (selected + (down ? 1 : -1) + filtered.length) % filtered.length;
                    setSelectedId(filtered[next].command.id);
                  } else if (
                    filtered.length &&
                    (event.key === 'PageUp' || event.key === 'PageDown')
                  ) {
                    event.preventDefault();
                    const list = results.current;
                    const rows = list
                      ? Math.max(
                          1,
                          Math.floor(
                            list.clientHeight / (option(selected)?.clientHeight || 39),
                          ),
                        )
                      : 1;
                    const next = Math.max(
                      0,
                      Math.min(
                        filtered.length - 1,
                        selected + (event.key === 'PageDown' ? rows : -rows),
                      ),
                    );
                    setSelectedId(filtered[next].command.id);
                  } else if (event.key === 'Enter' && manuscriptSearch) {
                    event.preventDefault();
                    navigate(event.shiftKey);
                  } else if (event.key === 'Enter' && active) {
                    event.preventDefault();
                    run(active);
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
              {active && (
                <span className="palette-rank" aria-hidden="true">
                  {selected + 1} / {filtered.length}
                </span>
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
                        ? t(
                            count.singleScene
                              ? 'Aucun résultat dans cette scène ni dans les sources'
                              : 'Aucun résultat dans les textes affichés ni dans les sources',
                          )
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
                data-windowed={windowed || undefined}
                style={windowed ? { '--results-height': filtered.length * rowHeight + 'px' } as React.CSSProperties : undefined}
                onScroll={windowed ? (event) => setOffset(Math.floor(event.currentTarget.scrollTop / rowHeight)) : undefined}
                role="listbox"
                aria-label={t('Résultats de recherche')}
              >
                {filtered.length ? (
                  indices.map((index) => {
                    const { command, terms } = filtered[index];
                    const excerpt = command.sectionText && plainExcerpt(command.sectionText.slice(0, 512), 105);
                    const Icon = command.sectionKind
                      ? sectionIcons[command.sectionKind]
                      : (commandIcons.get(command.id) ?? FieldIcon);
                    return (
                      <button
                        key={command.id}
                        id={`palette-result-${index}`}
                        role="option"
                        style={windowed ? { top: index * rowHeight, height: rowHeight } : undefined}
                        aria-setsize={windowed ? filtered.length : undefined}
                        aria-posinset={windowed ? index + 1 : undefined}
                        tabIndex={-1}
                        aria-selected={index === selected}
                        onPointerMove={(e) => {
                          if (e.pointerType === 'mouse' && index !== selected)
                            setSelectedId(command.id);
                        }}
                        title={command.sectionKind
                          ? [command.label, command.context].filter(Boolean).join(' · ')
                          : command.detail || command.label}
                        onClick={() => {
                          if (command.preview && selected !== index) {
                            setSelectedId(command.id);
                            input.current?.focus();
                          } else run(command);
                        }}
                      >
                        <Icon size={16} aria-hidden="true" strokeWidth={1.6} />
                        <span>
                          {highlight(command.label, terms)}
                          {command.context && (
                            <small className="section-search-context">
                              {highlight(command.context, terms)}
                              {excerpt && <span className="section-excerpt"> · {excerpt}</span>}
                            </small>
                          )}
                          {!command.context && excerpt && (
                            <small className="section-search-context section-excerpt">{excerpt}</small>
                          )}
                        </span>
                        {command.sectionKind && command.detail ? (
                          <small className="palette-kind">{highlight(command.detail, terms)}</small>
                        ) : command.shortcut ? (
                          <kbd aria-hidden="true">{command.detail}</kbd>
                        ) : (
                          index === selected && <CornerDownLeft size={15} aria-hidden="true" />
                        )}
                      </button>
                    );
                  })
                ) : (
                  <span role="presentation">{t('Aucun résultat')}</span>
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
            {textSearch &&
              !commandSearch &&
              extraResults?.(query, (value) => {
                updateQuery(value);
                input.current?.focus({ preventScroll: true });
              })}
            <span className="sr-only" aria-live="polite">
              {active
                ? `${t('{0} sur {1}', { 0: selected + 1, 1: filtered.length })} : ${active.label}`
                : (sections || commandSearch) && searchTerm
                  ? t('Aucun résultat')
                  : ''}
            </span>
          </div>,
          panel,
        )}
    </div>
  );
}
