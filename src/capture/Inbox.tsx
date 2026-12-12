import { useEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { WorkspaceScreen } from '../components/WorkspaceScreen';
import {
  ArchiveRestore,
  FolderInput,
  FolderOpen,
  Inbox as InboxIcon,
  PenLine,
  Plus,
  Search,
} from 'lucide-react';
import { CaptureDocument } from './CaptureDocument';
import { CaptureOrigin } from './CaptureOrigin';
import { t, useLocale, localeTag } from '../i18n';
import { native, request } from '../platform/client';
import { choosePath } from '../app/choosePath';
import type { InboxCapture, CaptureTransfer, InboxChange } from '../contracts/inbox';
import { beginCaptureDrag, endCaptureDrag } from './drag';
import type { HistoryState } from '../contracts/history';
import type { Project, ProjectEntry } from '../contracts/project';
export function Inbox({
  project,
  branchName,
  branches,
  onBranch,
  selectedId,
  onSelection,
  onClose,
  onOpenProject,
  onCreate,
  onBeforeTransfer,
  onImported,
  onTransferred,
  onError,
  onNotice,
  listTarget,
  returnLabel,
  canInsert = false,
  onCaptureDrag,
  onInsertCapture,
}: {
  project: Project | null;
  branchName?: string;
  branches: HistoryState | null;
  onBranch: (id: string) => Promise<void>;
  selectedId: string | null;
  onSelection: (id: string) => void;
  onClose: () => void;
  onOpenProject: (path: string) => Promise<void>;
  onCreate: () => void;
  onBeforeTransfer: () => Promise<void>;
  onImported: (section: string) => Promise<void>;
  onTransferred: () => Promise<void>;
  onError: (e: unknown) => void;
  onNotice: (message: string) => void;
  listTarget?: HTMLElement | null;
  returnLabel?: string;
  canInsert?: boolean;
  onCaptureDrag?: (active: boolean) => void;
  onInsertCapture?: (text: string) => void;
}) {
  useLocale();
  const [items, setItems] = useState<InboxCapture[]>([]),
    [more, setMore] = useState(false),
    [query, setQuery] = useState(''),
    [filed, setFiled] = useState(false),
    [busy, setBusy] = useState(false),
    [projects, setProjects] = useState<ProjectEntry[]>([]),
    [title, setTitle] = useState('');
  const generation = useRef(0),
    alive = useRef(true),
    pending = useRef<CaptureTransfer | null>(null),
    latestProject = useRef(project);
  latestProject.current = project;
  const fail = (e: unknown) => {
    onError(e);
  };
  const load = async (append = false) => {
    const token = ++generation.current;
    const page = await request('inboxList', { query, filed, offset: append ? items.length : 0 });
    if (alive.current && token === generation.current) {
      setItems((old) => (append ? [...old, ...page.items] : page.items));
      setMore(page.more);
    }
  };
  const latestLoad = useRef(load);
  latestLoad.current = load;
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      generation.current++;
      endCaptureDrag();
    };
  }, []);
  useEffect(() => {
    if (!native) return;
    void load().catch(fail);
  }, [query, filed]);
  useEffect(() => {
    if (!native) return;
    let active = true,
      dispose: (() => void) | undefined;
    void request('projects')
      .then((list) => {
        if (active) setProjects(list);
      })
      .catch(fail);
    void import('@tauri-apps/api/event')
      .then(({ listen }) =>
        listen<InboxChange>('inbox-changed', (e) => {
          if (e.payload.kind !== 'draft' && e.payload.kind !== 'preferences')
            void latestLoad.current().catch(fail);
        }),
      )
      .then((fn) => {
        if (active) dispose = fn;
        else fn();
      })
      .catch(fail);
    return () => {
      active = false;
      dispose?.();
    };
  }, []);
  const opened = useRef<InboxCapture | null>(null);
  const listed = items.find((item) => item.id === selectedId);
  if (listed) opened.current = listed;
  const selected = listed ?? (opened.current?.id === selectedId ? opened.current : null);
  useEffect(() => {
    setTitle(
      selected?.pendingDestination?.title ??
        selected?.text
          .split('\n')
          .find((line) => line.trim())
          ?.slice(0, 120) ??
        '',
    );
    pending.current = null;
  }, [selected?.id]);
  const transfer = async () => {
    if (!selected || !project) return;
    const destination = project;
    setBusy(true);
    try {
      await onBeforeTransfer();
      if (latestProject.current?.path !== destination.path)
        throw Error('Le projet actif a changé.');
      if (!pending.current || pending.current.captureId !== selected.id) {
        const target = await request('inboxTarget', { projectPath: destination.path });
        const previous = selected.pendingDestination;
        if (
          previous &&
          (previous.projectPath !== destination.path ||
            previous.projectId !== target.projectId ||
            previous.branchId !== target.branchId)
        )
          throw Error('Ouvrez la destination et la variante du rangement en attente.');
        pending.current = {
          operationId: previous?.operationId ?? crypto.randomUUID(),
          captureId: selected.id,
          captureRevision: selected.revision,
          projectPath: destination.path,
          ...target,
          title: previous?.title ?? (title.trim() || t('Sans titre')),
        };
      }
      const result = await request('inboxTransfer', { operation: pending.current });
      opened.current = result;
      setItems((old) => old.filter((item) => item.id !== result.id));
      pending.current = null;
      setFiled(true);
      onNotice(
        t(result.mirrorPending ? 'Capture rangée. Copie Markdown à reprendre.' : 'Capture rangée.'),
      );
      await onTransferred();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  const browser = native ? (
    <div>
      <div className="inbox-toolbar">
        <label className="catalog-filter">
          <Search size={16} aria-hidden="true" />
          <input
            aria-label={t('Rechercher une capture')}
            placeholder={t('Rechercher une capture')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="library-tabs binder-toolbar">
          <button aria-pressed={!filed} onClick={() => setFiled(false)}>
            {t('À ranger')}
          </button>
          <button aria-pressed={filed} onClick={() => setFiled(true)}>
            {t('Rangées')}
          </button>
        </div>
        <button
          className="inbox-new"
          disabled={busy}
          onClick={() => void request('captureWindow', { action: 'toggle' }).catch(fail)}
        >
          <PenLine size={15} aria-hidden="true" />
          {t('Nouvelle capture')}
        </button>
      </div>
      <nav className="inbox-list" aria-label={t('Captures')}>
        {!items.length && (
          <p className="inbox-caption" role="status">
            {query.trim() ? t('Aucun résultat') : t('Aucune capture ici pour le moment.')}
          </p>
        )}
        {items.map((item) => (
          <div className="inbox-row" key={item.id}>
            <button
              aria-current={item.id === selectedId}
              disabled={busy}
              draggable={canInsert && !busy}
              onDragStart={(event) => {
                if (!canInsert || busy || !project) {
                  event.preventDefault();
                  return;
                }
                beginCaptureDrag(
                  {
                    text: item.text,
                    projectPath: project.path,
                    branch: branches?.activeBranch ?? project.activeBranch ?? 'main',
                  },
                  event.dataTransfer,
                );
                // Release the narrow-screen overlay before the native drag begins.
                flushSync(() => onCaptureDrag?.(true));
              }}
              onDragEnd={() => {
                endCaptureDrag();
                onCaptureDrag?.(false);
              }}
              onClick={() => {
                opened.current = item;
                onSelection(item.id);
              }}
            >
              <span>
                {item.text.slice(0, 160).replace(/[\uD800-\uDBFF]$/, '') || t('Sans titre')}
              </span>
              <small>
                <time dateTime={item.updatedAt}>
                  {new Date(item.updatedAt).toLocaleString(localeTag(), {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </time>
              </small>
            </button>
            {canInsert && onInsertCapture && (
              <button
                className="inbox-insert icon-button"
                aria-label={t('Insérer « {0} » dans le texte', {
                  0:
                    item.text
                      .split('\n')
                      .find((line) => line.trim())
                      ?.slice(0, 60) || t('Sans titre'),
                })}
                disabled={busy}
                onClick={() => onInsertCapture(item.text)}
              >
                <Plus size={15} aria-hidden="true" />
              </button>
            )}
          </div>
        ))}
        {more && (
          <button onClick={() => void load(true).catch(fail)}>{t('Afficher davantage')}</button>
        )}
      </nav>
    </div>
  ) : (
    <p className="inbox-unavailable">
      <InboxIcon size={24} strokeWidth={1.5} aria-hidden="true" />
      {t('La capture globale est disponible dans l’application macOS.')}
    </p>
  );
  return (
    <>
      {listTarget && createPortal(browser, listTarget)}
      {selected && (
        <WorkspaceScreen
          busy={busy}
          title={t('Capture rapide')}
          subtitle={new Date(selected.updatedAt).toLocaleString(localeTag(), {
            dateStyle: 'long',
            timeStyle: 'short',
          })}
          returnLabel={returnLabel}
          onClose={() => {
            if (!busy) onClose();
          }}
          onError={onError}
          className="inbox-screen"
        >
          <CaptureDocument key={selected.id} text={selected.text} />
          {selected.source && (
            <CaptureOrigin
              key={selected.id + ':source'}
              id={selected.id}
              source={selected.source}
              onError={fail}
            />
          )}
          <div className="inbox-filing">
            {selected.destination ? (
              <>
                <p className="inbox-caption">
                  {t('Rangée dans : {0}', { 0: selected.destination.projectPath })}
                </p>
                <button
                  disabled={busy}
                  onClick={() =>
                    void onOpenProject(selected.destination!.projectPath)
                      .then(() => onImported(selected.destination!.sectionId))
                      .catch(fail)
                  }
                >
                  <FolderOpen size={16} aria-hidden="true" />
                  {t('Rejoindre le texte')}
                </button>
              </>
            ) : (
              <>
                <p className="inbox-caption">
                  {project
                    ? t('Destination : {0} · {1}', {
                        0: project.name,
                        1: branchName || t('Texte principal'),
                      })
                    : t('Ouvrez ou créez un projet pour ranger cette capture.')}
                </p>
                {selected.pendingDestination && (
                  <p className="inbox-caption">
                    {t('Rangement à reprendre : {0} · {1}', {
                      0: selected.pendingDestination.projectPath,
                      1: selected.pendingDestination.branchId,
                    })}{' '}
                    <button
                      disabled={busy}
                      onClick={() =>
                        void onOpenProject(selected.pendingDestination!.projectPath).catch(fail)
                      }
                    >
                      {t('Ouvrir la destination')}
                    </button>
                  </p>
                )}
                <div className="inbox-fields">
                  <label className="inbox-title">
                    {t('Titre')}
                    <input
                      aria-label={t('Titre de la capture')}
                      value={title}
                      disabled={busy || !!selected.pendingDestination}
                      onChange={(e) => setTitle(e.target.value)}
                    />
                  </label>
                  {branches && (
                    <label>
                      {t('Variante de destination')}{' '}
                      <select
                        aria-label={t('Variante de destination')}
                        value={branches.activeBranch}
                        disabled={busy}
                        onChange={(e) => {
                          setBusy(true);
                          void onBranch(e.target.value)
                            .catch(fail)
                            .finally(() => setBusy(false));
                        }}
                      >
                        {branches.branches.map((branch) => (
                          <option key={branch.id} value={branch.id}>
                            {branch.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
                <div className="inbox-actions">
                  <button
                    className="primary"
                    disabled={!project || busy}
                    onClick={() => void transfer()}
                  >
                    {selected.pendingDestination ? (
                      <ArchiveRestore size={16} aria-hidden="true" />
                    ) : (
                      <FolderInput size={16} aria-hidden="true" />
                    )}
                    {t(
                      selected.pendingDestination
                        ? 'Reprendre le rangement'
                        : 'Ranger dans ce projet',
                    )}
                  </button>
                  <select
                    aria-label={t('Choisir un projet')}
                    value=""
                    disabled={busy}
                    onChange={(e) => {
                      const path = e.target.value;
                      if (path) void onOpenProject(path).catch(fail);
                    }}
                  >
                    <option value="">{t('Choisir un projet')}</option>
                    {projects
                      .filter((p) => p.available)
                      .map((p) => (
                        <option key={p.path} value={p.path}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                  <button
                    disabled={busy}
                    onClick={() =>
                      void choosePath('open', { title: t('Ouvrir un projet') })
                        .then((path) => (path ? onOpenProject(path) : undefined))
                        .catch(fail)
                    }
                  >
                    <FolderOpen size={15} aria-hidden="true" />
                    {t('Parcourir…')}
                  </button>
                  <button disabled={busy} onClick={onCreate}>
                    <Plus size={15} aria-hidden="true" />
                    {t('Créer un projet')}
                  </button>
                </div>
                <p className="inbox-caption">
                  {t('Le texte sera ajouté hors du manuscrit. La capture originale est conservée.')}
                </p>
              </>
            )}
          </div>
        </WorkspaceScreen>
      )}
    </>
  );
}
