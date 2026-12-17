import { useLayoutEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import type { EntityIdentity } from '../contracts/entityIdentity';
import type { EntityRelation } from '../contracts/entityRelations';
import type { EntityManagerController } from './useEntityManager';
import { t } from '../i18n';
export function EntityRelations({
  entity,
  draft,
  onDraft,
  manager,
  onSelect,
  onSource,
  onPassage,
}: {
  entity: EntityIdentity;
  draft?: EntityRelation;
  onDraft: (value: EntityRelation | null) => void;
  manager: EntityManagerController;
  onSelect: (id: string) => void;
  onSource: (id: string) => void;
  onPassage: (section: string, node: string | null, quote: string) => void;
}) {
  const [removing, setRemoving] = useState<string | null>(null);
  const removeTrigger = useRef<HTMLButtonElement | null>(null);
  function change(value: EntityRelation | null) {
    setRemoving(null);
    onDraft(value);
  }
  const create = useRef<HTMLButtonElement>(null);
  const modify = useRef<HTMLButtonElement | null>(null);
  const editing = useRef(false);
  useLayoutEffect(() => {
    if (!draft && editing.current) {
      (modify.current?.isConnected ? modify.current : create.current)?.focus();
      modify.current = null;
    }
    editing.current = !!draft;
  }, [!!draft]);
  const relations = manager.catalog.relations.filter(
    (r) => r.from === entity.id || r.to === entity.id,
  );
  return (
    <section className="entity-relations">
      <h2>
        {t('Relations')} <small>{relations.length}</small>
      </h2>
      {relations.map((r) => (
        <div key={r.id} className="entity-relation">
          <button
            disabled={manager.busy}
            onClick={() => onSelect(r.from === entity.id ? r.to : r.from)}
          >
            {r.from === entity.id ? '→' : '←'} {r.name} ·{' '}
            {
              manager.catalog.entities.find((e) => e.id === (r.from === entity.id ? r.to : r.from))
                ?.title
            }
          </button>
          <small>
            {t(r.status === 'confirmed' ? 'Confirmée' : 'Proposée')}
            {r.provenance ? ' · ' + t('Sourcée') : ''}
          </small>
          {r.provenance?.quote && <blockquote>{r.provenance.quote}</blockquote>}
          {r.provenance?.source && (
            <button onClick={() => onSource(r.provenance!.source!)}>
              {t('Ouvrir la provenance')}
            </button>
          )}
          {r.provenance?.section && (
            <button
              onClick={() =>
                onPassage(r.provenance!.section!, r.provenance!.node ?? null, r.provenance!.quote)
              }
            >
              {t('Ouvrir le passage')}
            </button>
          )}
          <button
            disabled={manager.busy || !!draft}
            onClick={(event) => {
              modify.current = event.currentTarget;
              change(structuredClone(r));
            }}
          >
            {t('Modifier')}
          </button>
          <button
            disabled={manager.busy || !!draft}
            aria-expanded={removing === r.id}
            onClick={(e) => {
              removeTrigger.current = e.currentTarget;
              setRemoving(removing === r.id ? null : r.id);
            }}
          >
            {t('Retirer')}
          </button>
          {removing === r.id && (
            <div
              className="entity-remove"
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || event.nativeEvent.isComposing || manager.busy) return;
                event.stopPropagation();
                event.preventDefault();
                setRemoving(null);
                removeTrigger.current?.focus();
              }}
            >
              <span>{t('Retirer la relation « {0} » ?', { 0: r.name })}</span>
              <button
                autoFocus
                disabled={manager.busy}
                onClick={() => {
                  setRemoving(null);
                  removeTrigger.current?.focus();
                }}
              >
                {t('Annuler')}
              </button>
              <button
                className="danger"
                disabled={manager.busy}
                onClick={() =>
                  void manager
                    .apply({ action: 'removeRelation', id: r.id })
                    .then(() => {
                      setRemoving(null);
                      create.current?.focus();
                    })
                    .catch(() => {})
                }
              >
                {t('Retirer la relation')}
              </button>
            </div>
          )}
        </div>
      ))}
      {!draft ? (
        <button
          ref={create}
          disabled={manager.busy}
          onClick={() =>
            change({
              id: crypto.randomUUID(),
              from: entity.id,
              to: '',
              name: '',
              status: 'confirmed',
              provenance: null,
            })
          }
        >
          <Plus size={14} aria-hidden="true" />
          {t('Ajouter une relation')}
        </button>
      ) : (
        <form
          onKeyDown={(event) => {
            if (
              event.key !== 'Escape' ||
              event.defaultPrevented ||
              event.nativeEvent.isComposing ||
              event.target instanceof HTMLSelectElement ||
              manager.busy
            )
              return;
            event.preventDefault();
            event.stopPropagation();
            change(null);
          }}
          onSubmit={(e) => {
            e.preventDefault();
            if (manager.busy || !draft.name.trim() || !draft.to) return;
            void manager
              .apply({ action: 'relation', relation: draft })
              .then(() => change(null))
              .catch(() => {});
          }}
        >
          <label>
            {t('Relation nommée')}
            <input
              readOnly={manager.busy}
              required
              autoFocus
              value={draft.name}
              onChange={(e) => change({ ...draft, name: e.target.value })}
            />
          </label>
          <label>
            {t('Destination')}
            <select
              disabled={manager.busy}
              required
              value={draft.to}
              onChange={(e) => change({ ...draft, to: e.target.value })}
            >
              <option value="">{t('Choisir une entité')}</option>
              {manager.catalog.entities
                .filter((e) => !e.redirect)
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title} · {e.kind} · {e.id.slice(0, 8)}
                  </option>
                ))}
            </select>
          </label>
          <label>
            {t('Statut')}
            <select
              disabled={manager.busy}
              value={draft.status}
              onChange={(e) =>
                change({ ...draft, status: e.target.value as 'confirmed' | 'proposed' })
              }
            >
              <option value="confirmed">{t('Confirmée')}</option>
              <option value="proposed">{t('Proposée')}</option>
            </select>
          </label>
          <label>
            {t('Provenance documentaire')}
            <select
              disabled={manager.busy}
              value={draft.provenance?.source ?? ''}
              onChange={(e) =>
                change({
                  ...draft,
                  provenance: e.target.value
                    ? {
                        ...draft.provenance,
                        source: e.target.value,
                        quote: draft.provenance?.quote ?? '',
                      }
                    : draft.provenance?.quote || draft.provenance?.section
                      ? { ...draft.provenance, source: undefined }
                      : null,
                })
              }
            >
              <option value="">{t('Sans source')}</option>
              {manager.sources.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('Citation ou contexte')}
            <textarea
              readOnly={manager.busy}
              value={draft.provenance?.quote ?? ''}
              onChange={(e) =>
                change({ ...draft, provenance: { ...draft.provenance, quote: e.target.value } })
              }
            />
          </label>
          <button className="primary" disabled={manager.busy || !draft.to || !draft.name.trim()}>
            {t('Enregistrer')}
          </button>
          <button disabled={manager.busy} type="button" onClick={() => change(null)}>
            {t('Annuler')}
          </button>
        </form>
      )}
    </section>
  );
}
