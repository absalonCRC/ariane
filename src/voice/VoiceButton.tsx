import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { useVoiceSession, pendingKey } from './useVoiceSession';
import type { VoiceButtonProps } from './types';
import { localizeMessage, t } from '../i18n';
import { createPortal } from 'react-dom';
import { Check, Copy, Mic, Square, X } from 'lucide-react';
import { ariaShortcut, shortcutLabel } from '../i18n/shortcut';
import { recordingTime } from './waveform';
export function VoiceButton(props: VoiceButtonProps) {
  const { panel, open, onClose } = props;
  const trigger = useRef<HTMLButtonElement>(null);
  const {
    phase,
    message,
    setMessage,
    pending,
    setPending,
    rawText,
    nameCandidates,
    lastText,
    levels,
    seconds,
    mode,
    session,
    press,
    present,
    begin,
    stop,
    startPress,
    endPress,
  } = useVoiceSession(props);
  useImperativeHandle(props.ref, () => ({
    begin(deliver) {
      if (session.current || phase !== 'idle' || pending)
        throw new Error(t('Une dictée est déjà en cours.'));
      void begin('press', deliver);
    },
    finish() {
      return session.current?.deliver || phase === 'transcribing' ? stop() : Promise.resolve();
    },
  }));
  const active = phase !== 'idle' && (mode === 'continuous' || !!session.current?.deliver);
  const review = !!pending && phase === 'idle';
  const label = active
    ? t('Arrêter la dictée')
    : review
      ? t('Transcription à copier')
      : props.needsInstall
        ? t('Installer la dictée')
        : t('Dicter');
  const shortcut = shortcutLabel('Mod+Shift+M');
  return (
    <div className="voice-control" data-phase={phase} data-open={open} data-review={review}>
      <button
        ref={trigger}
        className="voice-trigger"
        aria-label={label}
        aria-expanded={open}
        aria-controls="bottom-writing-panel"
        aria-keyshortcuts={ariaShortcut('Mod+Shift+M')}
        data-hint={
          active || review || props.needsInstall
            ? label
            : t('Clic pour dicter · maintenir pour parler') + ' · ' + shortcut
        }
        aria-description={
          props.needsInstall || review
            ? undefined
            : t('Clic : démarrer ou arrêter. Maintenir : dicter pendant l’appui. {0}', {
                0: shortcut,
              })
        }
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.preventDefault();
          try {
            event.currentTarget.setPointerCapture?.(event.pointerId);
          } catch {
            /* unsupported */
          }
          startPress(event.pointerId);
        }}
        onPointerUp={(event) => endPress(event.pointerId)}
        onPointerCancel={(event) => {
          if (press.current?.id !== event.pointerId) return;
          press.current = null;
          void stop(true);
        }}
        onClick={(event) => {
          if (event.detail !== 0) return;
          if (session.current?.mode === 'continuous' || session.current?.deliver) void stop();
          else void begin('continuous');
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            void stop(true);
            onClose();
          } else if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
            event.preventDefault();
            startPress(event.key);
          }
        }}
        onKeyUp={(event) => {
          if (event.key === ' ' || event.key === 'Enter') {
            event.preventDefault();
            endPress(event.key);
          }
        }}
      >
        {active ? (
          <Square size={12} fill="currentColor" aria-hidden="true" />
        ) : (
          <Mic size={15} aria-hidden="true" />
        )}
      </button>
      {panel &&
        present &&
        createPortal(
          <div
            key={phase}
            className={'voice-content' + (pending ? ' voice-pending' : '')}
            data-visible={open}
            data-state={phase}
            role="status"
            onKeyDown={(event) => {
              if (phase !== 'idle' || event.key !== 'Escape' || event.nativeEvent.isComposing)
                return;
              event.preventDefault();
              event.stopPropagation();
              trigger.current?.focus({ preventScroll: true });
              onClose();
            }}
          >
            {phase === 'preparing' ? (
              t('Préparation…')
            ) : phase === 'recording' ? (
              <>
                <div className="voice-waveform" aria-hidden="true">
                  {levels.map((level, index) => (
                    <span key={index} style={{ height: `${3 + level * 20}px` }} />
                  ))}
                </div>
                <span
                  className="voice-time"
                  role="timer"
                  aria-label={t('Durée de l’enregistrement')}
                >
                  {recordingTime(seconds)}
                </span>
                <span>{t('Dictée en cours')}</span>
                {lastText && (
                  <span className="voice-last-text" aria-live="polite">
                    {lastText}
                  </span>
                )}
              </>
            ) : phase === 'transcribing' ? (
              t('Transcription…')
            ) : (
              localizeMessage(message) || t('Clic pour dicter · maintenir pour parler')
            )}
            {nameCandidates.length > 0 && (
              <span className="voice-names">
                {t('Noms à vérifier')} : {nameCandidates.join(', ')}
              </span>
            )}
            {rawText && (
              <details>
                <summary>{t('Transcription originale')}</summary>
                <textarea
                  aria-label={t('Transcription originale')}
                  readOnly
                  value={rawText}
                  onFocus={(event) => event.currentTarget.select()}
                />
              </details>
            )}
            {pending && (
              <PendingTranscript
                key={pending}
                text={pending}
                onDiscard={() => {
                  if (sessionStorage.getItem(pendingKey) !== pending) {
                    window.dispatchEvent(new Event('ariane:voice-pending'));
                    return;
                  }
                  trigger.current?.focus({ preventScroll: true });
                  sessionStorage.removeItem(pendingKey);
                  setPending('');
                  setMessage('');
                  onClose();
                }}
              />
            )}
            {phase === 'idle' && (
              <button
                aria-label={t('Fermer')}
                onClick={() => {
                  trigger.current?.focus({ preventScroll: true });
                  if (!pending) setMessage('');
                  onClose();
                }}
              >
                <X size={15} aria-hidden="true" />
              </button>
            )}
          </div>,
          panel,
        )}
    </div>
  );
}

