import { ArrowLeft, Check, CircleAlert, Inbox, PenLine } from 'lucide-react';
import { ArianeSymbol } from '../components/ArianeWordmark';
import { useTheme } from '../app/useTheme';
import type { InboxChange } from '../contracts/inbox';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { native, request } from '../platform/client';
import { useWindowLifecycle } from '../platform/useWindowLifecycle';
import { WindowDragRegion } from '../components/WindowDragRegion';
import { t, localizeMessage, useLocale, setLocale, savedLocale } from '../i18n';
import { ariaShortcut, shortcutLabel } from '../i18n/shortcut';
import { useCaptureDraft } from './useCaptureDraft';
import { useCapturePreferences, loadCapturePreferences } from './preferences';
import { CaptureEditor } from './CaptureEditor';
export function CaptureApp() {
  useTheme();
  useLocale();
  if (native) return <NativeCapture />;
  return (
    <main className="welcome">
      <div className="welcome-intro">
        <ArianeSymbol draw />
        <h1>{t('Capture rapide')}</h1>
        <p>{t('La capture globale est disponible dans l’application macOS.')}</p>
        <div className="welcome-actions">
          <a className="capture-return" href="./">
            <ArrowLeft size={16} aria-hidden="true" />
            {t('Accueil')}
          </a>
        </div>
      </div>
    </main>
  );
}

function CaptureStatus({ status }: { status: string }) {
  // Only delay the visual acknowledgement. Writes and errors keep their own timing.
  const [settling, setSettling] = useState(false);
  const pending = status === 'Enregistrement…';
  useEffect(() => {
    if (pending) {
      setSettling(true);
      return;
    }
    if (!settling) return;
    const timer = setTimeout(() => setSettling(false), 420);
    return () => clearTimeout(timer);
  }, [pending, settling]);
  const saved = status === 'Enregistré' && !settling;
  const label = status === 'Enregistré' && settling ? 'Enregistrement…' : status;
  return (
    <>
      {saved ? (
        <Check className="capture-saved" size={15} aria-hidden="true" />
      ) : (
        <PenLine size={15} aria-hidden="true" />
      )}
      <span data-empty={t('Capture rapide')} data-pending={t('Enregistrement…')}>
        {t(label || 'Capture rapide')}
      </span>
    </>
  );
}

function captureMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  if (message === 'database is locked' || message === 'database table is locked')
    return t('La boîte de réception est occupée. Réessayez dans un instant.');
  if (message === 'database or disk is full')
    return t('Espace insuffisant. Libérez de la place sur le disque puis réessayez.');
  return localizeMessage(error);
}

type CaptureAction = 'finish' | 'inbox' | 'hide' | 'preferences' | 'draft';
type CaptureIssue = { message: string; kind: CaptureAction };

