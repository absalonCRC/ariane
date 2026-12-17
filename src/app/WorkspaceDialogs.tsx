import { FolderOpen, Plus } from 'lucide-react';
import { t, useLocale } from '../i18n';
import { ImportProject } from '../project/ImportProject';
import { ManuscriptDialog } from '../project/ManuscriptDialog';
import { Presence } from '../components/Presence';
import { lazy, Suspense, useEffect, useMemo } from 'react';
import type { Workspace } from './useWorkspace';
import { choosePath } from './choosePath';
import { native } from '../platform/client';
import { ProjectCatalog } from '../project/ProjectCatalog';
import { ExternalConflict } from '../project/ExternalConflict';
import { Preparation } from '../project/Preparation';
import { Preferences } from './Preferences';
import { WriterProfile } from '../profile/WriterProfile';
import { Dialog } from '../components/Dialog';
import type { SmartTag } from '../contracts/smartTags';
import { TagManager } from '../tags/TagManager';
const Library = lazy(() => import('../sources/Library').then((m) => ({ default: m.Library })));

const Export = lazy(() => import('../export/Export').then((m) => ({ default: m.Export })));

function LoadingNotice({ onLoading }: { onLoading?: (loading: boolean) => void }) {
  useEffect(() => {
    onLoading?.(true);
    return () => onLoading?.(false);
  }, [onLoading]);
  return null;
}

