import { ArrowRight, BookOpen, FolderOpen } from 'lucide-react';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { t, useLocale } from '../i18n';
import { ProjectSetup, type NewProjectFields } from './ProjectSetup';
import { ProjectCatalog } from '../project/ProjectCatalog';
import { WorkspacePageHeading } from '../components/WorkspacePageHeading';
import { useState, useEffect, useLayoutEffect, useRef } from 'react';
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
  currentPath,
  onReturn,
}: {
  beforeOpen?: () => Promise<void>;
  currentPath?: string;
  onReturn?: () => void;
  onOpen: (p: Project) => void;
  onOpenExisting: (path: string) => Promise<void>;
  onError: (e: unknown) => void;
  hidden?: boolean;
}) {
  const locale = useLocale();
  const heading = t('Un espace pour écrire.');
  const lastWord = heading.lastIndexOf(' ') + 1;
  const [draft, setDraft] = useState<NewProjectFields | null>(null);
  const [screen, setScreen] = useState<'none' | 'create' | 'open'>('none');
  const [returned, setReturned] = useState(!!currentPath);
  const createTrigger = useRef<HTMLButtonElement>(null);
  const openTrigger = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  function beginCreation() {
    setDraft(
      (previous) => previous ?? { name: '', initialTitle: '', language: locale, folder: null },
    );
    setScreen('create');
  }
  useLayoutEffect(() => {
    if (currentPath && !hidden) createTrigger.current?.focus({ preventScroll: true });
  }, [currentPath, hidden]);
  const menuAction = useRef<(id: string) => void>(() => {});
  menuAction.current = (id) => {
    if (busy || hidden) return;
    if (id === 'open-project') setScreen('open');
    if (id === 'new-project') createTrigger.current?.focus({ preventScroll: true });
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
  async function openProject(path?: string) {
    setBusy(true);
    try {
      const selected = path ?? (await choosePath('open', { title: t('Ouvrir un projet ariane') }));
      if (selected === null) return;
      if (selected === currentPath && onReturn) onReturn();
      else await onOpenExisting(selected);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }
  function backToHome() {
    if (busy) return;
    const trigger = screen === 'create' ? createTrigger : openTrigger;
    setReturned(true);
    setScreen('none');
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
  }
  return (
    <div
      className="welcome"
      hidden={hidden}
      onKeyDown={(event) => {
        if (
          screen !== 'none' ||
          !onReturn ||
          busy ||
          event.key !== 'Escape' ||
          event.defaultPrevented ||
          event.nativeEvent.isComposing ||
          event.target instanceof HTMLSelectElement
        )
          return;
        event.preventDefault();
        onReturn();
      }}
    >
      {onReturn && (
        <button
          className="return-project"
          disabled={busy}
          onClick={onReturn}
          aria-label={t('Revenir au projet')}
          title={t('Revenir au projet')}
        >
          <BookOpen size={15} aria-hidden="true" />
          <span>{t('Revenir au projet')}</span>
        </button>
      )}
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
          draft={draft}
          onChange={updateDraft}
          onChooseFolder={chooseDestination}
          busy={busy}
          onCreate={create}
          onBack={backToHome}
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
              backToHome();
            }
          }}
        >
          <WorkspacePageHeading
            title={t('Ouvrir un projet')}
            returnLabel={t('Accueil')}
            onClose={backToHome}
            busy={busy}
            actions={
              native && (
                <button disabled={busy} onClick={() => void openProject()}>
                  <FolderOpen size={15} aria-hidden="true" /> {t('Choisir un dossier…')}
                </button>
              )
            }
          />
          <ProjectCatalog
            currentPath={currentPath}
            autoFocusFilter={!hidden}
            disabled={busy}
            onOpen={openProject}
            onError={onError}
          />
        </main>
      ) : (
        <main
          className="welcome-intro"
          data-returned={returned || undefined}
          aria-labelledby="welcome-title"
        >
          <ArianeSymbol draw />
          <h1 id="welcome-title">
            {heading.slice(0, lastWord)}
            <em>{heading.slice(lastWord)}</em>
          </h1>
          <p>
            {native
              ? t('Un projet réunit vos scènes et vos notes dans un dossier sur votre Mac.')
              : t('Un projet réunit vos scènes et vos notes dans ce navigateur.')}
          </p>
          <div className="welcome-actions">
            <button className="primary" ref={createTrigger} onClick={beginCreation}>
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