function PendingTranscript({ text, onDiscard }: { text: string; onDiscard: () => void }) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [copy, setCopy] = useState<'idle' | 'copying' | 'copied' | 'failed'>('idle');
  useEffect(() => {
    if (copy !== 'copied') return;
    const timer = setTimeout(() => setCopy('idle'), 1600);
    return () => clearTimeout(timer);
  }, [copy]);
  const [confirm, setConfirm] = useState(false);
  const discard = useRef<HTMLButtonElement>(null);
  const copyText = async () => {
    if (copy === 'copying') return;
    setCopy('copying');
    try {
      await navigator.clipboard.writeText(text);
      setCopy('copied');
    } catch {
      setCopy('failed');
      const input = field.current;
      const panel = input?.closest('[data-visible="true"]');
      if (
        input &&
        panel &&
        (document.activeElement === document.body || panel.contains(document.activeElement))
      ) {
        input.focus();
        input.select();
      }
    }
  };
  return (
    <>
      <textarea
        ref={field}
        aria-label={t('Transcription à copier')}
        readOnly
        value={text}
        onFocus={(event) => event.currentTarget.select()}
      />
      {copy === 'failed' && (
        <span role="alert">{t('Copie impossible. Copiez le texte sélectionné au clavier.')}</span>
      )}
      <div
        className="transcript-actions"
        onKeyDown={(event) => {
          if (confirm && event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            setConfirm(false);
            discard.current?.focus();
          }
        }}
      >
        <button type="button" ref={discard} onClick={() => setConfirm(!confirm)}>
          {confirm ? t('Annuler') : t('Supprimer la transcription')}
        </button>
        {confirm ? (
          <button type="button" className="discard-transcript" onClick={onDiscard}>
            {t('Supprimer définitivement')}
          </button>
        ) : (
          <button type="button" aria-busy={copy === 'copying'} onClick={copyText}>
            {copy === 'copied' ? <Check size={14} /> : <Copy size={14} />}
            {copy === 'copied' ? t('Transcription copiée') : t('Copier la transcription')}
          </button>
        )}
      </div>
    </>
  );
}
