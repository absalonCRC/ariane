import type { Version } from '../contracts/history';
import { t, localeTag } from '../i18n';
import { Bookmark, ChevronRight, GitBranch, PenLine } from 'lucide-react';

export function versionDate(value: string, withSeconds = false) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString() || date.toDateString() === yesterday.toDateString()) {
    const day = date.toDateString() === today.toDateString() ? 0 : -1;
    const label = new Intl.RelativeTimeFormat(localeTag(), { numeric: 'auto' }).format(day, 'day');
    const time = new Intl.DateTimeFormat(localeTag(), { timeStyle: withSeconds ? 'medium' : 'short' });
    return label[0].toLocaleUpperCase(localeTag()) + label.slice(1) + ' · ' + time.format(date);
  }
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(localeTag(), {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: withSeconds ? '2-digit' : undefined,
      }).format(date);
}
export function historySessions(versions: Version[]) {
  const groups = new Map<string, Version[]>();
  for (const version of versions) {
    // Legacy captures have no session identity: keep their day accessible without inventing ancestry.
    const key = version.automatic
      ? `auto:${version.sessionId ?? version.created.slice(0, 10)}`
      : version.id;
    const values = groups.get(key) ?? [];
    values.push(version);
    groups.set(key, values);
  }
  return [...groups.values()];
}
export function VersionTimeline(p: {
  versions: Version[];
  scopeTitles: ReadonlyMap<string, string>;
  busy: boolean;
  onCompare: (v: Version) => void;
  onName: (v: Version) => void;
  onFork: (v: Version) => void;
}) {
  return (
    <section className="version-timeline" aria-label={t('Historique des versions')}>
      <p className="history-help">
        {t(
          'Les versions automatiques sont regroupées par séance. Nommez un état pour le conserver durablement.',
        )}
      </p>
      {!p.versions.length && <p className="history-empty">{t('Aucune version enregistrée')}</p>}
      {historySessions(p.versions).map((values) => {
        const version = values[0];
        const row = (v: Version) => {
          const title = v.automatic && v.scope && p.scopeTitles.get(v.scope);
          return (
            <div className="version-timeline-entry" key={v.id}>
              {!v.automatic && (
                <Bookmark className="version-bookmark" size={18} aria-hidden="true" />
              )}
              <button
                disabled={p.busy}
                onClick={() => p.onCompare(v)}
                className="version-timeline-title"
              >
                <span title={title ? t('Titre actuel du texte') : undefined}>
                  {title || (v.automatic ? t('Sauvegarde automatique') : v.name)}
                </span>
                <small>
                  <time dateTime={v.created}>{versionDate(v.created, v.automatic)}</time>
                  {title && ` · ${t('Sauvegarde automatique')}`}
                </small>
              </button>
              <span className="version-timeline-scope">
                {v.scope ? t('Section et ses scènes') : t('Tout le projet')}
              </span>
              {v.automatic && (
                <button disabled={p.busy} onClick={() => p.onName(v)}>
                  <PenLine size={14} aria-hidden="true" />
                  {t('Nommer cette version')}
                </button>
              )}
              {!v.scope && (
                <button disabled={p.busy} onClick={() => p.onFork(v)}>
                  <GitBranch size={14} aria-hidden="true" />
                  {t('Créer une variante depuis cet état')}
                </button>
              )}
            </div>
          );
        };
        if (!version.automatic) return row(version);
        const scopes = new Set(values.map((v) => v.scope));
        return (
          <details className="version-session" key={version.sessionId ?? version.id}>
            <summary>
              <ChevronRight size={16} aria-hidden="true" />
              <span>{t('Séance d’écriture')}</span>
              <time dateTime={version.created}>{versionDate(version.created)}</time>
              <small>
                {t('{0} état{1} · {2} texte{3}', {
                  0: values.length,
                  1: values.length > 1 ? 's' : '',
                  2: scopes.size,
                  3: scopes.size > 1 ? 's' : '',
                })}
              </small>
            </summary>
            {values.map(row)}
          </details>
        );
      })}
    </section>
  );
}
