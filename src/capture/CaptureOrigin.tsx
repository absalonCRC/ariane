import { useState } from 'react';
import { AppWindow, ExternalLink, Image } from 'lucide-react';
import type { CaptureSource } from '../contracts/inbox';
import { t } from '../i18n';
import { request } from '../platform/client';

export function CaptureOrigin({
  id,
  source,
  onError,
}: {
  id: string;
  source: CaptureSource;
  onError: (error: unknown) => void;
}) {
  const [image, setImage] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const toggleImage = async () => {
    if (image) {
      setVisible(!visible);
      return;
    }
    setLoading(true);
    try {
      const value = await request('inboxSourceImage', { id });
      if (!value) throw Error(t('Image de la fenêtre indisponible.'));
      setImage(value);
      setVisible(true);
    } catch (error) {
      onError(error);
    } finally {
      setLoading(false);
    }
  };
  const open = (target: 'link' | 'application') =>
    void request('inboxSourceOpen', { id, target }).catch(onError);
  return (
    <aside className="capture-origin" aria-label={t('Source de la capture')}>
      <div className="capture-origin-context">
        <strong>{source.application}</strong>
        {source.title && source.title !== source.application && <span>{source.title}</span>}
      </div>
      <div className="inbox-actions">
        {source.url && (
          <button title={source.url} onClick={() => open('link')}>
            <ExternalLink size={13} aria-hidden="true" />
            {t(
              source.url.startsWith('file:')
                ? 'Ouvrir le fichier d’origine'
                : 'Ouvrir la page d’origine',
            )}
          </button>
        )}
        {source.bundleId && (
          <button onClick={() => open('application')}>
            <AppWindow size={14} aria-hidden="true" />
            {t('Ouvrir l’application')}
          </button>
        )}
        {source.hasScreenshot && (
          <button
            type="button"
            aria-expanded={visible}
            aria-busy={loading}
            disabled={loading}
            onClick={() => void toggleImage()}
          >
            <Image size={14} aria-hidden="true" />
            {loading
              ? t('Chargement…')
              : t(visible ? 'Masquer l’image de la fenêtre' : 'Voir l’image de la fenêtre')}
          </button>
        )}
      </div>
      {visible && image && (
        <img
          src={'data:image/jpeg;base64,' + image}
          alt={t('Fenêtre de {0}', { 0: source.application })}
        />
      )}
    </aside>
  );
}
