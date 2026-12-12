import type { ComponentProps, ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { ViewTitleCapsule } from '../../components/ViewTitleCapsule';
import { WindowDragRegion } from '../../components/WindowDragRegion';
import { WorkspaceScreenHost } from '../../components/WorkspaceScreen';
import { t } from '../../i18n';
import { Welcome } from '../Welcome';
import type { useWorkspacePages } from '../workspace/useWorkspacePages';

type Props = Omit<ComponentProps<typeof Welcome>, 'hidden'> & {
  pages: Pick<ReturnType<typeof useWorkspacePages>,
    'pageHostContext' | 'setPageHost' | 'setInboxListHost' | 'setInboxOpen' | 'captureOpen' | 'drawer'>;
  inbox: ReactNode;
  onReturn?: () => void;
};

export function WorkspaceHome({ pages, inbox, onReturn, ...welcome }: Props) {
  return (
    <WorkspaceScreenHost value={pages.pageHostContext}>
      <WindowDragRegion onError={welcome.onError} />
      <Welcome {...welcome} hidden={pages.captureOpen} />
      {inbox && (
        <>
          <aside className="binder inbox-home-sidebar" aria-label={t('Boîte de réception')}
            hidden={pages.drawer && pages.captureOpen}>
            <header className="inbox-home-heading">
              <h2>{t('Boîte de réception')}</h2>
              <button onClick={() => pages.setInboxOpen(false)}>{t('Fermer')}</button>
            </header>
            <div className="library-scroll inbox-sidebar" ref={pages.setInboxListHost} />
          </aside>
          <main className={'workspace-page-layout' + (pages.drawer ? '' : ' sidebar-open')}
            ref={pages.setPageHost} hidden={!pages.captureOpen}>
            {pages.captureOpen && <ViewTitleCapsule view={{ title: t('Capture rapide'), home: true }} />}
          </main>
        </>
      )}
      {inbox}
      {onReturn && !inbox && (
        <button className="return-project" onClick={onReturn} aria-label={t('Revenir au projet')}>
          <ArrowLeft size={15} aria-hidden="true" />
          <span>{t('Revenir au projet')}</span>
        </button>
      )}
    </WorkspaceScreenHost>
  );
}
