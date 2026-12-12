import { ChevronRight } from 'lucide-react';
import { t } from '../../i18n';
import { ariaShortcut } from '../../i18n/shortcut';
import { trackSidebarPointer } from '../../project/sidebarPointer';
import type { Command } from '../Palette';
import { useLayoutEffect } from 'react';
import { Presence } from '../../components/Presence';
import { SidebarDock } from '../../components/SidebarDock';
import type { ProjectController } from '../../project/useProject';
import { Binder } from '../../project/Binder';
import { BinderActions } from '../../project/BinderActions';
import type { BinderProps } from '../../project/binder/types';
import type { useWorkspacePages } from '../workspace/useWorkspacePages';
import type { Workspace } from '../useWorkspace';

export function SidebarTrigger({ command, onOpen }: { command?: Command; onOpen: () => void }) {
  const binderHint = [t('Bibliothèque'), command?.detail].filter(Boolean).join(' · ');
  return (
    <button
      className="edge-trigger"
      aria-label={t('Déplier le classeur')}
      data-hint={binderHint}
      aria-keyshortcuts={ariaShortcut(command?.shortcut)}
      data-hint-placement="sidebar-edge"
      aria-description={binderHint}
      aria-controls="project-sidebar"
      aria-expanded={false}
      onClick={onOpen}
      onPointerMove={trackSidebarPointer}
    >
      <ChevronRight size={17} strokeWidth={1.5} aria-hidden="true" />
    </button>
  );
}

type Props = Pick<
  BinderProps,
  | 'project'
  | 'active'
  | 'historyMode'
  | 'busy'
  | 'onOperation'
  | 'onOpenProject'
  | 'sourceVersion'
  | 'reveal'
  | 'onRevealed'
  | 'onAdd'
  | 'creation'
  | 'creationTitle'
  | 'onCreationTitle'
  | 'onConfirmCreation'
  | 'onCancelCreation'
  | 'onMove'
> &
  Pick<
    Workspace,
    'binder' | 'setBinder' | 'appearance' | 'setSurface' | 'fail' | 'read' | 'select' | 'update'
  > & {
    pages: Pick<
      ReturnType<typeof useWorkspacePages>,
      'inboxOpen' | 'setInboxOpen' | 'openInbox' | 'setInboxListHost' | 'pageSurface' | 'closePage' | 'selectFromChrome' | 'captureDragging' | 'setCaptureDragging'
    >;
    focusActive: boolean;
    drawerOpen: boolean;
    doc: Pick<ProjectController, 'ref' | 'settings' | 'configure' | 'settingsRef' | 'flush'>;
  };
export function WorkspaceSidebar({
  binder,
  focusActive,
  drawerOpen,
  setBinder,
  appearance,
  pages,
  setSurface,
  doc,
  read,
  fail,
  select,
  update,
  ...tree
}: Props) {
  const { closePage, setInboxOpen } = pages;
  useLayoutEffect(() => {
    if (drawerOpen && document.activeElement === document.body)
      document.querySelector<HTMLElement>('.binder-edge-trigger')?.focus({ preventScroll: true });
  }, [drawerOpen]);
  const closeBinder = () => {
    const focused = document.activeElement;
    pages.setCaptureDragging(false);
    setBinder(false);
    if (
      focused instanceof HTMLElement &&
      (focused.matches('.binder-edge-trigger') || (drawerOpen && focused.closest('#project-sidebar')))
    ) {
      focused.blur();
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>('.edge-trigger[aria-controls="project-sidebar"]')
          ?.focus({ preventScroll: true }),
      );
    }
  };
  return (
    <>
      {drawerOpen && (
        <div className="binder-scrim" data-capture-drag={pages.captureDragging || undefined}
          aria-hidden="true" onClick={closeBinder} />
      )}
      <SidebarDock
        expanded={binder}
        themeOnly={focusActive}
        dark={appearance.dark}
        busy={tree.busy}
        onToggleTheme={() => appearance.change(appearance.dark ? 'light' : 'dark')}
      >
        <BinderActions
          currentSurface={pages.inboxOpen ? 'inbox' : pages.pageSurface}
          historyMode={tree.historyMode}
          trash={doc.settings.libraryView === 'trash'}
          onSurface={(surface) => {
            setInboxOpen(false);
            setSurface(surface);
          }}
          onTrash={() => {
            closePage();
            doc.configure({ libraryView: 'trash' });
            setBinder(true);
          }}
        />
      </SidebarDock>
      <Presence kind="sidebar">
        {binder && (
          <Binder
            key={tree.project.path}
            {...tree}
            continuous={doc.settings.continuous}
            inbox={{
              active: pages.inboxOpen,
              open: pages.openInbox,
              close: closePage,
              listHost: pages.setInboxListHost,
            }}
            drawer={drawerOpen}
            footerTarget={null}
            onConfigure={doc.configure}
            onError={fail}
            onReadSource={(source) => {
              closePage();
              if (drawerOpen) setBinder(false);
              void read(source);
            }}
            onSelect={(id) => void pages.selectFromChrome(id, { closeDrawer: drawerOpen })}
            onSurface={(s) => {
              setInboxOpen(false);
              setSurface(s);
              if (!['history', 'preferences', 'profile', 'tags', 'entities'].includes(s))
                setBinder(false);
            }}
            onClose={closeBinder}
            onRename={async (id, title) => {
              try {
                await doc.flush();
                const section = doc.ref.current?.sections.find((section) => section.id === id);
                if (section) await update({ ...section, title });
              } catch (error) {
                fail(error);
              }
            }}
            onPrepare={async (id) => {
              await select(id);
              if (doc.settingsRef.current.active === id) {
                setSurface('prepare');
                setBinder(false);
              }
            }}
            onContinuous={() =>
              void pages.selectFromChrome(tree.active || '', { continuous: true, closeDrawer: drawerOpen })
            }
          />
        )}
      </Presence>
    </>
  );
}
