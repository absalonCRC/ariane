import { t, useLocale, localeTag } from '../i18n';
import { Fragment, useEffect, useState } from 'react';
import { Archive, ArchiveRestore, Pin, Inbox, Search } from 'lucide-react';
import { request } from '../platform/client';
import { normalizedTerm } from '../editor/normalizedSearch';
import type { ProjectEntry } from '../contracts/project';

export function ProjectCover({ name }: { name: string }) {
  // Keep the binding with the title when the list is filtered or sorted.
  let tone = 0;
  for (const letter of name) tone = (tone + letter.charCodeAt(0)) % 5;
  return (
    <span
      className="project-cover"
      data-tone={tone}
      data-initial={Array.from(name.normalize().trim())[0]}
      aria-hidden="true"
    />
  );
}

export function ProjectCatalog({
  onOpen,
  onError,
  searchable = true,
  currentPath,
  autoFocusFilter = false,
  disabled = false,
}: {
  onOpen: (path: string) => unknown;
  onError?: (e: unknown) => void;
  currentPath?: string;
  searchable?: boolean;
  autoFocusFilter?: boolean;
  disabled?: boolean;
}) {
  useLocale();
  const [entries, setEntries] = useState<ProjectEntry[]>([]);
  const [archived, setArchived] = useState(false);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    void request('projects')
      .then((v) => {
        if (alive) setEntries(v);
      })
      .catch((e) => onError?.(e))
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [onError]);
  async function change(entry: ProjectEntry, patch: Partial<ProjectEntry>) {
    setBusy(true);
    try {
      setEntries(
        await request('projectCatalog', {
          path: entry.path,
          pinned: entry.pinned,
          archived: entry.archived,
          ...patch,
        }),
      );
    } catch (e) {
      onError?.(e);
    } finally {
      setBusy(false);
    }
  }
  const term = normalizedTerm(query);
  const values = entries
    .filter((e) => e.archived === archived && (!term || normalizedTerm(e.name).includes(term)))
    .sort(
      (a, b) => Number(b.pinned) - Number(a.pinned) || b.lastOpened.localeCompare(a.lastOpened),
    );
  return (
    <div
      className="project-catalog"
      aria-label={t('Bibliothèque de projets')}
      aria-busy={loading || busy || disabled}
      inert={disabled}
    >
      {searchable && (
        <label className="catalog-filter">
          <Search size={17} aria-hidden="true" />
          <input
            autoFocus={autoFocusFilter}
            aria-label={t('Filtrer les projets')}
            placeholder={t('Retrouver un projet…')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      )}
      <div className="library-tabs">
        <button aria-pressed={!archived} onClick={() => setArchived(false)}>
          {searchable ? t('Récents') : t('Projets')}
        </button>
        <button aria-pressed={archived} onClick={() => setArchived(true)}>
          {t('Archives')}
        </button>
      </div>
      {loading ? (
        <p className="hint">{t('Ouverture…')}</p>
      ) : !values.length ? (
        <p className="hint">
          {query
            ? t('Aucun projet correspondant.')
            : archived
              ? t('Aucun projet archivé.')
              : t('Les projets créés ou ouverts apparaîtront ici.')}
        </p>
      ) : (
        values.map((entry, index) => (
          <Fragment key={entry.path}>
            {!searchable &&
              !archived &&
              (index === 0 || values[index - 1].pinned !== entry.pinned) && (
                <p className="catalog-group-label">{entry.pinned ? t('Épinglés') : t('Récents')}</p>
              )}
            <div className="catalog-entry">
              <button
                className="catalog-open"
                aria-current={entry.path === currentPath ? 'page' : undefined}
                disabled={!entry.available || busy}
                onClick={() => onOpen(entry.path)}
                title={entry.name + '\n' + entry.path}
              >
                <ProjectCover name={entry.name} />
                <strong>{entry.name}</strong>
                {(searchable || !entry.available) && (
                  <small>
                    {!entry.available
                      ? t('Dossier introuvable · Ouvrez son nouvel emplacement')
                      : entry.pinned
                        ? t('Épinglé')
                        : new Date(entry.lastOpened).toLocaleDateString(localeTag(), {
                            dateStyle: 'long',
                          })}
                  </small>
                )}
              </button>
              <button
                className="icon-button"
                disabled={busy}
                aria-label={(entry.pinned ? t('Désépingler ') : t('Épingler ')) + entry.name}
                data-tooltip={entry.pinned ? t('Désépingler') : t('Épingler')}
                aria-pressed={entry.pinned}
                onClick={() => void change(entry, { pinned: !entry.pinned })}
              >
                <Pin size={searchable ? 16 : 13} aria-hidden="true" />
              </button>
              <button
                className="icon-button"
                disabled={busy}
                aria-label={(entry.archived ? t('Désarchiver ') : t('Archiver ')) + entry.name}
                data-tooltip={(entry.archived ? t('Désarchiver ') : t('Archiver ')).trimEnd()}
                onClick={() => void change(entry, { archived: !entry.archived })}
              >
                {entry.archived ? (
                  <ArchiveRestore size={searchable ? 16 : 13} aria-hidden="true" />
                ) : (
                  <Archive size={searchable ? 16 : 13} aria-hidden="true" />
                )}
              </button>
            </div>
          </Fragment>
        ))
      )}
      {searchable && (
        <button onClick={() => window.dispatchEvent(new Event('ariane-inbox-open'))}>
          <Inbox size={15} />
          {t('Boîte de réception')}
        </button>
      )}
      {archived && (
        <p className="hint">
          {t('Vous pouvez désarchiver un projet pour le retrouver dans les récents.')}
        </p>
      )}
    </div>
  );
}
