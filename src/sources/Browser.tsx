import { localizeMessage, t, useLocale } from '../i18n';
import { useEffect, useState } from 'react';
import { ChevronRight, FolderCog } from 'lucide-react';
import { request } from '../platform/client';
import type { Source, SourcePage, Vault } from '../contracts/sources';
const empty: SourcePage = { items: [], total: 0, kinds: [], folders: [], types: [] };
export function SourceBrowser({
  onRead,
  onManage,
  version = 0,
}: {
  onRead: (s: Source) => unknown;
  onManage: () => void;
  version?: number;
}) {
  useLocale();
  const [vault, setVault] = useState('');
  const [kind, setKind] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const [vaults, setVaults] = useState<Vault[]>([]);
  const [page, setPage] = useState<SourcePage>(empty);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    void request('vaults')
      .then((values) => {
        if (alive) setVaults(values);
      })
      .catch((e) => {
        if (alive) setError(String(e));
      });
    return () => {
      alive = false;
    };
  }, [version]);
  useEffect(() => {
    let alive = true;
    setBusy(true);
    setError('');
    void request('browseSources', {
      query: '',
      vault: vault || null,
      kind,
      folder: null,
      offset,
    })
      .then((value) => {
        if (alive) setPage(value);
      })
      .catch((e) => {
        if (alive) setError(String(e));
      })
      .finally(() => {
        if (alive) setBusy(false);
      });
    return () => {
      alive = false;
    };
  }, [vault, kind, offset, version]);
  return (
    <div className="source-browser">
      <select
        aria-label={t('Vault')}
        value={vault}
        onChange={(e) => {
          setVault(e.target.value);
          setKind(null);
          setOffset(0);
          setPage(empty);
        }}
      >
        <option value="">{t('Tous les vaults')}</option>
        {vaults.map((v) => (
          <option key={v.id} value={v.id}>
            {v.owned ? 'Vault ariane' : `${v.name} · ${t('Lecture seule')}`}
          </option>
        ))}
      </select>
      {error && <p role="alert">{localizeMessage(error)}</p>}
      {busy && (
        <p className="hint" role="status">
          {t('Ouverture…')}
        </p>
      )}
      {!busy && !error && !page.kinds.length && (
        <div className="source-browser-empty">
          <svg
            width="66"
            height="48"
            viewBox="0 0 66 48"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M14 35 9 9l34-5 1 7M51 12l6 .5L55 39H13l1-27z" />
            <path d="M21 19h13m-13 5h25m-25 5h18" opacity=".6" />
            <path
              stroke="var(--theme-accent)"
              strokeWidth="1.4"
              d="M43 12V6c0-5 6-5 6 0v12c0 3-4 3-4 0v-8M2 42h24c6 0 12-6 7-6s-6 11 5 8 13-4 25-2"
            />
          </svg>
          <h3>{t('Aucune fiche')}</h3>
          <p>
            {vault
              ? t('Ce vault ne contient aucune fiche indexée.')
              : t(
                  'Créez une fiche pour retrouver ici les personnages, les lieux et les objets de votre récit.',
                )}
          </p>
        </div>
      )}
      {(page.types ?? page.kinds.map((k) => ({ kind: k, count: 0 }))).map((type) => (
        <section className="entity-type" key={type.kind}>
          <button
            className="entity-type-heading"
            aria-expanded={kind === type.kind}
            onClick={() => {
              setKind(kind === type.kind ? null : type.kind);
              setOffset(0);
            }}
          >
            <ChevronRight size={13} />
            <span>{t(type.kind) || t('Sans type')}</span>
            <small>{type.count || ''}</small>
          </button>
          {kind === type.kind && !busy && !error && (
            <div className="entity-type-items">
              {page.items.map((s) => (
                <button
                  className="entity-source"
                  key={s.id}
                  onClick={() => onRead(s)}
                  title={s.path}
                >
                  <span>{s.title}</span>
                  {!vault && (
                    <small>
                      {vaults.find((v) => v.id === s.vaultId)?.owned
                        ? 'Vault ariane'
                        : vaults.find((v) => v.id === s.vaultId)?.name}
                    </small>
                  )}
                </button>
              ))}
              {page.total > 50 && (
                <div className="library-pagination">
                  <button disabled={!offset} onClick={() => setOffset((v) => Math.max(0, v - 50))}>
                    {t('Précédent')}
                  </button>
                  <span>
                    {Math.floor(offset / 50) + 1} / {Math.ceil(page.total / 50)}
                  </span>
                  <button
                    disabled={offset + 50 >= page.total}
                    onClick={() => setOffset((v) => v + 50)}
                  >
                    {t('Suivant')}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      ))}
      <button className="library-manage" onClick={onManage}>
        <FolderCog size={15} aria-hidden="true" />
        {t('Gérer les vaults…')}
      </button>
    </div>
  );
}
