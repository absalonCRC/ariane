import { useEffect, useRef } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, FolderOpen } from 'lucide-react';
import { t, useLocale } from '../i18n';
import { native } from '../platform/client';
import { AnimatedDetails } from '../components/AnimatedDetails';
import { ProjectCover } from '../project/ProjectCatalog';
import { RuntimeModuleSettings } from './RuntimeModuleSettings';

export interface NewProjectFields {
  name: string;
  initialTitle: string;
  language: string;
  folder: string | null;
}

const documentLanguages = [
  ['fr', 'Français'],
  ['en', 'English'],
  ['es', 'Español'],
  ['de', 'Deutsch'],
  ['it', 'Italiano'],
] as const;

export function ProjectSetup({
  draft,
  onChange,
  busy,
  onBack,
  onCreate,
  onChooseFolder,
}: {
  draft: NewProjectFields;
  onChange: (fields: Partial<NewProjectFields>) => void;
  busy: boolean;
  onBack: () => void;
  onCreate: (fields: NewProjectFields) => Promise<void>;
  onChooseFolder: () => Promise<void>;
}) {
  useLocale();
  const { name, initialTitle, language, folder } = draft;
  const nameInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    nameInput.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (!busy && document.activeElement === document.body && !nameInput.current?.closest('[hidden]'))
      nameInput.current?.focus({ preventScroll: true });
  }, [busy]);
  const languageName = documentLanguages.find(([code]) => code === language)?.[1];
  const location = folder?.split('/').filter(Boolean).at(-1) || folder;
  const details = [
    initialTitle.trim(),
    languageName,
    native && (location || t('Dossier à choisir à la création')),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <main
      className="workspace-screen workspace-page project-setup"
      aria-busy={busy}
      aria-labelledby="setup-title"
      onKeyDown={(event) => {
        if (
          event.key !== 'Escape' ||
          event.nativeEvent.isComposing ||
          event.defaultPrevented ||
          busy ||
          event.target instanceof HTMLSelectElement
        )
          return;
        const disclosure =
          event.target instanceof HTMLElement
            ? event.target.closest<HTMLDetailsElement>('details[open]')
            : null;
        if (disclosure) {
          const summary = disclosure.querySelector('summary');
          if (summary?.getAttribute('aria-expanded') === 'true') summary.click();
          summary?.focus({ preventScroll: true });
        } else {
          onBack();
        }
        event.preventDefault();
      }}
    >
      <header className="workspace-page-heading">
        <button type="button" className="workspace-return" disabled={busy} onClick={onBack}>
          <ArrowLeft size={13} aria-hidden="true" /> {t('Accueil')}
        </button>
        <h1 className="sr-only" id="setup-title">
          {t('Nouveau projet')}
        </h1>
      </header>
      <form
        id="new-project-form"
        className="setup-masthead"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim() && !busy) void onCreate(draft);
        }}
      >
        <ProjectCover name={name.trim()} />
        <label className="setup-name">
          {t('Nom du projet')}
          <input
            className="document-title"
            required
            ref={nameInput}
            value={name}
            readOnly={busy}
            placeholder={t('Le titre de votre projet')}
            onChange={(event) => onChange({ name: event.target.value })}
          />
        </label>
        <button className="primary" type="submit" disabled={busy || !name.trim()}>
          {t('Créer le projet')} <ArrowRight size={15} aria-hidden="true" />
        </button>
      </form>
      <AnimatedDetails
        className="setup-options"
        summary={
          <>
            <ChevronDown size={14} aria-hidden="true" />
            <span>{t('Détails du projet')}</span>
            <small>{details}</small>
          </>
        }
      >
        <fieldset disabled={busy}>
          <label>
            {t('Titre de la première scène')}
            <input
              form="new-project-form"
              value={initialTitle}
              placeholder={t('Sans titre')}
              onChange={(event) => onChange({ initialTitle: event.target.value })}
            />
          </label>
          <label>
            {t('Langue du document')}
            <select
              form="new-project-form"
              value={language}
              onChange={(event) => onChange({ language: event.target.value })}
            >
              {documentLanguages.map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {native && (
            <div className="setup-folder">
              <span id="setup-location">{t('Emplacement')}</span>
              <button
                type="button"
                aria-describedby="setup-location"
                onClick={() => void onChooseFolder()}
                title={folder ?? undefined}
              >
                <FolderOpen size={15} aria-hidden="true" />
                <span>{folder ?? t('Choisir un dossier…')}</span>
              </button>
            </div>
          )}
        </fieldset>
      </AnimatedDetails>
      <AnimatedDetails
        className="setup-options setup-models"
        summary={
          <>
            <ChevronDown size={14} aria-hidden="true" />
            <span>{t('Modèles locaux')}</span>
            <small>{t('Dictée, lecture et révision · Facultatif')}</small>
          </>
        }
      >
        <RuntimeModuleSettings documentLanguage={language} setup />
      </AnimatedDetails>
    </main>
  );
}