function NativeCapture() {
  const [actionError, setActionError] = useState<CaptureIssue | null>(null),
    [visible, setVisible] = useState(false),
    [acting, setActing] = useState(false);
  const action = useRef<Promise<void> | null>(null);
  const retry = useRef<HTMLButtonElement>(null);
  const finishStage = useRef<'finish' | 'hide' | null>(null);
  const fail = useCallback((e: unknown, kind?: CaptureAction) => {
    setActionError({
      message: captureMessage(e),
      kind: kind ?? (finishStage.current ? 'finish' : 'draft'),
    });
  }, []);
  const buffer = useCaptureDraft(),
    preferences = useCapturePreferences();
  const error =
    actionError?.message ||
    (!acting && buffer.failure != null ? captureMessage(buffer.failure) : '');
  const suspended = useWindowLifecycle(async () => {
    await action.current;
    await buffer.flush();
  }, fail);
  useLayoutEffect(() => {
    if (error && visible && !suspended && !acting && document.activeElement === document.body)
      retry.current?.focus({ preventScroll: true });
  }, [error, visible, suspended, acting]);
  useEffect(() => {
    let active = true;
    const cleanups: (() => void)[] = [];
    const resetAction = () => {
      setActionError(null);
      finishStage.current = null;
    };
    const refreshPreferences = () => {
      void loadCapturePreferences().then(
        () => {
          if (active) setActionError((issue) => (issue?.kind === 'preferences' ? null : issue));
        },
        (e) => {
          // A background read must not replace a failed explicit command.
          if (active)
            setActionError((issue) => issue ?? { message: captureMessage(e), kind: 'preferences' });
        },
      );
    };
    const add = (fn: () => void) => {
      if (active) cleanups.push(fn);
      else fn();
    };
    void import('@tauri-apps/api/event')
      .then(async ({ listen }) => {
        add(
          await listen<InboxChange>('inbox-changed', (e) => {
            if (e.payload.kind === 'preferences' || e.payload.kind === 'restore')
              refreshPreferences();
          }),
        );
        add(
          await listen('inbox-restored', () => {
            resetAction();
            void buffer.reload();
          }),
        );
        add(
          await listen<string>('capture-shown', ({ payload }) => {
            buffer.setSourceSession(payload);
            if (finishStage.current === 'hide') resetAction();
            setVisible(true);
            setLocale(savedLocale());
            refreshPreferences();
          }),
        );
        add(
          await listen('app-flush-complete', () => {
            void import('@tauri-apps/api/window')
              .then(({ getCurrentWindow }) => getCurrentWindow().isVisible())
              .then((showing) => {
                if (!active) return;
                if (!showing) resetAction();
                setVisible(showing);
              })
              .catch(fail);
          }),
        );
      })
      .catch(fail);
    const blur = () => {
      if (!action.current) void buffer.saveDraft();
    };
    window.addEventListener('blur', blur);
    void import('@tauri-apps/api/window')
      .then(({ getCurrentWindow }) => getCurrentWindow().isVisible())
      .then(setVisible)
      .catch(fail);
    refreshPreferences();
    return () => {
      active = false;
      cleanups.forEach((fn) => fn());
      window.removeEventListener('blur', blur);
    };
  }, []);
  const hide = () => request('appClose', { action: 'hide-capture' });
  const run = (kind: CaptureAction) => {
    if (action.current || suspended) return;
    setActing(true);
    setActionError(null);
    const task = (async () => {
      if (kind === 'finish') {
        if (finishStage.current !== 'hide') {
          finishStage.current = 'finish';
          await buffer.finish();
          finishStage.current = 'hide';
        }
        await hide();
      } else if (kind === 'hide') {
        await hide();
      } else if (kind === 'preferences') {
        await loadCapturePreferences();
      } else if (kind === 'draft') {
        await buffer.retry();
      } else {
        await buffer.flush();
        await request('captureWindow', { action: 'inbox' });
        finishStage.current = null;
        setVisible(false);
      }
    })();
    action.current = task;
    void task
      .catch((e) => fail(e, kind))
      .finally(() => {
        action.current = null;
        setActing(false);
      });
  };
  return (
    <main className="capture-app" data-visible={visible}>
      <WindowDragRegion onError={fail} />
      <header className="capture-header">
        <span className="capture-capsule" role={error ? 'alert' : 'status'}>
          {error ? (
            <>
              <CircleAlert size={15} aria-hidden="true" />
              <span>{error}</span>
              <button
                ref={retry}
                disabled={acting || suspended}
                aria-description={
                  actionError?.kind === 'inbox' ? t('Boîte de réception') : undefined
                }
                onClick={() => run(actionError?.kind ?? 'draft')}
              >
                {t('Réessayer')}
              </button>
            </>
          ) : (
            <CaptureStatus
              status={
                buffer.awaitingDraft
                  ? 'Ouverture…'
                  : buffer.draft?.capture.revision || buffer.draft?.text
                    ? buffer.status
                    : ''
              }
            />
          )}
        </span>
        <button
          aria-label={t('Boîte de réception')}
          data-tooltip={t('Boîte de réception')}
          disabled={!buffer.draft || suspended || acting || buffer.locked}
          onClick={() => run('inbox')}
        >
          <Inbox size={15} aria-hidden="true" />
          <span>{t('Boîte de réception')}</span>
        </button>
        <button
          className="primary"
          data-tooltip={`${t('Terminer')} · ${shortcutLabel('Mod+Enter')}`}
          aria-keyshortcuts={ariaShortcut('Mod+Enter')}
          disabled={!buffer.draft || buffer.awaitingDraft || acting || suspended}
          onClick={() => run('finish')}
        >
          {t('Terminer')}
        </button>
      </header>
      {buffer.draft && (
        <CaptureEditor
          capture={buffer.draft.capture}
          preferences={preferences}
          visible={visible}
          onChange={buffer.change}
          readOnly={buffer.locked || suspended || acting || finishStage.current === 'hide'}
          onFinish={() => run('finish')}
          onHide={() => {
            if (!action.current) void hide().catch((e) => fail(e, 'hide'));
          }}
        />
      )}
    </main>
  );
}
