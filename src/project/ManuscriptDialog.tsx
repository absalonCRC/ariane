import type { Project } from '../contracts/project';
import type { ManuscriptOperation } from '../contracts/library';
import { t, useLocale } from '../i18n';
import { useState } from 'react';
import { Dialog } from '../components/Dialog';
import { ordered } from './tree';
export interface ManuscriptInput {
  manuscriptSelection: { section: string; from: number; to: number; text: string } | null;
  p: Project | null;
  libraryBusy: boolean;
  close: () => void;
  manuscriptOperation: (operation: ManuscriptOperation) => Promise<void>;
}
export function ManuscriptDialog({ workspace: w }: { workspace: ManuscriptInput }) {
  useLocale();
  const selected = w.manuscriptSelection!;
  const source = w.p!.sections.find((s) => s.id === selected.section)!;
  const scenes = ordered(w.p!.sections).filter((s) => s.kind === 'scene');
  const siblings = scenes.filter(
    (s) => s.parent === source.parent && (s.role || 'manuscript') === (source.role || 'manuscript'),
  );
  const next = siblings[siblings.indexOf(source) + 1];
  const [action, setAction] = useState<ManuscriptOperation['action']>('split');
  const [title, setTitle] = useState(t('{0} — suite', { 0: source.title }));
  const destination = next;
  const invalidSplit = selected.from <= 0 || selected.from >= source.text.length;
  return (
    <Dialog
      title={t('Réorganiser le texte')}
      modal
      onClose={() => {
        if (!w.libraryBusy) w.close();
      }}
    >
      <p className="move-selection">{source.title || t('Sans titre')}</p>
      <label>
        {t('Opération')}
        <select
          value={action}
          onChange={(e) => setAction(e.target.value as ManuscriptOperation['action'])}
        >
          <option value="split">{t('Séparer au curseur')}</option>
          <option value="join">{t('Réunir avec la scène suivante')}</option>
        </select>
      </label>
      {action === 'split' && (
        <label>
          {t('Titre de la nouvelle scène')}
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
      )}
      {action === 'split' && invalidSplit && (
        <p className="hint" role="status">
          {t('Placez le curseur entre deux passages de la scène pour la séparer.')}
        </p>
      )}
      {action === 'join' && (
        <p className="hint" role="status">
          {next
            ? t('« {0} » sera ajoutée à la fin. Sa scène d’origine restera dans la corbeille.', {
                0: next.title,
              })
            : t('Aucune scène suivante dans ce dossier.')}
        </p>
      )}
      <div className="dialog-actions">
        <button onClick={w.close} disabled={w.libraryBusy}>
          {t('Annuler')}
        </button>
        <button
          className="primary"
          disabled={w.libraryBusy || (action === 'split' ? invalidSplit : !destination)}
          onClick={() =>
            void w.manuscriptOperation({
              action,
              sourceId: source.id,
              offset: selected.from,
              targetId: destination?.id,
              title,
            })
          }
        >
          {w.libraryBusy ? t('Enregistrement…') : t('Appliquer')}
        </button>
      </div>
    </Dialog>
  );
}
