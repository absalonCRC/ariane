import { useMemo, useState } from 'react';
import { ArrowUpRight, BookOpen, Check, ChevronDown } from 'lucide-react';
import { EntityCatalogPanel } from './EntityCatalogPanel';
import {
  identityDraft,
  useEntityDrafts,
  type CardDraft,
  type EntityDraft,
  type EntityDrafts,
} from './drafts';
import type { Project } from '../contracts/project';
import type { EntityBatch } from '../contracts/entities';
import type { EntityIdentity, EntityMergePreview } from '../contracts/entityIdentity';
import { WorkspaceScreen, useWorkspaceDetail } from '../components/WorkspaceScreen';
import { request, native } from '../platform/client';
import { t, localizeMessage, useLocale } from '../i18n';
import type { EntityManagerController } from './useEntityManager';
import { currentEntityBatches, identityOccurrences } from './occurrences';
import { EntityRelations } from './EntityRelations';

export function EntityManager({
  project,
  drafts: shared,
  manager,
  batches,
  onClose,
  onError,
  onPassage,
  onSource,
  onChanged,
}: {
  project: Project;
  drafts?: EntityDrafts;
  manager: EntityManagerController;
  batches: EntityBatch[];
  onClose: () => void;
  onError: (e: unknown) => void;
  onPassage: (section: string, node: string | null, quote: string, from?: number) => void;
  onSource: (id: string) => void;
  onChanged: () => void;
}) {
  useLocale();
  const local = useEntityDrafts(project, 0);
  const drafts = shared ?? local;
  const [draft, setDraft] = useState<EntityDraft | null>(() => {
    const identity = [...drafts.identities.values()].at(-1);
    if (identity) return identity;
    const pending = manager.catalog.entities.find(
      (e) =>
        !e.redirect &&
        (drafts.relations.has(e.id) || e.sourceIds.some((id) => drafts.cards.has(id))),
    );
    return pending ? identityDraft(pending) : null;
  });
  const [limit, setLimit] = useState(8);
  const [saved, setSaved] = useState(false);
  const [target, setTarget] = useState('');
  const [preview, setPreview] = useState<EntityMergePreview | null>(null);
  const [card, setCard] = useState<CardDraft | null>(
    () => draft?.sourceIds.map((id) => drafts.cards.get(id)).find(Boolean) ?? null,
  );
  const [relation, setRelation] = useState(() =>
    draft ? drafts.relations.get(draft.id) : undefined,
  );
  const identities = manager.catalog.entities.filter((e) => !e.redirect);
  const selected = draft && identities.find((e) => e.id === draft.id);
  const dirty = !!draft && (drafts.identities.has(draft.id) || !selected);
  const hasDraft = (id: string) =>
    drafts.identities.has(id) ||
    drafts.relations.has(id) ||
    manager.catalog.entities.find((e) => e.id === id)?.sourceIds.some((s) => drafts.cards.has(s));
  const pendingMerge =
    dirty || !!relation || hasDraft(target) || (!!selected && hasDraft(selected.id));
  const detail = useWorkspaceDetail<HTMLDivElement>(draft?.id);
  const merges = manager.merges.filter((merge) => !merge.undone);
  const live = useMemo(
    () => currentEntityBatches(project, [...batches, ...manager.batches]),
    [project, project.sections, batches, manager.batches],
  );
  const hits = useMemo(
    () =>
      selected
        ? identityOccurrences(project, manager.catalog, selected, live, manager.sources)
        : [],
    [selected, project, project.sections, manager.catalog, live, manager.sources],
  );
  const change = (value: EntityDraft) => {
    drafts.identities.delete(value.id);
    if (
      !selected ||
      value.title !== selected.title ||
      value.kind !== selected.kind ||
      value.confirmed !== selected.confirmed ||
      value.aliases !== selected.aliases.join(', ')
    )
      drafts.identities.set(value.id, value);
    setSaved(false);
    setDraft(value);
  };
  const edit = (entity: EntityIdentity) => {
    setDraft(drafts.identities.get(entity.id) ?? identityDraft(entity));
    setSaved(false);
    setLimit(8);
    setTarget('');
    setPreview(null);
    setRelation(drafts.relations.get(entity.id));
    setCard(entity.sourceIds.map((id) => drafts.cards.get(id)).find(Boolean) ?? null);
  };
  const updateCard = (next: CardDraft | null) => {
    if (next) drafts.cards.set(next.id, next);
    else if (card) drafts.cards.delete(card.id);
    setCard(next);
  };
  const cancel = () => {
    if (!draft || manager.busy) return;
    drafts.identities.delete(draft.id);
    setSaved(false);
    setDraft(selected ? identityDraft(selected) : null);
    if (!selected)
      detail.current?.parentElement?.querySelector<HTMLButtonElement>('.entity-new')?.focus();
  };
  const create = () =>
    edit({
      id: crypto.randomUUID(),
      title: '',
      kind: 'Personne',
      aliases: [],
      sourceIds: [],
      detectedIds: [],
      confirmed: true,
    });
  return (
    <WorkspaceScreen
      busy={manager.busy}
      title={t('Entités')}
      subtitle={project.name}
      onClose={() => {
        if (!manager.busy) onClose();
      }}
      onError={onError}
      className="entity-manager"
    >
      <div className="entity-workspace">
        <EntityCatalogPanel
          identities={identities}
          manager={manager}
          batches={live}
          drafts={drafts}
          current={draft?.id}
          edit={edit}
          create={create}
        />
        <div ref={detail} className="entity-detail">
          {manager.error && (
            <p role="alert">
              {localizeMessage(manager.error)}{' '}
              <button onClick={() => void manager.refresh()}>{t('Actualiser')}</button>
            </p>
          )}
          {draft ? (
            <>
              <form
                className="entity-identity"
                key={draft.id}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing || e.keyCode === 229 || manager.busy) return;
                  if (e.key === 'Escape' && dirty) {
                    e.preventDefault();
                    e.stopPropagation();
                    cancel();
                  }
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    e.currentTarget.requestSubmit();
                  }
                }}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!dirty || manager.busy || !draft.title.trim() || !draft.kind.trim()) return;
                  const aliases = draft.aliases
                    .split(',')
                    .map((name) => name.trim())
                    .filter(Boolean);
                  const entity = {
                    ...(selected ?? draft),
                    title: draft.title.trim(),
                    kind: draft.kind.trim(),
                    confirmed: draft.confirmed,
                    aliases,
                  };
                  void manager
                    .apply({ action: 'save', entity })
                    .then(() => {
                      drafts.identities.delete(entity.id);
                      setDraft(identityDraft(entity));
                      setSaved(true);
                      onChanged();
                    })
                    .catch(() => {});
                }}
              >
                <h2>{draft.title || t('Créer une entité')}</h2>
                <label>
                  {t('Nom')}
                  <input
                    required
                    autoFocus={!selected}
                    value={draft.title}
                    readOnly={manager.busy}
                    onChange={(e) => change({ ...draft, title: e.target.value })}
                  />
                </label>
                <label>
                  {t('Type')}
                  <input
                    required
                    value={draft.kind}
                    readOnly={manager.busy}
                    onChange={(e) => change({ ...draft, kind: e.target.value })}
                  />
                </label>
                <label>
                  {t('Alias')}
                  <input
                    placeholder={t('Séparez les alias par des virgules')}
                    value={draft.aliases}
                    readOnly={manager.busy}
                    onChange={(e) => change({ ...draft, aliases: e.target.value })}
                  />
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={draft.confirmed}
                    disabled={manager.busy}
                    onChange={(e) => change({ ...draft, confirmed: e.target.checked })}
                  />
                  {t('Identité confirmée')}
                </label>
                <div className="entity-save">
                  <span role="status">
                    {saved ? (
                      <>
                        <Check size={14} aria-hidden="true" />
                        {t('Enregistré')}
                      </>
                    ) : drafts.identities.has(draft.id) ? (
                      t('Modifications non enregistrées')
                    ) : null}
                  </span>
                  {dirty && (
                    <button type="button" disabled={manager.busy} onClick={cancel}>
                      {t('Annuler')}
                    </button>
                  )}
                  <button
                    className="primary"
                    aria-keyshortcuts="Meta+Enter Control+Enter"
                    disabled={!dirty || manager.busy || !draft.title.trim() || !draft.kind.trim()}
                  >
                    {t('Enregistrer')}
                  </button>
                </div>
              </form>
              {selected && (
                <>
                  <h2>
                    {t('Occurrences')} <small>{hits.length}</small>
                  </h2>
                  {!hits.length && (
                    <p className="hint">{t('Aucune occurrence dans les textes actuels.')}</p>
                  )}
                  <div className="entity-hits">
                    {hits.slice(0, limit).map((h) => (
                      <div key={h.key}>
                        <button
                          className="entity-hit"
                          disabled={manager.busy}
                          onClick={() => onPassage(h.section, h.node, h.matched, h.from)}
                        >
                          <strong>
                            {h.title || t('Sans titre')}{' '}
                            <ArrowUpRight size={14} aria-hidden="true" />
                          </strong>
                          <span>
                            {h.excerpt.slice(0, h.excerptOffset)}
                            <mark>{h.kind === 'reference' ? t('Référence') : h.matched}</mark>
                            {h.excerpt.slice(
                              h.excerptOffset + h.matched.replace(/\s+/g, ' ').length,
                            )}
                          </span>
                        </button>
                        {h.ambiguous && (
                          <>
                            <small>{t('Homonyme à résoudre')}</small>
                            {native && selected.sourceIds.length === 1 && (
                              <button
                                disabled={manager.busy}
                                onClick={() =>
                                  void manager
                                    .run(() =>
                                      request('resolveDetectedEntity', {
                                        projectPath: project.path,
                                        section: h.section,
                                        revision: project.sections.find((s) => s.id === h.section)!
                                          .revision,
                                        from: h.from,
                                        to: h.to,
                                        source: selected.sourceIds[0],
                                      }),
                                    )
                                    .then(onChanged)
                                    .catch(() => {})
                                }
                              >
                                {t('Associer cette mention')}
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    ))}
                    {hits.length > limit && (
                      <button onClick={() => setLimit((n) => n + 8)}>
                        {t('Afficher les suivantes')}
                      </button>
                    )}
                  </div>
                  <h2>
                    {t('Fiches et sources')} <small>{selected.sourceIds.length}</small>
                  </h2>
                  {selected.sourceIds.map((id) => {
                    const s = manager.sources.find((s) => s.id === id);
                    return (
                      <div key={id}>
                        {s ? (
                          <>
                            <button onClick={() => onSource(id)}>
                              {s.title} ·{' '}
                              {manager.owned.includes(s.vaultId)
                                ? t('Fiche ariane')
                                : t('Source externe')}
                            </button>
                            {manager.owned.includes(s.vaultId) && (
                              <button
                                disabled={manager.busy}
                                onClick={() =>
                                  void manager
                                    .run(() => request('source', { id: s.id }))
                                    .then((full) => {
                                      if (full?.id === id && manager.owned.includes(full.vaultId))
                                        setCard(
                                          drafts.cards.get(full.id) ?? {
                                            id: full.id,
                                            fingerprint: full.fingerprint,
                                            title: full.title,
                                            kind: full.kind,
                                            aliases: full.aliases.join(', '),
                                            body: full.text,
                                          },
                                        );
                                    })
                                    .catch(() => {})
                                }
                              >
                                {t('Modifier la fiche')}
                              </button>
                            )}
                          </>
                        ) : (
                          <p>{t('Source introuvable')}</p>
                        )}
                      </div>
                    );
                  })}
                  {manager.sources.some((s) => !selected.sourceIds.includes(s.id)) && (
                    <label>
                      {t('Rattacher une fiche existante')}
                      <select
                        value=""
                        disabled={manager.busy}
                        onChange={(e) => {
                          const id = e.target.value;
                          if (id)
                            void manager
                              .apply({
                                action: 'save',
                                entity: { ...selected, sourceIds: [...selected.sourceIds, id] },
                              })
                              .then(() => onChanged())
                              .catch(() => {});
                        }}
                      >
                        <option value="">{t('Choisir une fiche')}</option>
                        {manager.sources
                          .filter((s) => !selected.sourceIds.includes(s.id))
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.title} · {s.kind} · {s.path}
                            </option>
                          ))}
                      </select>
                    </label>
                  )}
                  {!selected.sourceIds.length && (
                    <button
                      disabled={manager.busy}
                      onClick={() =>
                        void manager
                          .run(async () => {
                            const fileTitle = manager.sources.some(
                              (s) => s.title === selected.title,
                            )
                              ? selected.title + ' — ' + selected.id.slice(0, 8)
                              : selected.title;
                            const result = await request('createVaultEntity', {
                              kind: 'note',
                              name: fileTitle,
                              description: '',
                            });
                            const all = await request('browseSources', {
                              query: fileTitle,
                              offset: 0,
                            });
                            const source = all.items.find(
                              (s) => s.path === result.path || s.title === fileTitle,
                            );
                            if (!source) throw Error('Source introuvable');
                            if (source.title !== selected.title)
                              await request('updateSourceCard', {
                                projectPath: project.path,
                                source: source.id,
                                fingerprint: source.fingerprint,
                                title: selected.title,
                                kind: selected.kind,
                                aliases: selected.aliases,
                                body: source.text,
                              });
                            await request('entityOperation', {
                              projectPath: project.path,
                              revision: manager.catalog.revision,
                              operation: {
                                action: 'save',
                                entity: { ...selected, sourceIds: [source.id] },
                              },
                            });
                            onChanged();
                          })
                          .catch(() => {})
                      }
                    >
                      {t('Créer une fiche ariane')}
                    </button>
                  )}
                  {card && selected.sourceIds.includes(card.id) && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void manager
                          .run(() =>
                            request('updateSourceCard', {
                              projectPath: project.path,
                              source: card.id,
                              fingerprint: card.fingerprint,
                              title: card.title,
                              kind: card.kind,
                              aliases: card.aliases
                                .split(',')
                                .map((a) => a.trim())
                                .filter(Boolean),
                              body: card.body,
                            }),
                          )
                          .then(() => {
                            updateCard(null);
                            onChanged();
                          })
                          .catch(() => {});
                      }}
                    >
                      <h3>{t('Modifier la fiche')}</h3>
                      <label>
                        {t('Nom')}
                        <input
                          required
                          value={card.title}
                          readOnly={manager.busy}
                          onChange={(e) => updateCard({ ...card, title: e.target.value })}
                        />
                      </label>
                      <label>
                        {t('Type')}
                        <input
                          required
                          value={card.kind}
                          readOnly={manager.busy}
                          onChange={(e) => updateCard({ ...card, kind: e.target.value })}
                        />
                      </label>
                      <label>
                        {t('Alias')}
                        <input
                          value={card.aliases}
                          readOnly={manager.busy}
                          onChange={(e) => updateCard({ ...card, aliases: e.target.value })}
                        />
                      </label>
                      <label>
                        {t('Contenu')}
                        <textarea
                          value={card.body}
                          readOnly={manager.busy}
                          onChange={(e) => updateCard({ ...card, body: e.target.value })}
                        />
                      </label>
                      <button disabled={manager.busy}>{t('Enregistrer la fiche')}</button>
                      <button
                        type="button"
                        disabled={manager.busy}
                        onClick={() => updateCard(null)}
                      >
                        {t('Annuler')}
                      </button>
                    </form>
                  )}
                  <EntityRelations
                    draft={relation}
                    onDraft={(value) => {
                      if (value) drafts.relations.set(selected.id, value);
                      else drafts.relations.delete(selected.id);
                      setRelation(value ?? undefined);
                    }}
                    key={selected.id}
                    entity={selected}
                    manager={manager}
                    onSelect={(id) => {
                      const related = identities.find((entity) => entity.id === id);
                      if (related) edit(related);
                    }}
                    onSource={onSource}
                    onPassage={onPassage}
                  />
                  {identities.length > 1 && (
                    <details className="entity-merge" key={selected.id + '-merge'}>
                      <summary>
                        <ChevronDown size={14} aria-hidden="true" />
                        {t('Fusion manuelle')}
                      </summary>
                      <select
                        aria-label={t('Identité conservée')}
                        disabled={manager.busy}
                        value={target}
                        onChange={(e) => {
                          setTarget(e.target.value);
                          setPreview(null);
                        }}
                      >
                        <option value="">{t('Choisir une entité')}</option>
                        {identities
                          .filter((e) => e.id !== selected.id)
                          .map((e) => (
                            <option key={e.id} value={e.id}>
                              {e.title} · {e.kind} · {e.id.slice(0, 8)}
                            </option>
                          ))}
                      </select>
                      <button
                        disabled={!target || manager.busy || !!pendingMerge}
                        onClick={() =>
                          void manager
                            .run(() =>
                              request('entityMergePreview', {
                                projectPath: project.path,
                                source: selected.id,
                                target,
                              }),
                            )
                            .then((v) => {
                              if (v) setPreview(v);
                            })
                            .catch(() => {})
                        }
                      >
                        {t('Prévisualiser la fusion')}
                      </button>
                      {pendingMerge && (
                        <p className="hint">
                          {t('Enregistrez ou annulez les modifications avant la fusion.')}
                        </p>
                      )}
                      {!pendingMerge &&
                        preview?.source.id === selected.id &&
                        preview.target.id === target && (
                          <div className="entity-merge-preview">
                            <p>
                              {preview.source.title} → {preview.target.title}
                            </p>
                            <p>
                              {t(
                                'Les fiches originales sont conservées. Les alias et références seront réunis.',
                              )}
                            </p>
                            <p>
                              {t('Alias')} :{' '}
                              {[
                                preview.source.title,
                                ...preview.source.aliases,
                                ...preview.target.aliases,
                              ].join(', ')}
                            </p>
                            <p>
                              {t('Relations')} : {preview.relations.length}
                            </p>
                            <p>
                              {t('Fiches et sources')} :{' '}
                              {[...preview.source.sourceIds, ...preview.target.sourceIds]
                                .map((id) => manager.sources.find((s) => s.id === id)?.title ?? id)
                                .join(', ')}
                            </p>
                            <p>
                              {t('Occurrences')} :{' '}
                              {
                                identityOccurrences(
                                  project,
                                  manager.catalog,
                                  preview.source,
                                  live,
                                  manager.sources,
                                ).length
                              }{' '}
                              →{' '}
                              {
                                identityOccurrences(
                                  project,
                                  manager.catalog,
                                  preview.target,
                                  live,
                                  manager.sources,
                                ).length
                              }
                            </p>
                            <p>
                              {t('Type conservé')} : {preview.target.kind}
                            </p>
                            <p>
                              {t('Vues concernées')} :{' '}
                              {manager.views
                                .filter((v) =>
                                  v.query.groups.some((g) =>
                                    g.some(
                                      (t) =>
                                        t.kind === 'entity' &&
                                        [preview.source.id, preview.target.id].includes(t.id),
                                    ),
                                  ),
                                )
                                .map((v) => v.name)
                                .join(', ') || '0'}
                            </p>
                            {preview.relations.map((r) => (
                              <p key={r.id}>
                                {r.name} · {t(r.status === 'confirmed' ? 'Confirmée' : 'Proposée')}
                                {r.provenance ? ' · ' + t('Sourcée') : ''}
                              </p>
                            ))}
                            <button
                              disabled={manager.busy}
                              onClick={() =>
                                void manager
                                  .apply({
                                    action: 'merge',
                                    source: preview.source.id,
                                    target: preview.target.id,
                                    token: preview.token,
                                  })
                                  .then(() => {
                                    setDraft(null);
                                    setPreview(null);
                                    onChanged();
                                  })
                                  .catch(() => {})
                              }
                            >
                              {t('Confirmer la fusion')}
                            </button>
                          </div>
                        )}
                    </details>
                  )}
                </>
              )}
            </>
          ) : (
            <div className="entity-placeholder">
              <BookOpen size={25} aria-hidden="true" strokeWidth={1.5} />
              <h2>
                {identities.length
                  ? t('Choisissez une entité')
                  : t('Personnages, lieux et autres noms')}
              </h2>
              <p>
                {identities.length
                  ? t('Retrouvez ses passages, ses relations et ses sources.')
                  : t(
                      'Regroupez un nom et ses alias pour retrouver chaque apparition dans le manuscrit.',
                    )}
              </p>
            </div>
          )}
          {merges.length > 0 && (
            <details>
              <summary>{t('Fusions précédentes')}</summary>
              {merges.map((m) => (
                <button
                  key={m.id}
                  disabled={manager.busy || hasDraft(m.target) || hasDraft(m.source)}
                  onClick={() =>
                    void manager
                      .apply({ action: 'undoMerge', id: m.id })
                      .then(() => {
                        setDraft(null);
                        onChanged();
                      })
                      .catch(() => {})
                  }
                >
                  {t('Annuler la fusion')} ·{' '}
                  {manager.catalog.entities.find((e) => e.id === m.source)?.title} →{' '}
                  {manager.catalog.entities.find((e) => e.id === m.target)?.title}
                </button>
              ))}
            </details>
          )}
        </div>
      </div>
    </WorkspaceScreen>
  );
}
