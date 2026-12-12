import { useLayoutEffect, useMemo, useRef } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { localizeMessage, t, useLocale } from '../i18n';
import { Dialog } from '../components/Dialog';
import { native } from '../platform/client';
import type { Project } from '../contracts/project';
import { exportSections, type ExportJob } from './useExport';

const formats = [
  ['md', 'Markdown'],
  ['pdf', 'PDF'],
  ['docx', 'Word'],
  ['epub', 'EPUB'],
];

export function Export({
  project,
  active,
  flush,
  onClose,
  job,
}: {
  project: Project;
  active: string | null;
  flush: () => Promise<void>;
  onClose: () => void;
  job: ExportJob;
}) {
  useLocale();
  const { format, setFormat, scope, setScope, state, result } = job;
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // The dialog stays open as its controls change. Leave the editor alone if
    // the writer has already gone back to the manuscript during an export.
    if (document.activeElement === document.body) {
      content.current
        ?.querySelector<HTMLElement>('select, .primary, .export-progress button')
        ?.focus();
    }
  }, [state]);
  const selection = active && scope === 'section' ? active : null;
  const count = useMemo(
    () =>
      state === 'ready'
        ? exportSections(project.sections, active, scope).filter((s) => s.kind === 'scene').length
        : 0,
    [project.sections, active, scope, state],
  );
  return (
    <Dialog
      title={
        state === 'done'
          ? t('Votre manuscrit est prêt.')
          : state === 'error'
            ? t('L’export n’a pas abouti')
            : t('Exporter le manuscrit')
      }
      onClose={onClose}
    >
      <div className="state-content export-dialog" key={state} ref={content}>
        {state === 'ready' ? (
          <>
            <div className="export-summary" role="status" aria-atomic="true">
              <svg width="48" height="58" viewBox="0 0 48 58" fill="none" aria-hidden="true">
                <g stroke="var(--theme-line-strong)">
                  <rect x="4" y="6" width="35" height="46" rx="3" transform="rotate(-7 22 29)" />
                  <rect x="8" y="5" width="36" height="48" rx="3" fill="var(--theme-raised)" />
                </g>
                <path d="M15 18h11m-11 8h21m-21 5h21m-21 5h16" stroke="var(--theme-quiet)" />
                <path d="M30 4h7v16l-3.5-3-3.5 3z" fill="var(--theme-accent)" />
              </svg>
              <div>
                <strong>
                  {selection
                    ? project.sections.find((s) => s.id === selection)?.title
                    : project.name}
                </strong>
                <span>
                  {native ? '.' + format : 'Markdown (.md)'} ·{' '}
                  {t(count === 1 ? '{0} scène' : '{0} scènes', { 0: count })}
                </span>
              </div>
            </div>
            {native && (
              <div className="segmented formats" role="group" aria-label={t('Format du document')}>
                {formats.map(([v, label]) => (
                  <button
                    key={v}
                    className={format === v ? 'active' : ''}
                    aria-pressed={format === v}
                    onClick={() => setFormat(v)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            <label>
              {t('Contenu')}
              <select
                value={selection ? 'section' : 'project'}
                onChange={(e) => setScope(e.target.value)}
              >
                <option value="project">{t('Manuscrit entier')}</option>
                {active && <option value="section">{t('Section actuelle')}</option>}
              </select>
            </label>
            <p className="hint">
              {!count
                ? t('Aucun texte inclus dans cet export.')
                : selection
                  ? t(
                      'Toutes les scènes de la section sont exportées avec leurs titres et leurs notes de bas de page, même les scènes exclues.',
                    )
                  : t(
                      'Titres, textes et notes de bas de page suivent l’ordre du projet. Les scènes exclues sont ignorées.',
                    )}
            </p>
            <div className="dialog-actions">
              <button onClick={onClose}>{t('Annuler')}</button>
              <button
                className="primary"
                disabled={!count}
                onClick={() => void job.run(project, active, flush)}
              >
                {t('Exporter')}
              </button>
            </div>
          </>
        ) : state === 'working' ? (
          <div className="export-progress">
            <span className="indeterminate" />
            <p>{t('Préparation du document…')}</p>
            <p className="hint">{t('Vous pouvez fermer cette fenêtre et continuer à écrire.')}</p>
            <button onClick={() => void job.cancel()}>{t('Annuler l’export')}</button>
          </div>
        ) : (
          <>
            <p className={state === 'error' ? 'error-text' : 'export-result'} role="status">
              {state === 'done' && <CheckCircle2 size={18} aria-hidden="true" />}
              {state === 'error' ? localizeMessage(result) : result}
            </p>
            <div className="dialog-actions">
              <button onClick={job.reset}>
                {state === 'error' ? t('Réessayer') : t('Nouvel export')}
              </button>
              <button className="primary" onClick={onClose}>
                {t('Fermer')}
              </button>
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}