export function WorkspaceDialogs({
  workspace,
  onMemory,
  onLoading,
  onNotice,
  onTagFilter,
  onCloseManuscriptFilter,
  onTagProperties,
  goalProgress,
}: {
  workspace: Workspace;
  onLoading?: (loading: boolean) => void;
  onNotice?: (message: string, tone?: 'info' | 'success' | 'error') => void;
  onMemory?: () => void;
  onTagFilter?: (id: string) => void;
  onCloseManuscriptFilter: () => void;
  onTagProperties: (section: string, node: null, tag: string) => void;
  goalProgress: string;
}) {
  useLocale();
  const {
    surface,
    doc,
    close,
    fail,
    setSourceVersion,
    setProgress,
    selected,
    update,
    p,
    active,
    setNewProject,
  } = workspace;
  // Keep unsaved tag forms only for this open document and branch.
  const tagDrafts = useMemo(() => new Map<string, SmartTag>(), [p?.path, p?.activeBranch, doc.session]);
  if (!p) return null;
  return (
    <Suspense fallback={<LoadingNotice onLoading={onLoading} />}>
      {surface === 'profile' && (
        <WriterProfile
          activity={workspace.writingActivity}
          goalProgress={goalProgress}
          project={p}
          selected={selected}
          onClose={close}
          onResume={() => {
            close();
            workspace.setHistoryMode(false);
            onCloseManuscriptFilter();
          }}
          onError={fail}
          onNavigate={workspace.setSurface}
        />
      )}
      {surface === 'tags' && (
        <TagManager
          key={doc.session}
          drafts={tagDrafts}
          project={p}
          onError={fail}
          onOperation={async (operation) => {
            const context = workspace.editor.current?.context(),
              path = p.path;
            const previous =
              operation.action === 'assign' && !operation.node
                ? doc.ref.current?.sections.find((section) => section.id === operation.section)
                    ?.tagIds
                : undefined;
            await doc.tagOperation(operation);
            if (
              operation.action === 'assign' &&
              !operation.node &&
              doc.ref.current?.path === path
            ) {
              const tag = doc.ref.current.smartTags?.find(
                (tag) =>
                  tag.properties?.length &&
                  operation.tagIds.includes(tag.id) &&
                  !previous?.includes(tag.id),
              );
              if (tag) {
                close();
                workspace.setHistoryMode(false);
                onCloseManuscriptFilter();
                onTagProperties(operation.section, null, tag.id);
                return;
              }
            }
            if (context && doc.ref.current?.path === path)
              requestAnimationFrame(() => {
                if (doc.ref.current?.path === path)
                  workspace.editor.current?.restoreContext(context);
              });
          }}
          onClose={close}
          onFilter={onTagFilter}
        />
      )}
      <Presence>
        {surface === 'import' && (
          <ImportProject
            projectPath={p.path}
            onClose={close}
            onOpen={workspace.activate}
            beforeImport={doc.flush}
          />
        )}
      </Presence>
      <Presence>
        {surface === 'manuscript' && workspace.manuscriptSelection && (
          <ManuscriptDialog workspace={workspace} />
        )}
      </Presence>
      {surface === 'preferences' && (
        <Preferences
          project={p}
          externalChanges={p.conflicts?.length ? p.conflicts.map(id => (
            <ExternalConflict key={id} compact doc={doc} id={id} onResolved={next =>
              workspace.setError(message => message === 'EXTERNAL:' + id
                ? (next ? 'EXTERNAL:' + next : '') : message)
            } />
          )) : undefined}
          flush={doc.flush}
          onError={fail}
          onNotice={onNotice}
          theme={workspace.appearance.theme}
          onTheme={workspace.appearance.change}
          onExport={() => workspace.setSurface('export')}
          onHistory={() => workspace.setSurface('history')}
          onTags={() => workspace.setSurface('tags')}
          sources={
            <>
              <Library
                key={p.path}
                projectPath={p.path}
                onNotice={onNotice}
                onNoteActivity={workspace.activity.record}
                embedded
                onClose={close}
                onError={fail}
                onRefresh={() => setSourceVersion((v) => v + 1)}
                onIndexProgress={setProgress}
                onBusy={(v) => {
                  if (!v) setProgress(null);
                }}
              />
            </>
          }
          value={doc.settings}
          onChange={doc.configure}
          onClose={close}
          enrichmentError={workspace.enrichmentError}
        />
      )}
      <Presence>
        {surface === 'sources' && (
          <Library
            key={p.path}
            projectPath={p.path}
            onNotice={onNotice}
            onNoteActivity={workspace.activity.record}
            onMemory={
              onMemory
                ? () => {
                    close();
                    onMemory();
                  }
                : undefined
            }
            onClose={close}
            onError={fail}
            onRefresh={() => setSourceVersion((v) => v + 1)}
            onIndexProgress={setProgress}
            onBusy={(v) => {
              if (!v) setProgress(null);
            }}
          />
        )}
      </Presence>
      <Presence>
        {surface === 'prepare' && selected && (
          <Preparation
            onNoteActivity={workspace.activity.record}
            projectPath={p.path}
            key={JSON.stringify([p.path, selected.id])}
            section={selected}
            onClose={close}
            onSave={update}
          />
        )}
      </Presence>
      <Presence>
        {surface === 'export' && (
          <Export
            project={p}
            active={active}
            flush={doc.flush}
            onClose={close}
            job={workspace.exportJob}
          />
        )}
      </Presence>
      <Presence>
        {surface === 'projects' && (
          <Dialog key={p.path} title={t('Vos projets')} onClose={close}>
            <div className="library-toolbar">
              <button
                onClick={() => {
                  close();
                  void doc.flush().then(() => {
                    if (doc.ref.current?.path === p.path && doc.ref.current.activeBranch === p.activeBranch)
                      setNewProject(true);
                  }).catch(fail);
                }}
              >
                <Plus size={16} aria-hidden="true" />
                {t('Créer un projet')}
              </button>
              {native && (
                <button
                  onClick={async () => {
                    try {
                      const path = await choosePath('open', {
                        title: t('Ouvrir un projet ariane'),
                      });
                      if (typeof path === 'string') await workspace.openProject(path);
                    } catch (e) {
                      fail(e);
                    }
                  }}
                >
                  <FolderOpen size={16} aria-hidden="true" />
                  {t('Ouvrir un dossier…')}
                </button>
              )}
            </div>
            <ProjectCatalog
              currentPath={p.path}
              onOpen={(path) => path === p.path ? close() : workspace.openProject(path)}
              onError={fail}
            />
          </Dialog>
        )}
      </Presence>
    </Suspense>
  );
}
