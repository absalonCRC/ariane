import { useRef, useState } from 'react';
import { Plus, RotateCcw } from 'lucide-react';
import { CatalogSearch } from '../components/CatalogSearch';
import { navigateOptions } from '../components/buttonNavigation';
import type { EntityBatch } from '../contracts/entities';
import type { EntityIdentity } from '../contracts/entityIdentity';
import { labelSearch } from '../editor/normalizedSearch';
import { t, useLocale } from '../i18n';
import { normalizeName } from '../search/query';
import type { EntityDrafts } from './drafts';
import type { EntityManagerController } from './useEntityManager';

export function EntityCatalogPanel({
  identities,
  manager,
  batches,
  drafts,
  current,
  edit,
  create,
}: {
  identities: EntityIdentity[];
  manager: EntityManagerController;
  batches: ReadonlyMap<string, EntityBatch>;
  drafts: EntityDrafts;
  current?: string;
  edit: (entity: EntityIdentity) => void;
  create: () => void;
}) {
  const locale = useLocale();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const [status, setStatus] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const search = query.trim().replace(/^@/, '');
  const matches = labelSearch(search);
  const kinds = [...new Set(identities.map((entity) => entity.kind))].sort((a, b) =>
    a.localeCompare(b, locale),
  );
  const activeKind = kinds.includes(kind) ? kind : '';
  const visible = identities
    .filter(
      (e) =>
        (!activeKind || e.kind === activeKind) &&
        (!status || e.confirmed === (status === 'confirmed')) &&
        matches([
          e.title,
          e.kind,
          ...e.aliases,
          drafts.identities.get(e.id)?.aliases ?? '',
          drafts.identities.get(e.id)?.title ?? '',
        ]),
    )
    .sort((a, b) => a.title.localeCompare(b.title, locale));
  const names = new Set<string>();
  const homonyms = new Set<string>();
  for (const entity of identities) {
    const name = normalizeName(entity.title);
    if (names.has(name)) homonyms.add(name);
    names.add(name);
  }
  const linked = [...identities, ...drafts.identities.values()];
  const sources = new Set(linked.flatMap((e) => e.sourceIds));
  const detections = new Set(linked.flatMap((e) => e.detectedIds));
  const candidates = manager.sources.filter(
    (s) =>
      !status &&
      (!activeKind || s.kind === activeKind) &&
      !sources.has(s.id) &&
      matches([s.title, s.kind, ...s.aliases]),
  );
  const detected = [
    ...new Map(
      [...batches.values()].flatMap((b) =>
        b.mentions.filter((m) => m.entityId && !m.sourceId).map((m) => [m.entityId!, m] as const),
      ),
    ).values(),
  ].filter(
    (m) =>
      status !== 'confirmed' &&
      (!activeKind || m.kind === activeKind) &&
      !detections.has(m.entityId!) &&
      matches([m.title, m.kind]),
  );
  const filtered = !!(search || status || activeKind);
  const uncreated = [...drafts.identities.values()].filter(
    (d) =>
      !manager.catalog.entities.some((e) => e.id === d.id) &&
      (!activeKind || d.kind === activeKind) &&
      (!status || d.confirmed === (status === 'confirmed')) &&
      matches([d.title, d.kind, d.aliases]),
  );
  return (
    <aside aria-label={t('Entités du projet')}>
      <div className="entity-catalog-head">
        <span role="status">
          {filtered
            ? visible.length + ' / ' + identities.length
            : !identities.length
              ? t('Aucune entité')
              : t(identities.length === 1 ? '{0} entité' : '{0} entités', { 0: identities.length })}
        </span>
        <button className="entity-new" onClick={create} disabled={manager.busy}>
          <Plus size={15} aria-hidden="true" />
          {t('Créer une entité')}
        </button>
      </div>
      {(identities.length > 0 ||
        uncreated.length > 0 ||
        candidates.length > 0 ||
        detected.length > 0 ||
        query) && (
        <CatalogSearch
          label={t('Rechercher une entité')}
          value={query}
          onChange={setQuery}
          disabled={manager.busy}
          onResult={(activate) => {
            let first = list.current?.querySelector<HTMLButtonElement>('button:enabled');
            if (!first) {
              const group = list.current?.closest('aside')?.querySelector('details');
              if (!group) return;
              group.open = true;
              first = group.querySelector<HTMLButtonElement>('button:enabled');
            }
            first?.focus();
            if (activate) first?.click();
          }}
        />
      )}
      {identities.length > 0 && (
        <div className="entity-filters">
          <select
            aria-label={t('Type')}
            value={activeKind}
            disabled={manager.busy}
            onChange={(e) => setKind(e.target.value)}
          >
            <option value="">{t('Tous les types')}</option>
            {kinds.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <select
            aria-label={t('Statut')}
            value={status}
            disabled={manager.busy}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">{t('Tous les statuts')}</option>
            <option value="confirmed">{t('Confirmée')}</option>
            <option value="detected">{t('Détectée')}</option>
          </select>
        </div>
      )}
      {filtered && (
        <div className="entity-reset">
          {!visible.length && !uncreated.length && !candidates.length && !detected.length && (
            <span role="status">{t('Aucun résultat')}</span>
          )}
          <button
            onClick={() => {
              setKind('');
              setStatus('');
              setQuery('');
              list.current?.closest('aside')?.querySelector('input')?.focus();
            }}
          >
            <RotateCcw size={13} aria-hidden="true" />
            {t('Réinitialiser les filtres')}
          </button>
        </div>
      )}
      <div className="entity-list" ref={list} onKeyDown={(e) => navigateOptions(e, 1)}>
        {uncreated.map((d) => (
          <button
            key={d.id}
            disabled={manager.busy}
            aria-current={d.id === current || undefined}
            onClick={() => edit({ ...d, aliases: [] })}
          >
            <strong>{d.title.trim() || t('Nouvelle entité')}</strong>
            <small>{t('Brouillon')}</small>
          </button>
        ))}
        {visible.map((e) => {
          const draft =
            drafts.identities.has(e.id) ||
            drafts.relations.has(e.id) ||
            e.sourceIds.some((id) => drafts.cards.has(id));
          const homonym = homonyms.has(normalizeName(e.title));
          return (
            <button
              key={e.id}
              disabled={manager.busy}
              aria-current={current === e.id || undefined}
              onClick={() => edit(e)}
            >
              <strong>{e.title}</strong>
              <small>
                {e.kind} · {draft ? t('Brouillon') : t(e.confirmed ? 'Confirmée' : 'Détectée')}
                {homonym && ' · ' + (e.aliases[0] || e.id.slice(0, 8))}
              </small>
              {!!search && e.aliases.length > 0 && <small>{e.aliases.join(', ')}</small>}
            </button>
          );
        })}
      </div>
      {candidates.length > 0 && (
        <details onKeyDown={(e) => navigateOptions(e, 1)}>
          <summary>
            {t('Fiches à rattacher')} ({candidates.length})
          </summary>
          {candidates.map((s) => (
            <button
              key={s.id}
              disabled={manager.busy}
              onClick={() =>
                edit({
                  id: crypto.randomUUID(),
                  title: s.title,
                  kind: s.kind,
                  aliases: s.aliases,
                  sourceIds: [s.id],
                  detectedIds: [],
                  confirmed: false,
                })
              }
            >
              {s.title} ·{' '}
              {manager.owned.includes(s.vaultId) ? t('Fiche ariane') : t('Source externe')}
            </button>
          ))}
        </details>
      )}
      {detected.length > 0 && (
        <details onKeyDown={(e) => navigateOptions(e, 1)}>
          <summary>
            {t('Mentions détectées')} ({detected.length})
          </summary>
          {detected.map((m) => (
            <button
              key={m.entityId}
              disabled={manager.busy}
              onClick={() =>
                edit({
                  id: crypto.randomUUID(),
                  title: m.title,
                  kind: m.kind,
                  aliases: [],
                  sourceIds: [],
                  detectedIds: [m.entityId!],
                  confirmed: false,
                })
              }
            >
              {m.title}
            </button>
          ))}
        </details>
      )}
    </aside>
  );
}
