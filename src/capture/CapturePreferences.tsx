import { useState, useEffect } from 'react';
import { shortcutLabel } from '../i18n/shortcut';
import { t } from '../i18n';
import { request } from '../platform/client';
import {
  activeCaptureShortcut,
  captureShortcutError,
  captureSourceAccess,
  loadCapturePreferences,
  updateCapturePreferences,
  useCapturePreferences,
} from './preferences';
export function CapturePreferences({ onError }: { onError: (e: unknown) => void }) {
  const value = useCapturePreferences(),
    [busy, setBusy] = useState(false);
  const update = (patch: Parameters<typeof updateCapturePreferences>[0]) => {
    setBusy(true);
    void updateCapturePreferences(patch)
      .catch(onError)
      .finally(() => setBusy(false));
  };
  const error = captureShortcutError();
  const active = activeCaptureShortcut();
  const access = captureSourceAccess();
  useEffect(() => {
    if (error) onError(error);
  }, [error]);
  useEffect(() => {
    const refresh = () => void loadCapturePreferences().catch(onError);
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [onError]);
  return (
    <>
      <label>
        <span>
          {t('Volume de la machine à écrire')} · <output>{Math.round(value.volume * 100)} %</output>
        </span>
        <input
          aria-label={t('Volume de la machine à écrire')}
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={value.volume}
          disabled={busy}
          onChange={(e) => update({ volume: Number(e.target.value) })}
        />
      </label>
      <label className="preference-toggle">
        <span>{t('Son dans la capture rapide')}</span>
        <input
          type="checkbox"
          checked={value.sound}
          disabled={busy}
          onChange={(e) => update({ sound: e.target.checked })}
        />
      </label>
      <label className="preference-toggle">
        <span>{t('Défilement machine à écrire dans la capture')}</span>
        <input
          type="checkbox"
          checked={value.typewriter}
          disabled={busy}
          onChange={(e) => update({ typewriter: e.target.checked })}
        />
      </label>
      <p className="settings-description">
        {t('Le volume est partagé. Le son du manuscrit reste réglable par projet.')}
      </p>
      {active !== value.shortcut && (
        <p className="settings-description">
          {t('Raccourci actif : {0}', { 0: active ? shortcutLabel(active) : t('Non attribué') })}
        </p>
      )}
      {access && (!access.accessibility || !access.screen) && (
        <>
          <p className="settings-description">
            {t('macOS peut autoriser Ariane à retrouver la page ou le fichier actif, ou à conserver une image de la fenêtre.')}
          </p>
          <div className="settings-actions">
            {!access.accessibility && (
              <button onClick={() => void request('inboxSourceSettings', { permission: 'accessibility' }).catch(onError)}>
                {t('Réglages d’accessibilité de macOS')}
              </button>
            )}
            {!access.screen && (
              <button onClick={() => void request('inboxSourceSettings', { permission: 'screen' }).catch(onError)}>
                {t('Réglages de capture d’écran de macOS')}
              </button>
            )}
          </div>
        </>
      )}
    </>
  );
}
