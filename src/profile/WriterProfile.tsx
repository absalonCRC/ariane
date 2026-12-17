import { ProjectCover } from '../project/ProjectCatalog';
import { ActivityCalendar } from './ActivityCalendar';
import type { WritingActivityStore } from './writingActivity';
import { useId, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  Pencil,
  GitCompareArrows,
  LibraryBig,
  Settings2,
  UserRound,
} from 'lucide-react';
import { WorkspaceScreen } from '../components/WorkspaceScreen';
import type { Project, Section } from '../contracts/project';
import { localeTag, t, useLocale } from '../i18n';
import { identityKey, manuscriptSummary, readIdentity } from './model';
import './profile.css';

export function WriterProfile({
  project,
  activity,
  goalProgress,
  selected,
  onClose,
  onResume,
  onError,
  onNavigate,
}: {
  project: Project;
  activity?: WritingActivityStore;
  goalProgress?: string;
  selected?: Section;
  onClose: () => void;
  onResume: () => void;
  onError: (error: unknown) => void;
  onNavigate: (surface: 'preferences' | 'history' | 'projects') => void;
}) {
  useLocale();
  const [identity, setIdentity] = useState(readIdentity);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(identity);
  const editButton = useRef<HTMLButtonElement>(null);
  const formId = useId();
  function closeForm() {
    setEditing(false);
    editButton.current?.focus({ preventScroll: true });
  }
  const summary = manuscriptSummary(project.sections);
  const number = (value: number) => value.toLocaleString(localeTag());
  const percent = summary.goal ? Math.round((summary.goalWords / summary.goal) * 100) : 0;
  const initials = identity.name
    .trim()
    .split(/\s+/u)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join('');
  return (
    <WorkspaceScreen
      title={t('Profil')}
      onClose={onClose}
      onReturnToText={onResume}
      onError={onError}
      className="profile-screen"
    >
      <div className="profile-scroll">
        <div className="writer-dashboard">
          <section className="writer-identity" aria-label={t('Votre profil')}>
            <div className="writer-avatar" aria-hidden="true">
              {initials || <UserRound size={30} strokeWidth={1.2} />}
            </div>
            <div className="writer-introduction">
              <h2>{identity.name || t('Votre espace d’écriture')}</h2>
              {identity.intention && <p>{identity.intention}</p>}
              <span className="writer-local">{t('Profil local · sur cet appareil')}</span>
            </div>
            <button
              ref={editButton}
              className="profile-edit"
              aria-controls={editing ? formId : undefined}
              aria-expanded={editing}
              onClick={() => {
                setDraft(identity);
                setEditing(!editing);
              }}
            >
              <Pencil size={14} aria-hidden="true" />
              {t('Modifier le profil')}
            </button>
          </section>
          {editing && (
            <form
              id={formId}
              className="writer-form"
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
                event.preventDefault();
                event.stopPropagation();
                closeForm();
              }}
              onSubmit={(event) => {
                event.preventDefault();
                const next = { name: draft.name.trim(), intention: draft.intention.trim() };
                try {
                  localStorage.setItem(identityKey, JSON.stringify(next));
                  setIdentity(next);
                  closeForm();
                } catch (error) {
                  onError(error);
                }
              }}
            >
              <label>
                {t('Nom ou nom de plume')}
                <input
                  autoFocus
                  maxLength={80}
                  value={draft.name}
                  onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                />
              </label>
              <label>
                {t('Quelques mots sur votre écriture')}
                <textarea
                  maxLength={240}
                  rows={2}
                  value={draft.intention}
                  onChange={(event) => setDraft({ ...draft, intention: event.target.value })}
                />
              </label>
              <div>
                <button type="submit" className="primary">
                  {t('Enregistrer')}
                </button>
                <button type="button" onClick={closeForm}>
                  {t('Annuler')}
                </button>
              </div>
            </form>
          )}
          {activity && <ActivityCalendar activity={activity} goalProgress={goalProgress} />}
          <div className="profile-columns">
            <div className="profile-manuscript">
              <section aria-labelledby="profile-manuscript-title">
                <div className="profile-section-title">
                  <h2 id="profile-manuscript-title">{t('En cours d’écriture')}</h2>
                </div>
                <section className="profile-resume">
                  <ProjectCover name={project.name} />
                  <h3 className="profile-project-name">{project.name}</h3>
                  <span className="profile-scene">
                    <Bookmark size={14} fill="currentColor" aria-hidden="true" />
                    {selected?.title || t('Reprendre le fil')}
                  </span>
                  <button onClick={onResume}>
                    {t('Revenir au texte')}
                    <ArrowUpRight size={16} aria-hidden="true" />
                  </button>
                </section>
                <dl className="profile-statistics">
                  <div>
                    <dt>{t('Mots du manuscrit')}</dt>
                    <dd>{number(summary.words)}</dd>
                  </div>
                  <div>
                    <dt>{t('Scènes incluses')}</dt>
                    <dd>{number(summary.scenes)}</dd>
                  </div>
                  <div>
                    <dt>{t('Chapitres')}</dt>
                    <dd>{number(summary.chapters)}</dd>
                  </div>
                </dl>
                <p className="profile-statistics-note">
                  {t(
                    'Les compteurs concernent les textes inclus dans le manuscrit. Les textes hors manuscrit et la corbeille sont exclus.',
                  )}
                </p>
                {project.settings.showGoals !== false && (
                  <div className="profile-goal">
                    <div>
                      <h3>{t('Objectifs en mots du manuscrit')}</h3>
                      <span>{summary.goal ? `${percent} %` : t('À votre rythme')}</span>
                    </div>
                    {summary.goal ? (
                      <>
                        <progress
                          max={summary.goal}
                          value={summary.goalWords}
                          aria-label={t('Objectifs en mots du manuscrit')}
                        />
                        <p>
                          {t(
                            summary.goals === 1
                              ? '{0} / {1} mots · 1 scène avec un objectif'
                              : '{0} / {1} mots · {2} scènes avec un objectif',
                            {
                              0: number(summary.goalWords),
                              1: number(summary.goal),
                              2: number(summary.goals),
                            },
                          )}
                        </p>
                        <small>{t('Chaque scène contribue dans la limite de son objectif.')}</small>
                      </>
                    ) : (
                      <p>
                        {t(
                          'Pour fixer un objectif à une scène, ouvrez le compteur de mots en bas du manuscrit.',
                        )}
                      </p>
                    )}
                  </div>
                )}
              </section>
            </div>
            <aside className="profile-shortcuts" aria-label={t('Votre atelier')}>
              <h2>{t('Votre atelier')}</h2>
              {(
                [
                  ['history', GitCompareArrows, 'Versions'],
                  ['projects', LibraryBig, 'Vos projets'],
                  ['preferences', Settings2, 'Paramètres'],
                ] as const
              ).map(([surface, Icon, title]) => (
                <button key={surface} onClick={() => onNavigate(surface)}>
                  <Icon size={18} strokeWidth={1.4} aria-hidden="true" />
                  <span>{t(title)}</span>
                  <ArrowUpRight size={14} aria-hidden="true" />
                </button>
              ))}
            </aside>
          </div>
        </div>
      </div>
    </WorkspaceScreen>
  );
}
