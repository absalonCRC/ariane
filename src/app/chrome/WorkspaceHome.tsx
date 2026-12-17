import { useState, type ComponentProps, type ReactNode } from 'react';
import { ViewTitleCapsule } from '../../components/ViewTitleCapsule';
import { WindowDragRegion } from '../../components/WindowDragRegion';
import { WorkspaceScreenHost } from '../../components/WorkspaceScreen';
import { t } from '../../i18n';
import { Welcome } from '../Welcome';
import type { useWorkspacePages } from '../workspace/useWorkspacePages';

type Props = Omit<ComponentProps<typeof Welcome>, 'hidden'> & {
  pages: Pick<
    ReturnType<typeof useWorkspacePages>,
    'pageHostContext' | 'setHomeInboxListHost' | 'setInboxOpen' | 'captureOpen' | 'drawer'
  >;
  inbox: ReactNode;
};

export function WorkspaceHome({ pages, inbox, onReturn, ...welcome }: Props) {
  // The manuscript stays mounted behind the home screen and owns its own page outlet.
  const [target, setTarget] = useState<HTMLElement | null>(null);
  return (
    <WorkspaceScreenHost value={{ ...pages.pageHostContext, target }}>
      <WindowDragRegion onError={welcome.onError} />
      <Welcome {...welcome} hidden={pages.captureOpen} onReturn={inbox ? undefined : onReturn} />
      {inbox && (
        <>
          <aside
            className="binder inbox-home-sidebar"
            aria-label={t('Boîte de réception')}
            hidden={pages.drawer && pages.captureOpen}
          >
            <header className="inbox-home-heading">
              <h2>{t('Boîte de réception')}</h2>
              <button onClick={() => pages.setInboxOpen(false)}>{t('Fermer')}</button>
            </header>
            <div className="library-scroll inbox-sidebar" ref={pages.setHomeInboxListHost} />
          </aside>
          <main
            className={'workspace-page-layout' + (pages.drawer ? '' : ' sidebar-open')}
            ref={setTarget}
            hidden={!pages.captureOpen}
          >
            {pages.captureOpen && (
              <ViewTitleCapsule view={{ title: t('Capture rapide'), home: true }} />
            )}
          </main>
        </>
      )}
      {inbox}
    </WorkspaceScreenHost>
  );
}
