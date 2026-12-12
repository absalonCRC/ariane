import { ArrowLeft, Check, CircleAlert, Inbox, PenLine } from 'lucide-react';
import { ArianeSymbol } from '../components/ArianeWordmark';
import { useTheme } from '../app/useTheme';
import type { InboxChange } from '../contracts/inbox';
import { useCallback, useEffect, useRef, useState } from 'react';
import { native, request } from '../platform/client';
import { useWindowLifecycle } from '../platform/useWindowLifecycle';
import { WindowDragRegion } from '../components/WindowDragRegion';
import { t, localizeMessage, useLocale, setLocale, savedLocale } from '../i18n';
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

function NativeCapture() {
  const [error, setError] = useState(''),
    [visible, setVisible] = useState(false),
    [acting, setActing] = useState(false);
  const action = useRef<Promise<void> | null>(null);
  const finishStage = useRef<'finish' | 'hide' | null>(null);
  const fail = useCallback((e: unknown) => setError(localizeMessage(e)), []);
  const buffer = useCaptureDraft(fail),
    preferences = useCapturePreferences();
  const suspended = useWindowLifecycle(async () => {
    await action.current;
    await buffer.flush();
  }, fail);
  useEffect(() => {
    let active = true;
    const cleanups: (() => void)[] = [];
    const add = (fn: () => void) => {
      if (active) cleanups.push(fn);
      else fn();
    };
    void import('@tauri-apps/api/event')
      .then(async ({ listen }) => {
        add(
          await listen<InboxChange>('inbox-changed', (e) => {
            if (e.payload.kind === 'preferences' || e.payload.kind === 'restore')
              void loadCapturePreferences().catch(fail);
          }),
        );
        add(
          await listen('inbox-restored', () => {
            void buffer.reload().catch(fail);
          }),
        );
        add(
          await listen<string>('capture-shown', ({ payload }) => {
            buffer.setSourceSession(payload);
            if (finishStage.current === 'hide') finishStage.current = null;
            setVisible(true);
            setLocale(savedLocale());
            void loadCapturePreferences().catch(fail);
          }),
        );
        add(
          await listen('app-flush-complete', () => {
            void import('@tauri-apps/api/window')
              .then(({ getCurrentWindow }) => getCurrentWindow().isVisible())
              .then((showing) => {
                if (!showing && finishStage.current === 'hide') finishStage.current = null;
                setVisible(showing);
              })
              .catch(fail);
          }),
        );
      })
      .catch(fail);
    const blur = () => {
      if (!action.current) void buffer.flush().catch(fail);
    };
    window.addEventListener('blur', blur);
    void import('@tauri-apps/api/window')
      .then(({ getCurrentWindow }) => getCurrentWindow().isVisible())
      .then(setVisible)
      .catch(fail);
    void loadCapturePreferences().catch(fail);
    return () => {
      active = false;
      cleanups.forEach((fn) => fn());
      window.removeEventListener('blur', blur);
    };
  }, []);
  const hide = () => request('appClose', { action: 'hide-capture' });
  const run = (kind: 'finish' | 'inbox' | 'flush') => {
    if (action.current || suspended) return;
    setActing(true);
    setError('');
    const task = (async () => {
      if (kind === 'finish') {
        if (finishStage.current !== 'hide') {
          finishStage.current = 'finish';
          await buffer.finish();
          finishStage.current = 'hide';
        }
        await hide();
      } else {
        await buffer.flush();
        if (kind === 'inbox') {
          await request('captureWindow', { action: 'inbox' });
          finishStage.current = null;
          setVisible(false);
        }
      }
    })();
    action.current = task;
    void task.catch(fail).finally(() => {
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
                disabled={acting || suspended}
                onClick={() => run(finishStage.current ? 'finish' : 'flush')}
              >
                {t('Réessayer')}
              </button>
            </>
          ) : (
            <>
              {buffer.status === 'Enregistré' ? (
                <Check size={15} aria-hidden="true" />
              ) : (
                <PenLine size={15} aria-hidden="true" />
              )}
              {t(buffer.status || 'Capture rapide')}
            </>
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
          disabled={!buffer.draft || acting || suspended}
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
            if (!action.current) void hide().catch(fail);
          }}
        />
      )}
    </main>
  );
}
