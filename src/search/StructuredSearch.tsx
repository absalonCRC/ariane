import { useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  AtSign,
  Bookmark,
  Check,
  ChevronRight,
  Hash,
  Pencil,
  Trash2,
} from 'lucide-react';
import type { StructuredQuery } from '../contracts/structuredQuery';
import type { EntityManagerController } from '../entities/useEntityManager';
import type { Project } from '../contracts/project';
import { labelSearch } from '../editor/normalizedSearch';
import { navigateOptions } from '../components/buttonNavigation';
import { ambiguousReference, QueryReferenceError, resolveQuery, queryLabel } from './resolveQuery';
import { choicesForView, completeQuery, currentChoices, queryTerm } from './completions';
import { t, localizeMessage } from '../i18n';

export function StructuredSearch({
  query,
  project,
  manager,
  onOpen,
  onQuery,
}: {
  query: string;
  project: Project;
  manager: EntityManagerController;
  onOpen: (query: StructuredQuery, name?: string) => void;
  onQuery: (query: string) => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [form, setForm] = useState<{ id?: string; name: string } | null>(null);
  const [removing, setRemoving] = useState<string>();
  const [saved, setSaved] = useState<string>();
  const [choices, setChoices] = useState<Record<string, string>>({});
  const latest = useRef({ query, form });
  const saving = useRef(false);
  const tags = project.smartTags ?? [];
  const structured = /^[#@]/.test(query.trim());
  const empty = !query.trim();
  const tail = structured ? queryTerm(query) : null;
  let resolved: StructuredQuery | undefined;
  let error = '';
  let unresolved: number | undefined;
  if (structured) {
    try {
      resolved = resolveQuery(query, tags, manager.catalog, choices);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      if (e instanceof QueryReferenceError) unresolved = e.index;
    }
  }
  const suggestions =
    structured && (!resolved || !query.trimEnd().endsWith('"'))
      ? completeQuery(query, tags, manager.catalog, unresolved)
      : [];
  const earlier = unresolved !== undefined && tail && unresolved < tail.index;
  const requiresChoice =
    error === ambiguousReference ||
    suggestions.some((s, i) => i > 0 && s.choice === suggestions[0].choice);
  const adding = tail && !tail.marker && tail.index > 0;
  const matches = labelSearch(query);
  const views = structured || (empty && form) ? [] : manager.views.filter((v) => matches([v.name]));

  useLayoutEffect(() => {
    latest.current = { query, form };
  }, [query, form]);
  useLayoutEffect(() => {
    if (!structured) {
      if (!empty) setForm(null);
      setChoices((old) => (Object.keys(old).length ? {} : old));
    } else setChoices((old) => currentChoices(query, old));
    setRemoving(undefined);
    if (!empty) setSaved(undefined);
    if (panel.current) panel.current.scrollTop = 0;
  }, [query]);
  useLayoutEffect(() => {
    if (saved && empty)
      panel.current
        ?.querySelector('.view-saved')
        ?.closest('.saved-query')
        ?.scrollIntoView?.({ block: 'nearest' });
  }, [saved, empty, manager.views]);
  useLayoutEffect(() => {
    if (form) panel.current?.querySelector<HTMLInputElement>('form input')?.focus();
  }, [!!form]);

  function cancelForm() {
    setForm(null);
    onQuery(form?.id ? '' : query);
  }

  function markers() {
    return (
      <div className="search-modes">
        <button onClick={() => onQuery(query + '#')}>
          <Hash size={14} aria-hidden="true" />
          {t('Smart-tags')}
        </button>
        <button onClick={() => onQuery(query + '@')}>
          <AtSign size={14} aria-hidden="true" />
          {t('Entités')}
        </button>
      </div>
    );
  }
  if (empty && !form && !views.length && !manager.error) return null;
  return (
    <div className="structured-search" ref={panel}>
      {empty && form && markers()}
      {(structured || (empty && form)) && (
        <>
          {earlier && (
            <p role="status">
              {t('Précisez le critère « {0} ».', { 0: queryTerm(query, unresolved).name })}
            </p>
          )}
          {adding && (
            <>
              {markers()}
              <p className="hint">
                {t('Choisissez un smart-tag ou une entité pour compléter la recherche.')}
              </p>
            </>
          )}
          {!adding && suggestions.length > 0 && (
            <div
              className="query-suggestions"
              role="group"
              aria-label={t('Suggestions de recherche')}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  e.stopPropagation();
                  onQuery(query);
                } else navigateOptions(e, 1);
              }}
            >
              {suggestions.map((s) => (
                <button
                  key={s.id}
                  data-search-option
                  data-requires-choice={requiresChoice || undefined}
                  onClick={() => {
                    setChoices({ ...choices, [s.choice]: s.id });
                    onQuery(s.value);
                  }}
                >
                  <span>{s.label}</span>
                  {s.detail && <small>{s.detail}</small>}
                  <ChevronRight size={14} aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
          {error &&
            !adding &&
            !earlier &&
            (!suggestions.length || error === ambiguousReference) && (
              <p role="status">
                {!tail?.name && (tail?.marker === '@' || tail?.marker === '#')
                  ? t(
                      tail.marker === '@'
                        ? 'Ce projet ne contient encore aucune entité.'
                        : 'Ce projet ne contient encore aucun smart-tag.',
                    )
                  : localizeMessage(error)}
              </p>
            )}
          {resolved && (
            <div className="query-actions">
              <button data-search-submit disabled={manager.busy} onClick={() => onOpen(resolved)}>
                {t('Afficher les passages')}
                <ArrowRight size={14} aria-hidden="true" />
              </button>
              <button
                data-tooltip={t('Réunir les deux critères dans un même passage')}
                onClick={() => onQuery(query.trimEnd() + ' + ')}
              >
                <kbd aria-hidden="true">+</kbd>
                {t('Et')}
              </button>
              <button
                data-tooltip={t('Accepter l’un ou l’autre des critères')}
                onClick={() => onQuery(query.trimEnd() + ', ')}
              >
                <kbd aria-hidden="true">,</kbd>
                {t('Ou')}
              </button>
              {!form && (
                <button className="save-query" onClick={() => setForm({ name: '' })}>
                  <Bookmark size={14} aria-hidden="true" />
                  {t('Enregistrer la vue')}
                </button>
              )}
            </div>
          )}
          {form && (
            <form
              onKeyDown={(e) => {
                if (e.key === 'Escape' && !e.nativeEvent.isComposing && !manager.busy) {
                  e.preventDefault();
                  e.stopPropagation();
                  cancelForm();
                }
              }}
              onSubmit={async (e) => {
                e.preventDefault();
                if (!resolved || !form.name.trim() || manager.busy || saving.current) return;
                saving.current = true;
                const id = form.id ?? crypto.randomUUID();
                try {
                  await manager.saveView({ id, name: form.name.trim(), query: resolved });
                  if (
                    !panel.current ||
                    latest.current.query !== query ||
                    latest.current.form !== form
                  )
                    return;
                  setForm(null);
                  setSaved(id);
                  onQuery('');
                } catch {
                  /* The manager exposes the error and keeps the draft. */
                } finally {
                  saving.current = false;
                }
              }}
            >
              <label>
                {t('Nom de la vue')}
                <input
                  required
                  readOnly={manager.busy}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </label>
              <button data-search-cancel type="button" disabled={manager.busy} onClick={cancelForm}>
                {t('Annuler')}
              </button>
              <button disabled={!resolved || !form.name.trim() || manager.busy}>
                <Bookmark size={14} aria-hidden="true" />
                {t(form.id ? 'Mettre à jour la vue' : 'Enregistrer la vue')}
              </button>
            </form>
          )}
          {resolved && resolved.groups.length > 1 && resolved.groups.some((g) => g.length > 1) && (
            <p className="hint">
              {t('Les critères reliés par « Et » sont regroupés avant « Ou ».')}
            </p>
          )}
        </>
      )}
      {views.length > 0 && (
        <>
          <h3>{t('Vues enregistrées')}</h3>
          {views.map((view) => {
            let label = '',
              summary = '',
              invalid = '';
            try {
              label = queryLabel(view.query, tags, manager.catalog);
              summary = queryLabel(view.query, tags, manager.catalog, {
                and: t('et'),
                or: t('ou'),
              });
            } catch (e) {
              invalid = localizeMessage(e);
            }
            return (
              <div className="saved-query" key={view.id}>
                {removing === view.id ? (
                  <div
                    className="query-remove"
                    onKeyDown={(e) => {
                      if (e.key !== 'Escape' || e.nativeEvent.isComposing || manager.busy) return;
                      e.preventDefault();
                      e.stopPropagation();
                      setRemoving(undefined);
                      onQuery(query);
                    }}
                  >
                    <span>{t('Supprimer la vue « {0} » ?', { 0: view.name })}</span>
                    <button
                      autoFocus
                      disabled={manager.busy}
                      onClick={() => {
                        setRemoving(undefined);
                        onQuery(query);
                      }}
                    >
                      {t('Annuler')}
                    </button>
                    <button
                      className="danger"
                      disabled={manager.busy}
                      onClick={async () => {
                        try {
                          await manager.saveView(undefined, view.id);
                          if (!panel.current) return;
                          setRemoving(undefined);
                          onQuery(query);
                        } catch {
                          /* The error is shown below. */
                        }
                      }}
                    >
                      {t('Supprimer la vue')}
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      className="saved-query-open"
                      data-search-option
                      disabled={!!invalid || manager.busy}
                      onClick={() => onOpen(view.query, view.name)}
                    >
                      <Bookmark size={15} aria-hidden="true" />
                      <span>
                        <strong>{view.name}</strong>
                        <small>{invalid || summary}</small>
                      </span>
                    </button>
                    {saved === view.id && (
                      <span role="status" className="view-saved">
                        <Check size={14} aria-hidden="true" />
                        {t('Enregistré')}
                      </span>
                    )}
                    <button
                      className="icon-button"
                      disabled={manager.busy}
                      aria-label={t('Modifier la vue « {0} »', { 0: view.name })}
                      data-tooltip={t('Renommer ou modifier')}
                      onClick={() => {
                        setForm({ id: view.id, name: view.name });
                        setChoices(
                          invalid ? {} : choicesForView(view.query, tags, manager.catalog),
                        );
                        onQuery(invalid ? '#' : label);
                      }}
                    >
                      <Pencil size={14} aria-hidden="true" />
                    </button>
                    <button
                      className="icon-button"
                      disabled={manager.busy}
                      aria-label={t('Supprimer la vue « {0} »', { 0: view.name })}
                      data-tooltip={t('Supprimer la vue')}
                      onClick={() => setRemoving(view.id)}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </>
      )}
      {manager.error && (
        <p role="alert">
          {localizeMessage(manager.error)}{' '}
          <button onClick={() => void manager.refresh()}>{t('Actualiser')}</button>
        </p>
      )}
    </div>
  );
}
