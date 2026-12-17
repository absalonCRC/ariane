import { localizeMessage, t } from '../i18n';
import { noteEventLabel } from '../notes/useNoteActivity';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useContextMenuNotice } from '../components/ContextMenu';
import { native, request } from '../platform/client';
import type { Workspace } from './useWorkspace';

type NoticeKind =
  | 'library'
  | 'error'
  | 'recovery'
  | 'vault-access'
  | 'export'
  | 'context'
  | 'note'
  | 'activity-error'
  | 'save'
  | 'version'
  | 'links'
  | 'index'
  | 'loading'
  | 'operation';
type NoticeTone = 'success' | 'info' | 'error';

export type TitleNotice = {
  id: number;
  kind: NoticeKind;
  message: string;
  tone: NoticeTone;
  libraryNotice?: Workspace['libraryNotice'];
};

const NOTICE_DURATION = 5000;

// Informational notices expire independently; errors stay until dismissed or retried.
export function useTitleNotices(workspace: Workspace, memoryPending = false) {
  const contextNotice = useContextMenuNotice();
  const [notices, setNotices] = useState<TitleNotice[]>([]);
  const serial = useRef(0);
  const startedSaving = useRef<{ path?: string; start: number } | null>(null);
  const timers = useRef(new Map<number, { timer: number | null; kind: NoticeKind }>());
  const projectPath = workspace.p?.path;
  const pendingConflict = workspace.doc.project?.conflicts?.[0];
  const previousProjectPath = useRef(projectPath);
  const previousVaultNotice = useRef<{ path: string; pending: string } | null>(null);
  const { error, recovery, libraryNotice, surface, exportJob, setLibraryNotice, setError } =
    workspace;

  const dismiss = useCallback(
    (notice: TitleNotice) => {
      const entry = timers.current.get(notice.id);
      if (entry?.timer != null) window.clearTimeout(entry.timer);
      timers.current.delete(notice.id);
      if (notice.kind === 'library') {
        setLibraryNotice((current) => (current === notice.libraryNotice ? null : current));
      }
      if (notice.kind === 'error') setError('');
      if (notice.kind === 'context') contextNotice.clear();
      setNotices((previous) => previous.filter((item) => item.id !== notice.id));
    },
    [setLibraryNotice, setError, contextNotice.clear],
  );
  const enqueue = useCallback(
    (kind: NoticeKind, message: string, tone: NoticeTone, library?: Workspace['libraryNotice']) => {
      const notice: TitleNotice = {
        id: ++serial.current,
        kind,
        message,
        tone,
        libraryNotice: library,
      };
      if (kind !== 'library') {
        for (const [id, entry] of timers.current) {
          if (entry.kind === kind) {
            if (entry.timer !== null) window.clearTimeout(entry.timer);
            timers.current.delete(id);
          }
        }
      }
      const timer =
        tone === 'error' || kind === 'vault-access'
          ? null
          : window.setTimeout(() => dismiss(notice), NOTICE_DURATION);
      timers.current.set(notice.id, { timer, kind });
      setNotices((previous) => {
        const remaining =
          kind === 'library' ? previous : previous.filter((item) => item.kind !== kind);
        return kind === 'error' ? [notice, ...remaining] : [...remaining, notice];
      });
    },
    [dismiss],
  );
  const removeKind = useCallback((kind: NoticeKind) => {
    for (const [id, entry] of timers.current) {
      if (entry.kind === kind) {
        if (entry.timer !== null) window.clearTimeout(entry.timer);
        timers.current.delete(id);
      }
    }
    setNotices((previous) => {
      const next = previous.filter((item) => item.kind !== kind);
      return next.length === previous.length ? previous : next;
    });
  }, []);

  useEffect(
    () => () => {
      for (const { timer } of timers.current.values())
        if (timer !== null) window.clearTimeout(timer);
      timers.current.clear();
    },
    [],
  );
  useEffect(() => {
    if (previousProjectPath.current === projectPath) return;
    previousProjectPath.current = projectPath;
    previousVaultNotice.current = null;
    for (const { timer } of timers.current.values()) if (timer !== null) window.clearTimeout(timer);
    timers.current.clear();
    setNotices([]);
  }, [projectPath]);

  useEffect(() => {
    if (!native || !projectPath) return;
    let active = true;
    void request('vaults')
      .then((vaults) => {
        if (!active) return;
        const pending = vaults
          .filter((vault) => vault.needsAuthorization)
          .map((vault) => vault.id)
          .sort()
          .join('\n');
        if (!pending) {
          previousVaultNotice.current = null;
          removeKind('vault-access');
          return;
        }
        if (
          previousVaultNotice.current?.path === projectPath &&
          previousVaultNotice.current.pending === pending
        )
          return;
        previousVaultNotice.current = { path: projectPath, pending };
        enqueue('vault-access', 'Autorisez les dossiers de sources externes de ce projet.', 'info');
      })
      .catch((error) => {
        if (active) workspace.fail(error);
      });
    return () => {
      active = false;
    };
  }, [projectPath, workspace.sourceVersion, workspace.fail, enqueue, removeKind]);

  useEffect(() => {
    if (libraryNotice) enqueue('library', libraryNotice.message, 'success', libraryNotice);
  }, [libraryNotice, enqueue]);

  useEffect(() => {
    if (error)
      enqueue(
        'error',
        error.startsWith('EXTERNAL:') ? 'Ce texte a été modifié ailleurs.' : error,
        'error',
      );
    else removeKind('error');
  }, [error, enqueue, removeKind]);

  useEffect(() => {
    if (recovery) enqueue('recovery', 'Votre texte a été récupéré.', 'success');
    else removeKind('recovery');
  }, [recovery, enqueue, removeKind]);

  useEffect(() => {
    if (surface === 'export' || exportJob.state === 'ready') {
      removeKind('export');
      return;
    }
    enqueue(
      'export',
      exportJob.state === 'working'
        ? 'Export en cours…'
        : exportJob.state === 'done'
          ? 'Votre manuscrit est prêt.'
          : 'L’export n’a pas abouti.',
      exportJob.state === 'error' ? 'error' : exportJob.state === 'done' ? 'success' : 'info',
    );
  }, [surface, exportJob.state, enqueue, removeKind]);

  useEffect(() => {
    if (contextNotice.message) enqueue('context', contextNotice.message, 'error');
    else removeKind('context');
  }, [contextNotice.message, enqueue, removeKind]);

  useEffect(() => {
    if (workspace.activity?.latest)
      enqueue('note', noteEventLabel(workspace.activity?.latest), 'info');
  }, [workspace.activity?.latest, enqueue]);
  useEffect(() => {
    if (workspace.activity?.error) enqueue('activity-error', workspace.activity?.error, 'error');
    else removeKind('activity-error');
  }, [workspace.activity?.error, enqueue, removeKind]);
  useEffect(() => {
    if (workspace.doc.status === 'saving') {
      startedSaving.current = { path: projectPath, start: performance.now() };
      enqueue('save', 'Enregistrement…', 'info');
      return;
    }
    const pending = startedSaving.current;
    startedSaving.current = null;
    if (
      workspace.doc.status === 'saved' &&
      pending &&
      pending.path === projectPath &&
      performance.now() - pending.start >= 800 &&
      !error
    ) {
      enqueue('save', 'Enregistré', 'success');
      const timer = window.setTimeout(() => removeKind('save'), 1250);
      return () => window.clearTimeout(timer);
    }
    if (workspace.doc.status === 'error' && !error && !pendingConflict)
      enqueue('save', 'Modifications non enregistrées', 'error');
    else removeKind('save');
    return undefined;
  }, [projectPath, workspace.doc.status, pendingConflict, error, enqueue, removeKind]);
  useEffect(() => {
    if (workspace.doc.versionStatus === 'error' && workspace.doc.status === 'saved')
      enqueue('version', 'Texte enregistré · Réessayer la version automatique', 'error');
    else removeKind('version');
  }, [workspace.doc.versionStatus, workspace.doc.status, enqueue, removeKind]);
  useEffect(() => {
    if (workspace.doc.status === 'saved' && memoryPending && !workspace.searching)
      enqueue('links', 'Actualisation des liens…', 'info');
    else removeKind('links');
  }, [memoryPending, workspace.doc.status, workspace.searching, enqueue, removeKind]);
  const progress = workspace.progress;
  useEffect(() => {
    if (progress)
      enqueue(
        'index',
        t('Préparation des sources · {0} / {1}', { 0: progress.done, 1: progress.total }),
        'info',
      );
    else removeKind('index');
  }, [progress?.done, progress?.total, enqueue, removeKind]);
  const setDialogLoading = useCallback(
    (loading: boolean) => {
      if (loading) enqueue('loading', 'Ouverture…', 'info');
      else removeKind('loading');
    },
    [enqueue, removeKind],
  );
  const notify = useCallback(
    (message: string, tone: NoticeTone = 'info') => enqueue('operation', message, tone),
    [enqueue],
  );
  const { p, doc, fail, setSurface } = workspace;
  const pathNotices = notices.map((notice) => ({
    id: notice.id,
    message: localizeMessage(notice.message),
    tone: notice.tone,
    action:
      notice.kind === 'library' &&
      notice.libraryNotice === workspace.libraryNotice &&
      notice.libraryNotice?.undo &&
      p?.canUndoStructure
        ? {
            label: t('Annuler'),
            disabled: workspace.libraryBusy,
            onClick: () => {
              dismiss(notice);
              void workspace.operate({ action: 'undo' });
            },
          }
        : notice.kind === 'version' && doc.versionStatus === 'error'
          ? { label: t('Réessayer'), onClick: () => void doc.checkpoint().catch(fail) }
          : (notice.kind === 'error' || notice.kind === 'save') &&
              !workspace.error.startsWith('EXTERNAL:') &&
              doc.status === 'error'
            ? {
                label: t('Réessayer'),
                onClick: () => {
                  dismiss(notice);
                  if (doc.status === 'error') void doc.flush().catch(fail);
                },
              }
            : notice.kind === 'index'
              ? { label: t('Suspendre'), onClick: () => void request('cancelIndex').catch(fail) }
              : notice.kind === 'export'
                ? {
                    label: t('Voir'),
                    onClick: () => {
                      dismiss(notice);
                      setSurface('export');
                    },
                  }
                : notice.kind === 'vault-access'
                  ? { label: t('Autoriser les dossiers'), onClick: () => setSurface('sources') }
                  : undefined,
    showDetails:
      (notice.kind === 'error' &&
        (workspace.error.startsWith('EXTERNAL:') || doc.status !== 'error')) ||
      notice.kind === 'recovery' ||
      notice.kind === 'index',
    onDismiss: () => dismiss(notice),
  }));
  return {
    notify,
    notices,
    pathNotices,
    dismiss,
    setDialogLoading,
    hasPending:
      !!error ||
      !!pendingConflict ||
      recovery ||
      notices.some((notice) => notice.kind === 'vault-access') ||
      workspace.doc.status === 'saving' ||
      workspace.doc.status === 'error' ||
      workspace.doc.versionStatus === 'error' ||
      !!progress ||
      memoryPending ||
      (surface !== 'export' && exportJob.state !== 'ready'),
    hasError:
      !!error ||
      !!pendingConflict ||
      workspace.doc.status === 'error' ||
      workspace.doc.versionStatus === 'error' ||
      !!workspace.activity?.error ||
      (surface !== 'export' && exportJob.state === 'error'),
  };
}
