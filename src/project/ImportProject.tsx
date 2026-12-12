import { FileText, FolderOpen, ArrowRight } from 'lucide-react';
import type { Report } from '../contracts/import';
import { localizeMessage, t, useLocale } from '../i18n';
import { useState } from 'react';
import { choosePath } from '../app/choosePath';
import { Dialog } from '../components/Dialog';
import { native, request } from '../platform/client';
import type { Project } from '../contracts/project';

export function ImportProject({
  onOpen,
  onClose,
  beforeImport,
  projectPath,
}: {
  onOpen: (project: Project) => void;
  onClose: () => void;
  beforeImport?: () => Promise<unknown>;
  projectPath?: string;
}) {
  useLocale();
  const [report, setReport] = useState<Report | null>(null);
  const [done, setDone] = useState<Project | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function choose(directory: boolean) {
    setBusy(true);
    setError('');
    try {
      const source = await choosePath('import', {
        directory,
        title: directory ? t('Dossier Markdown ou TextBundle') : t('Importer un manuscrit'),
      });
      if (typeof source === 'string') setReport(await request('importPreview', { source }));
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function importProject() {
    if (!report || !projectPath) return;
    setBusy(true);
    setError('');
    try {
      await beforeImport?.();
      const result = await request('importIntoProject', {
        source: report.source,
        projectPath,
      });
      setReport(result.report);
      setDone(result.project);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      title={done ? t('Import terminé') : t('Importer un manuscrit')}
      onClose={() => {
        if (!busy) {
          if (done) onOpen(done);
          onClose();
        }
      }}
      modal
      wide
    >
      {!done && (
        <>
          <p>
            {t(
              'Markdown, dossier de textes, DOCX ou TextBundle. Les textes sont ajoutés au projet ouvert.',
            )}
          </p>
          <div className="import-pickers">
            <button disabled={busy || !native} onClick={() => void choose(false)}>
              <FileText size={16} aria-hidden="true" />
              {t('Choisir un fichier…')}
            </button>
            <button disabled={busy || !native} onClick={() => void choose(true)}>
              <FolderOpen size={16} aria-hidden="true" />
              {t('Choisir un dossier…')}
            </button>
          </div>
          {!native && (
            <p className="hint">{t('L’import est disponible dans l’application Mac.')}</p>
          )}
        </>
      )}
      {!projectPath && (
        <p className="hint">{t('Ouvrez ou créez un projet pour y importer ces textes.')}</p>
      )}
      {error && (
        <p role="alert" className="error-text">
          {localizeMessage(error)}
        </p>
      )}
      {report && (
        <>
          <p className="import-summary" role="status">
            {report.items.length === 1 ? t('1 texte') : t('{0} textes', { 0: report.items.length })}
            {' · '}
            {report.copiedFiles === 1
              ? t('1 ressource copiée')
              : t('{0} ressources copiées', { 0: report.copiedFiles })}
          </p>
          <ul className="import-items" tabIndex={0} aria-label={t('Importer un manuscrit')}>
            {report.items.map((item) => (
              <li key={item.source}>
                <FileText size={15} aria-hidden="true" />
                <strong>{item.title}</strong>
                <span>{item.source}</span>
              </li>
            ))}
          </ul>
          {report.warnings.length > 0 && (
            <ul className="import-warnings">
              {report.warnings.map((w) => (
                <li key={w}>{localizeMessage(w)}</li>
              ))}
            </ul>
          )}
          {done && (
            <p className="hint">
              {t(
                'Les textes sont ajoutés au projet courant ; les fichiers source restent à leur emplacement.',
              )}
            </p>
          )}
          <div className="dialog-actions">
            <button
              className="primary"
              disabled={busy || !projectPath}
              onClick={() => (done ? (onOpen(done), onClose()) : void importProject())}
            >
              {busy
                ? t('Import en cours…')
                : done
                  ? t('Écrire dans ce projet')
                  : t('Importer dans ce projet')}
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
