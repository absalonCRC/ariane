import { ArrowRight, FolderOpen } from 'lucide-react';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { t, useLocale } from '../i18n';
import { ProjectSetup, type NewProjectFields } from './ProjectSetup';
import { ProjectCatalog } from '../project/ProjectCatalog';
import { WorkspacePageHeading } from '../components/WorkspacePageHeading';
import { useState, useEffect, useRef } from 'react';
import { choosePath } from './choosePath';
import { native, request } from '../platform/client';
import type { Project } from '../contracts/project';
import { ArianeSymbol } from '../components/ArianeWordmark';
import { ViewTitleCapsule } from '../components/ViewTitleCapsule';

export function Welcome({
  onOpen,
  onOpenExisting,
  onError,
  beforeOpen,
  hidden = false,
}: {
  beforeOpen?: () => Promise<void>;
  onOpen: (p: Project) => void;
  onOpenExisting: (path: string) => Promise<void>;
  onError: (e: unknown) => void;
  hidden?: boolean;
}) {
  const locale = useLocale();
  const [draft, setDraft] = useState<NewProjectFields | null>(null);
  const [screen, setScreen] = useState<'none' | 'create' | 'open'>('none');
  const createTrigger = useRef<HTMLButtonElement>(null);
  const openTrigger = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [firstProject, setFirstProject] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    void request('projects').then(
      (entries) => {
        if (live) setFirstProject(entries.length === 0);
      },
      () => {
        if (live) setFirstProject(false);
      },
    );
    return () => {
      live = false;
    };
  }, []);
  const menuAction = useRef<(id: string) => void>(() => {});
  menuAction.current = (id) => {
    if (!busy && id === 'open-project') setScreen('open');
  };
  useEffect(() => {
    if (!native) return;
    let disposed = false,
      stop: (() => void) | undefined;
    void import('@tauri-apps/api/event')
      .then(({ listen }) => listen<string>('app-command', (e) => menuAction.current(e.payload)))
      .then((unlisten) => {
        if (disposed) unlisten();
        else stop = unlisten;
      })
      .catch(onError);
    return () => {
      disposed = true;
      stop?.();
    };
  }, []);
  const pickDestination = () => choosePath('create', { title: t('Enregistrer le projet dans…') });
  function updateDraft(fields: Partial<NewProjectFields>) {
    setDraft((current) => current && { ...current, ...fields });
  }
  async function chooseDestination() {
    setBusy(true);
    try {
      const folder = await pickDestination();
      if (folder) updateDraft({ folder });
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }
  async function create({ name, folder, language, initialTitle }: NewProjectFields) {
    setBusy(true);
    try {
      let path = 'browser:' + crypto.randomUUID();
      if (native) {
        folder ??= await pickDestination();
        if (typeof folder !== 'string') return;
        path = folder + '/' + name.trim().replace(/[/:\\]/g, '-');
      }
      await beforeOpen?.();
      const project = await request('create', {
        path,
        name: name.trim(),
        initialTitle: initialTitle.trim() || t('Sans titre'),
        language,
        vaultPath: null,
      });
      onOpen(project);
      setScreen('none');
      setDraft(null);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }
  async function openProject(path: string) {
    setBusy(true);
    try {
      await onOpenExisting(path);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }
  async function chooseFolder() {
    try {
      const path = await choosePath('open', { title: t('Ouvrir un projet ariane') });
      if (typeof path === 'string') await openProject(path);
    } catch (e) {
      onError(e);
    }
  }
  function backFromCatalog() {
    if (busy) return;
    setScreen('none');
    requestAnimationFrame(() => openTrigger.current?.focus());
  }
  return (
    <div className="welcome" hidden={hidden}>
      <LanguageSwitcher compact />
      <ViewTitleCapsule
        view={{
          title:
            screen === 'create'
              ? t('Nouveau projet')
              : screen === 'open'
                ? t('Ouvrir un projet')
                : t('Accueil'),
          home: true,
        }}
      />
      {screen === 'create' && draft ? (
        <ProjectSetup
          firstProject={firstProject}
          draft={draft}
          onChange={updateDraft}
          onChooseFolder={chooseDestination}
          busy={busy}
          onCreate={create}
          onBack={() => {
            setScreen('none');
            requestAnimationFrame(() => createTrigger.current?.focus());
          }}
        />
      ) : screen === 'open' ? (
        <main
          className="workspace-screen workspace-page welcome-projects"
          aria-label={t('Ouvrir un projet')}
          onKeyDown={(event) => {
            if (
              event.key === 'Escape' &&
              !event.nativeEvent.isComposing &&
              !event.defaultPrevented
            ) {
              event.preventDefault();
              backFromCatalog();
            }
          }}
        >
          <WorkspacePageHeading
            title={t('Ouvrir un projet')}
            returnLabel={t('Accueil')}
            onClose={backFromCatalog}
            busy={busy}
            actions={
              native && (
                <button disabled={busy} onClick={() => void chooseFolder()}>
                  <FolderOpen size={15} aria-hidden="true" /> {t('Choisir un dossier…')}
                </button>
              )
            }
          />
          <ProjectCatalog
            autoFocusFilter={!hidden}
            disabled={busy}
            onOpen={openProject}
            onError={onError}
          />
        </main>
      ) : (
        <main className="welcome-intro" aria-labelledby="welcome-title">
          <ArianeSymbol draw />
          <h1 id="welcome-title">{t('Un espace pour écrire.')}</h1>
          <p>
            {native
              ? t('Un projet réunit vos scènes et vos notes dans un dossier sur votre Mac.')
              : t('Un projet réunit vos scènes et vos notes dans ce navigateur.')}
          </p>
          <div className="welcome-actions">
            <button
              className="primary"
              ref={createTrigger}
              onClick={() => {
                setDraft(
                  (previous) =>
                    previous ?? { name: '', initialTitle: '', language: locale, folder: null },
                );
                setScreen('create');
              }}
            >
              {t('Créer un projet')} <ArrowRight size={15} aria-hidden="true" />
            </button>
            <button ref={openTrigger} onClick={() => setScreen('open')}>
              <FolderOpen size={15} aria-hidden="true" /> {t('Ouvrir un projet')}
            </button>
          </div>
        </main>
      )}
    </div>
  );
}
