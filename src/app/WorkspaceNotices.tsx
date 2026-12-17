import { ExternalConflict } from '../project/ExternalConflict';
import { localizeMessage, t, useLocale } from '../i18n';
import { Presence } from '../components/Presence';
import type { Workspace } from './useWorkspace';
import { request } from '../platform/client';
import { X } from 'lucide-react';
export function WorkspaceNotices({ workspace }: { workspace: Workspace; embedded?: boolean }) {
  useLocale();
  const { recovery, setRecovery, setSurface, error, setError, doc, fail, exportJob, surface } =
    workspace;
  const conflict = error.startsWith('EXTERNAL:')
    ? error.slice('EXTERNAL:'.length)
    : !error ? doc.project?.conflicts?.[0] : undefined;
  return (
    <>
      {doc.versionStatus === 'error' && doc.status === 'saved' && (
        <div className="path-notice-detail path-notice-error" role="alert">
          <span>{t('Texte enregistré · Réessayer la version automatique')}</span>
          <button onClick={() => void doc.checkpoint().catch(fail)}>{t('Réessayer')}</button>
        </div>
      )}
      {workspace.progress && (
        <div className="path-notice-detail" role="status">
          <span>
            {t('Préparation des sources · {0} / {1}', {
              0: workspace.progress.done,
              1: workspace.progress.total,
            })}
          </span>
          <progress max={workspace.progress.total} value={workspace.progress.done} />
          <button onClick={() => void request('cancelIndex').catch(fail)}>{t('Suspendre')}</button>
        </div>
      )}
      <Presence kind="notice">
        {surface !== 'export' && exportJob.state !== 'ready' && (
          <div className={'path-notice-detail'} role="status">
            <span>
              {exportJob.state === 'working'
                ? t('Export en cours…')
                : exportJob.state === 'done'
                  ? t('Votre manuscrit est prêt.')
                  : t('L’export n’a pas abouti.')}
            </span>
            <button onClick={() => setSurface('export')}>{t('Voir l’export')}</button>
            {exportJob.state !== 'working' && (
              <button onClick={exportJob.reset}>{t('Fermer')}</button>
            )}
          </div>
        )}
      </Presence>
      <Presence kind="notice">
        {recovery && (
          <div className={'path-notice-detail'}>
            <span>{t('Votre texte a été récupéré.')}</span>
            <button onClick={() => setRecovery(false)}>{t('Reprendre l’écriture')}</button>
            <button
              onClick={() => {
                setRecovery(false);
                setSurface('history');
              }}
            >
              {t('Voir les versions')}
            </button>
          </div>
        )}
      </Presence>
      <Presence kind="notice">
        {(error || conflict) && (
          <div className="path-notice-detail path-notice-error" role={error ? 'alert' : undefined}>
            {conflict ? (
              <ExternalConflict
                key={JSON.stringify([doc.project?.path, doc.project?.activeBranch, conflict])}
                id={conflict}
                doc={doc}
                onResolved={(next) => setError((message) =>
                  message === 'EXTERNAL:' + conflict ? (next ? 'EXTERNAL:' + next : '') : message,
                )}
              />
            ) : (
              <span>{localizeMessage(error)}</span>
            )}
            {!conflict && doc.status === 'error' ? (
              <button
                onClick={() => {
                  setError('');
                  void doc.flush().catch(fail);
                }}
              >
                {t('Réessayer')}
              </button>
            ) : null}
            {error && <button
              className="icon-button"
              aria-label={t('Fermer le message')}
              onClick={() => setError('')}
            >
              <X size={14} />
            </button>}
          </div>
        )}
      </Presence>
    </>
  );
}
