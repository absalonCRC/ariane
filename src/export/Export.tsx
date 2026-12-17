import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  FileText,
  Folder,
} from 'lucide-react';
import { localizeMessage, t, useLocale } from '../i18n';
import { Dialog } from '../components/Dialog';
import { navigateOptions } from '../components/buttonNavigation';
import { native } from '../platform/client';
import type { Project } from '../contracts/project';
import { exportFilename, exportSections, type ExportJob } from './useExport';

const formats = [
  ['md', 'Markdown'],
  ['pdf', 'PDF'],
  ['docx', 'Word'],
  ['epub', 'EPUB'],
];

function ExportContents({ sections }: { sections: Project['sections'] }) {
  const [expanded, setExpanded] = useState(false);
  const depths = new Map<string, number>();
  return (
    <div className="export-contents">
      <button
        aria-expanded={expanded}
        aria-controls="export-outline"
        onClick={() => setExpanded(!expanded)}
      >
        <ChevronDown size={14} aria-hidden="true" />
        {t('Textes inclus')}
      </button>
      <ol id="export-outline" hidden={!expanded} tabIndex={0} aria-label={t('Textes inclus')}>
        {expanded &&
          sections.map((s) => {
            const depth = s.parent && depths.has(s.parent) ? depths.get(s.parent)! + 1 : 0;
            depths.set(s.id, depth);
            const Icon = s.kind === 'scene' ? FileText : s.kind === 'folder' ? Folder : BookOpen;
            return (
              <li
                key={s.id}
                data-kind={s.kind}
                style={{ paddingInlineStart: 8 + Math.min(4, depth) * 12 }}
              >
                <Icon size={14} aria-hidden="true" />
                <span>{s.title || t('Sans titre')}</span>
                {s.kind === 'scene' && s.included === false && <small>{t('Hors manuscrit')}</small>}
              </li>
            );
          })}
      </ol>
    </div>
  );
}

function ExportResult({ result }: { result: string }) {
  const [copy, setCopy] = useState<'ready' | 'done' | 'error'>('ready');
  const end = result.lastIndexOf('/') + 1;
  return (
    <>
      <div className="export-result" role="status">
        <CheckCircle2 size={20} aria-hidden="true" />
        <div>
          <strong>{result.slice(end)}</strong>
          <span>
            {native ? result.slice(0, end) : t('Téléchargement lancé dans le navigateur.')}
          </span>
        </div>
      </div>
      {native && (
        <button
          className="copy-export-path"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(result);
              setCopy('done');
            } catch {
              setCopy('error');
            }
          }}
        >
          {copy === 'done' ? (
            <Check size={14} aria-hidden="true" />
          ) : (
            <Copy size={14} aria-hidden="true" />
          )}
          <span aria-live="polite">{t(copy === 'done' ? 'Chemin copié' : 'Copier le chemin')}</span>
        </button>
      )}
      {copy === 'error' && (
        <p role="alert" className="hint">
          {t('Copie impossible. Sélectionnez le chemin pour le copier.')}
        </p>
      )}
    </>
  );
}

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
  const { format, setFormat, scope, setScope, state, result, phase } = job;
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // WebKit can leave the dialog itself focused when the previous action
    // disappears. Never steal focus from an author who went back to writing.
    const active = document.activeElement;
    const dialog = content.current?.closest('dialog');
    if (!dialog?.open || (active !== document.body && active !== dialog)) return;
    const next =
      state === 'working'
        ? '[role="status"]'
        : state === 'error'
          ? '.dialog-actions button'
          : 'select:enabled, .primary:enabled';
    content.current?.querySelector<HTMLElement>(next)?.focus({ preventScroll: true });
  }, [state, phase]);
  const selection = active && scope === 'section' ? active : null;
  const sections = useMemo(
    () => (state === 'ready' ? exportSections(project.sections, active, scope) : []),
    [project.sections, active, scope, state],
  );
  const scenes = sections.filter((s) => s.kind === 'scene');
  const count = scenes.length;
  const excluded = (selection ? scenes : project.sections).filter(
    (s) => s.kind === 'scene' && !s.trashed && s.included === false,
  ).length;
  const title = selection ? project.sections.find((s) => s.id === selection)?.title : project.name;
  const filename = exportFilename(title || t('Sans titre'), format);
  const status =
    phase === 'saving'
      ? t('Enregistrement du texte…')
      : phase === 'destination'
        ? t('Choisissez où enregistrer le fichier.')
        : phase === 'cancelling'
          ? t('Annulation en cours…')
          : t('Préparation du document…');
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
                <strong key={filename} title={filename}>
                  {filename}
                </strong>
                <span>
                  {formats.find(([value]) => value === format)?.[1]} ·{' '}
                  {t(count === 1 ? '{0} scène' : '{0} scènes', { 0: count })}
                </span>
              </div>
            </div>
            {native && (
              <div
                className="segmented formats"
                role="group"
                aria-label={t('Format du document')}
                onKeyDown={(e) => navigateOptions(e)}
              >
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
            <div aria-live="polite" className="export-info">
              {!count ? (
                <p className="hint">{t('Aucun texte inclus dans cet export.')}</p>
              ) : (
                <p className="hint">{t('Les titres et notes de bas de page sont conservés.')}</p>
              )}
              {excluded > 0 && (
                <p className="hint export-exclusions">
                  {selection
                    ? t(
                        excluded === 1
                          ? 'Cette section inclut une scène hors manuscrit.'
                          : 'Cette section inclut {0} scènes hors manuscrit.',
                        { 0: excluded },
                      )
                    : t(
                        excluded === 1
                          ? 'Une scène hors manuscrit sera ignorée.'
                          : '{0} scènes hors manuscrit seront ignorées.',
                        { 0: excluded },
                      )}
                </p>
              )}
              {job.cancelled && <p className="hint">{t('Export annulé.')}</p>}
            </div>
            {count > 0 && <ExportContents sections={sections} />}
            <div className="dialog-actions">
              <button onClick={onClose}>{t('Annuler')}</button>
              <button
                className="primary"
                disabled={!count}
                onClick={() => void job.run(project, active, flush)}
              >
                <Download size={15} aria-hidden="true" />
                {t('Exporter')}
              </button>
            </div>
          </>
        ) : state === 'working' ? (
          <div className="export-progress">
            <span className="indeterminate" />
            <div role="status" tabIndex={-1} aria-atomic="true">
              <strong>{job.filename}</strong>
              <p>{status}</p>
            </div>
            {(phase === 'writing' || phase === 'cancelling') && (
              <>
                <p className="hint">
                  {t('Vous pouvez fermer cette fenêtre et continuer à écrire.')}
                </p>
                {job.cancelError && (
                  <p role="alert" className="error-text">
                    {localizeMessage(job.cancelError)}
                  </p>
                )}
                <button disabled={phase === 'cancelling'} onClick={() => void job.cancel()}>
                  {t('Annuler l’export')}
                </button>
              </>
            )}
          </div>
        ) : (
          <>
            {state === 'error' ? (
              <div className="export-error" role="alert">
                <strong>{job.filename}</strong>
                <p className="error-text">
                  {result.startsWith('EXTERNAL:')
                    ? t(
                        'Un texte a changé hors d’ariane. Résolvez le conflit avant de relancer l’export.',
                      )
                    : localizeMessage(result)}
                </p>
              </div>
            ) : (
              <ExportResult result={result} />
            )}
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
