import { CatalogSearch } from '../components/CatalogSearch';
import { labelSearch } from '../editor/normalizedSearch';
import { PassageAnnotationActions, confirmedAnchor } from './PassageAnnotationActions';
import { retryAnnotationDictations } from './annotationDictation';
import type { AnnotationRecorder } from '../voice/types';
import type { PassageAnchor } from '../contracts/annotations';
import type { EditorHandle } from '../editor/types';
import type { Project } from '../contracts/project';
import { SourceBrowser } from '../sources/Browser';
import type { Source } from '../contracts/sources';
import { annotationDraftKey, type AnnotationDraft, type AnnotationTarget } from './annotations';
import type { Dispatch, SetStateAction } from 'react';
import type { ManuscriptLocation } from '../sources/occurrences';
import type { ProjectController } from './useProject';
import { localizeMessage, t, useLocale } from '../i18n';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Pencil, RotateCcw, X } from 'lucide-react';
import { request } from '../platform/client';
import { annotationGroups, inspectAnchor } from './annotations';
import { type Annotation } from '../contracts/annotations';
import '../styles/annotations.css';
export interface AnnotationInput {
  p: Project | null;
  editor: React.RefObject<EditorHandle | null>;
  viewport?: import('../editor/types').VisibleText | null;
  beginReaderRequest: () => () => boolean;
  annotationTarget: AnnotationTarget | null;
  annotationDrafts?: Map<string, AnnotationDraft>;
  doc: ProjectController;
  setAnnotationTarget: Dispatch<SetStateAction<AnnotationTarget | null>>;
  setAnnotationsOpen: Dispatch<SetStateAction<boolean>>;
  locateSourceMatch: (hit: ManuscriptLocation, matched: string) => Promise<void>;
}
export function Annotations({
  workspace: w,
  left,
  width,
  onDocument,
  onManage,
  branch,
  recorder,
  onChange,
}: {
  workspace: AnnotationInput;
  recorder: React.RefObject<AnnotationRecorder | null>;
  branch?: string;
  left: number;
  width: number;
  onDocument: (source: Source, annotation: Annotation, replacing: boolean) => void;
  onManage: () => void;
  onChange?: () => void;
}) {
  const locale = useLocale();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [front, setFront] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [replacement, setReplacement] = useState<string | null>(null);
  const [items, setItems] = useState<Annotation[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [resolved, setResolved] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const submitting = useRef(false);
  const path = w.p!.path,
    target = w.annotationTarget;
  const local = useMemo(() => new Map<string, AnnotationDraft>(), [path, branch, w.doc.session]);
  const drafts = w.annotationDrafts ?? local;
  const [, refreshDrafts] = useState(0);
  const key = target ? annotationDraftKey(target) : '';
  const note = drafts.get(key)?.note ?? '';
  function changeDraft(id: string, value?: AnnotationDraft) {
    if (value) drafts.set(id, value);
    else drafts.delete(id);
    refreshDrafts((n) => n + 1);
  }
  function closePanel() {
    w.setAnnotationsOpen(false);
    w.editor.current?.focus();
  }
  const pane = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!target) closeButton.current?.focus({ preventScroll: true });
  }, []);
  useLayoutEffect(() => {
    if (!loading && !target && document.activeElement === closeButton.current)
      pane.current
        ?.querySelector<HTMLInputElement>('.catalog-search input')
        ?.focus({ preventScroll: true });
  }, [loading]);
  const [editEpoch, setEditEpoch] = useState(0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const off = w.doc.subscribeEdits(() => {
      clearTimeout(timer);
      timer = setTimeout(() => setEditEpoch((i) => i + 1), 180);
    });
    return () => {
      off();
      clearTimeout(timer);
    };
  }, [w.doc.subscribeEdits]);
  const filtered = useMemo(() => {
    const matches = labelSearch(query);
    const titles = new Map(w.p!.sections.map((s) => [s.id, s.title]));
    return items.filter(
      (a) =>
        (resolved || !a.done) &&
        (!query.trim() ||
          matches([
            a.note,
            a.quote,
            a.peer?.quote ?? '',
            a.document?.quote ?? '',
            a.document?.path ?? '',
            titles.get(a.section) ?? '',
            (a.peer && titles.get(a.peer.section)) ?? '',
          ])),
    );
  }, [items, resolved, query, w.p?.sections]);
  const groups = useMemo(
    () => annotationGroups(filtered, w.p!.sections, locale),
    [filtered, w.p?.sections, locale, editEpoch],
  );
  const filter = useRef<HTMLInputElement>(null);
  const returnTo = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!returnTo.current || busy) return;
    const row = Array.from(pane.current?.querySelectorAll('article') ?? []).find(
      (article) => article.dataset.note === returnTo.current,
    );
    returnTo.current = null;
    if (document.activeElement === document.body || pane.current?.contains(document.activeElement))
      (
        row?.querySelector<HTMLButtonElement>('.annotation-edit, .annotation-tab') ?? filter.current
      )?.focus();
  }, [editing, busy]);
  function cancelEdit(discard = false) {
    if (discard && editing) changeDraft(editing);
    returnTo.current = editing;
    setEditing(null);
    setError('');
  }
  useLayoutEffect(() => {
    const nodes = pane.current?.querySelectorAll<HTMLElement>('[data-stack-anchor]');
    if (!nodes) return;
    for (const node of nodes) {
      const at = Number(node.dataset.stackOffset);
      const y = w.editor.current?.passageTop?.(node.dataset.stackAnchor!, at);
      node.style.marginTop = '0px';
      if (y != null && !query.trim())
        node.style.marginTop = Math.max(0, y - node.getBoundingClientRect().top) + 'px';
    }
  }, [groups, w.viewport, front, width, target, query, editing]);
  const current = useRef(path);
  current.current = path;
  useEffect(() => {
    current.current = path;
    return () => {
      current.current = '';
    };
  }, [path]);
  useEffect(() => {
    let live = true;
    setLoading(true);
    setLoadError('');
    void (async () => {
      if (branch) await retryAnnotationDictations(path, branch);
      return request('annotations', { projectPath: path });
    })()
      .then((v) => {
        if (live) setItems(v);
      })
      .catch((e) => {
        if (live) setLoadError(String(e));
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [path, branch, retry]);
  function received(value: Annotation) {
    if (current.current === path) {
      setItems((old) => [...old.filter((a) => a.id !== value.id), value]);
      onChange?.();
    }
  }
  async function reattach(a: Annotation, passage: AnnotationTarget, destination: boolean) {
    if (!branch || submitting.current || editing) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const selection = await confirmedAnchor(w, passage);
      if (current.current !== path) return;
      const updated = await request('passageAnnotation', {
        id: a.id,
        projectPath: path,
        branch,
        action: { kind: 'reattach', selection, destination, revision: a.revision },
      });
      if (current.current !== path) return;
      received(updated);
      if (passage === target) w.setAnnotationTarget((value) => (value === passage ? null : value));
      returnTo.current = updated.id;
    } catch (e) {
      setError(String(e));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  async function save(value?: Annotation, edit = false) {
    if (submitting.current || loading || (editing && !edit)) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      if (value) {
        const draft = drafts.get(value.id);
        if (draft?.kind === 'edit' && value.revision !== draft.revision)
          throw new Error(
            t('Cette annotation a changé. Copiez votre brouillon avant de le fermer.'),
          );
        const updated = await request('updateAnnotation', {
          projectPath: path,
          id: value.id,
          revision: value.revision,
          note: edit && draft ? draft.note : value.note,
          branch,
          done: edit ? value.done : !value.done,
        });
        if (edit && drafts.get(value.id) === draft) drafts.delete(value.id);
        if (current.current === path) {
          setItems((items) => items.map((i) => (i.id === updated.id ? updated : i)));
          returnTo.current = updated.id;
          setEditing(null);
          onChange?.();
        }
      } else if (target) {
        const draft = drafts.get(key);
        await w.doc.flush();
        const section = w.doc.ref.current?.sections.find((s) => s.id === target.section);
        if (
          current.current !== path ||
          w.doc.ref.current?.path !== path ||
          w.doc.ref.current.activeBranch !== w.p?.activeBranch ||
          section?.text !== target.original ||
          section.text.slice(target.from, target.to) !== target.text
        )
          throw new Error(t('Le passage a changé. Sélectionnez-le à nouveau pour l’annoter.'));
        const added = await request('addAnnotation', {
          projectPath: path,
          section: target.section,
          revision: section.revision,
          from: target.from,
          to: target.to,
          note,
          requestId: draft?.kind === 'new' ? draft.target.requestId : target.requestId,
          document: target.document,
          branch: target.branch ?? branch,
        });
        if (drafts.get(key) === draft) drafts.delete(key);
        if (current.current === path) {
          setItems((items) => [...items.filter((item) => item.id !== added.id), added]);
          setQuery('');
          returnTo.current = added.id;
          w.setAnnotationTarget((currentTarget) =>
            currentTarget === target ? null : currentTarget,
          );
          onChange?.();
        }
      }
    } catch (e) {
      setError(String(e));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return (
    <aside
      ref={pane}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || event.keyCode === 229 || event.defaultPrevented)
          return;
        if (
          event.key === 'Enter' &&
          (event.ctrlKey || event.metaKey) &&
          event.target instanceof HTMLTextAreaElement &&
          event.target.form
        ) {
          event.preventDefault();
          event.stopPropagation();
          const submit =
            event.target.form.querySelector<HTMLButtonElement>('button.primary:enabled');
          submit?.click();
          return;
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          if (!busy) {
            if (editing) cancelEdit();
            else if (replacement) setReplacement(null);
            else closePanel();
          }
        }
      }}
      aria-label={t('Annotations du manuscrit')}
      className="annotation-margin"
      style={{ left, width }}
    >
      <header>
        <h2>{t('Annotations')}</h2>
        {!loading && !loadError && (
          <span className="annotation-total" role="status">
            {filtered.length} / {items.length}
          </span>
        )}
        <button
          ref={closeButton}
          className="icon-button"
          aria-label={t('Fermer les annotations')}
          disabled={busy}
          onClick={closePanel}
        >
          <X size={15} />
        </button>
      </header>
      {branch && (
        <PassageAnnotationActions
          workspace={w}
          branch={branch}
          recorder={recorder}
          onSaved={received}
          onError={(e) => {
            if (current.current === path) setError(String(e));
          }}
        />
      )}
      {[...drafts].map(
        ([id, draft]) =>
          draft.kind === 'new' &&
          key !== id && (
            <button
              key={id}
              className="annotation-draft"
              disabled={busy || !!editing}
              onClick={() => {
                setQuery('');
                setError('');
                w.setAnnotationTarget(draft.target);
              }}
            >
              <strong>{t('Reprendre le brouillon')}</strong>
              <span>{draft.target.text.slice(0, 90)}</span>
              <small>{draft.note.slice(0, 90)}</small>
            </button>
          ),
      )}
      {target && (
        <form
          key={key}
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <blockquote>{target.text.slice(0, 200)}</blockquote>
          {target.document && (
            <p>
              {target.document.path} · {target.document.page} ·{' '}
              {target.document.quote || t('Zone sélectionnée')}
            </p>
          )}
          <label>
            {t('À vérifier ou à faire')}
            <textarea
              autoFocus
              readOnly={busy}
              maxLength={20000}
              value={note}
              onChange={(e) =>
                changeDraft(
                  key,
                  e.target.value ? { kind: 'new', target, note: e.target.value } : undefined,
                )
              }
            />
          </label>
          <button
            className="primary"
            aria-keyshortcuts="Meta+Enter Control+Enter"
            disabled={busy || loading || !!editing || !note.trim()}
          >
            {t('Ajouter l’annotation')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              changeDraft(key);
              w.setAnnotationTarget(null);
              setError('');
              closeButton.current?.focus();
            }}
          >
            {t('Annuler')}
          </button>
        </form>
      )}
      {error && (
        <p
          role="alert"
          className="error-text"
          ref={(node) => node?.scrollIntoView?.({ block: 'nearest' })}
        >
          {localizeMessage(error)}
        </p>
      )}
      {loading && (
        <p className="hint" role="status">
          {t('Chargement…')}
        </p>
      )}
      {loadError && (
        <div role="alert">
          {localizeMessage(loadError)}{' '}
          <button
            onClick={() => {
              setRetry((v) => v + 1);
            }}
          >
            {t('Réessayer')}
          </button>
        </div>
      )}
      {(items.length > 0 || query) && (
        <CatalogSearch
          label={t('Rechercher une annotation')}
          value={query}
          onChange={setQuery}
          disabled={busy || !!editing}
          onResult={(activate) => {
            const first = pane.current?.querySelector<HTMLButtonElement>('article button:enabled');
            first?.focus();
            if (activate && first?.matches('.annotation-quote, .annotation-tab')) first.click();
          }}
        />
      )}
      <label className="annotation-filter">
        <input
          ref={filter}
          disabled={busy || !!editing}
          type="checkbox"
          checked={resolved}
          onChange={(e) => setResolved(e.target.checked)}
        />
        {t('Afficher les annotations résolues')}
      </label>
      {!loading && !loadError && (!target || query.trim()) && !filtered.length && (
        <p className="hint">
          {query.trim()
            ? t('Aucun résultat')
            : items.length
              ? t('Tout est résolu.')
              : t('Sélectionnez un passage puis choisissez Annoter.')}
        </p>
      )}
      {groups.map((group) => {
        const anchor = group.length > 1 ? inspectAnchor(group[0], w.p!.sections).match : null;
        return (
          <section
            data-stack-anchor={anchor?.section}
            data-stack-offset={anchor?.from}
            className={group.length > 1 ? 'annotation-stack' : 'annotation-single'}
            key={group[0].id}
          >
            {group.map((a) => {
              const stacked = group.length > 1;
              const expanded = !stacked || front === a.id;
              const draft = drafts.get(a.id);
              const stale = draft?.kind === 'edit' && draft.revision !== a.revision;
              const editNote = draft?.note ?? a.note;
              return (
                <article
                  key={a.id}
                  data-note={a.id}
                  data-expanded={expanded}
                  data-resolved={a.done}
                >
                  {stacked && (
                    <button
                      className="annotation-tab"
                      disabled={busy || !!editing}
                      aria-expanded={expanded}
                      onClick={() => setFront(expanded ? null : a.id)}
                    >
                      {draft && t('Brouillon') + ' · '}
                      {a.note.split('\n')[0] || a.quote}
                    </button>
                  )}
                  {expanded && (
                    <>
                      {([a, ...(a.peer ? [a.peer] : [])] as PassageAnchor[]).map((end, i) => {
                        const {
                          match: anchor,
                          ambiguous,
                          candidate,
                        } = inspectAnchor(end, w.p!.sections);
                        const passage = target ?? candidate;
                        return (
                          <div key={i}>
                            <button
                              className="annotation-quote"
                              disabled={!anchor}
                              onClick={() =>
                                anchor &&
                                w.locateSourceMatch(
                                  {
                                    section: anchor.section,
                                    from: anchor.from,
                                  },
                                  end.quote,
                                )
                              }
                            >
                              {a.peer && (i === 0 ? t('Origine') : t('Destination'))}{' '}
                              {end.quote.slice(0, 110)}
                            </button>
                            {!anchor && (
                              <div className="annotation-recovery">
                                <small>
                                  {ambiguous
                                    ? t('Passage ambigu')
                                    : candidate
                                      ? t('Extrait retrouvé au même endroit. Le contexte a changé.')
                                      : t('Passage modifié ou introuvable')}
                                </small>
                                {branch &&
                                  (passage ? (
                                    <button
                                      disabled={busy || !!editing || !!draft}
                                      onClick={() => void reattach(a, passage, i === 1)}
                                    >
                                      {target
                                        ? t('Rattacher à cette sélection')
                                        : t('Rattacher à cet extrait')}
                                    </button>
                                  ) : (
                                    <small>
                                      {t(
                                        'Sélectionnez le passage dans le manuscrit, puis choisissez Annoter.',
                                      )}
                                    </small>
                                  ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                      {a.document && (
                        <div>
                          <button
                            onClick={async () => {
                              try {
                                const valid = w.beginReaderRequest();
                                const source = await request('source', {
                                  id: a.document!.sourceId,
                                });
                                if (!valid() || current.current !== path) return;
                                if (source.fingerprint !== a.document!.fingerprint)
                                  throw new Error(
                                    t('Source modifiée. Vérifiez le lien documentaire.'),
                                  );
                                onDocument(source, a, false);
                              } catch (e) {
                                setError(String(e));
                                setReplacement(a.id);
                              }
                            }}
                          >
                            {t('Retrouver la source')} · {a.document.path} · {a.document.page}
                          </button>
                          {a.document.quote && <blockquote>{a.document.quote}</blockquote>}
                          <button
                            aria-expanded={replacement === a.id}
                            onClick={() => setReplacement(replacement === a.id ? null : a.id)}
                          >
                            {t('Rattacher à une source')}
                          </button>
                          {replacement === a.id && (
                            <SourceBrowser
                              onManage={onManage}
                              onRead={(s) => {
                                if (s.kind === 'PDF' || s.kind === 'Image') onDocument(s, a, true);
                                else setError(t('Choisissez un PDF ou une image.'));
                              }}
                            />
                          )}
                        </div>
                      )}
                      {editing === a.id ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void save(a, true);
                          }}
                        >
                          <label>
                            {t('Annotation')}
                            <textarea
                              autoFocus
                              readOnly={busy || stale}
                              value={editNote}
                              maxLength={20000}
                              onChange={(e) =>
                                changeDraft(
                                  a.id,
                                  e.target.value === a.note
                                    ? undefined
                                    : { kind: 'edit', revision: a.revision, note: e.target.value },
                                )
                              }
                            />
                          </label>
                          {stale && (
                            <p role="alert">
                              {t(
                                'Cette annotation a changé. Copiez votre brouillon avant de le fermer.',
                              )}
                            </p>
                          )}
                          <button
                            className="primary"
                            aria-keyshortcuts="Meta+Enter Control+Enter"
                            disabled={busy || stale || (!a.peer && !editNote.trim())}
                          >
                            {t('Enregistrer')}
                          </button>
                          <button type="button" disabled={busy} onClick={() => cancelEdit(true)}>
                            {t('Annuler')}
                          </button>
                        </form>
                      ) : (
                        <>
                          <p className="annotation-body">{a.note}</p>
                          <button
                            className="annotation-edit"
                            disabled={busy || !!editing}
                            onClick={() => {
                              setError('');
                              setEditing(a.id);
                            }}
                          >
                            <Pencil size={13} aria-hidden="true" />
                            {t(draft ? 'Reprendre le brouillon' : 'Modifier')}
                          </button>
                        </>
                      )}
                      <button
                        className="annotation-resolve"
                        disabled={busy || !!editing || !!draft}
                        onClick={() => void save(a)}
                      >
                        {a.done ? (
                          <RotateCcw size={14} aria-hidden="true" />
                        ) : (
                          <CheckCircle2 size={14} aria-hidden="true" />
                        )}
                        {a.done ? t('Rouvrir') : t('Marquer comme résolu')}
                      </button>
                    </>
                  )}
                </article>
              );
            })}
          </section>
        );
      })}
    </aside>
  );
}
