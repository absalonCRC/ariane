import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { InboxChange } from '../../contracts/inbox';
import type { EditorHandle } from '../../editor/types';
import { native } from '../../platform/client';
import { loadGlobalShortcut } from '../commands/shortcuts';
import type { Surface } from './types';
import { isWorkspaceNarrow, narrowWorkspaceQuery } from './viewport';

interface PagesInput {
  project: { path: string } | null;
  newProject: boolean;
  surface: Surface;
  historyMode: boolean;
  paletteOpen: boolean;
  editor: RefObject<EditorHandle | null>;
  setBinder: (open: boolean) => void;
  setSurface: (next: Surface) => void;
  close: () => void;
  select: (id: string, continuous?: boolean) => Promise<boolean>;
  fail: (error: unknown) => void;
}
export function useWorkspacePages({
  project,
  newProject,
  surface,
  historyMode,
  paletteOpen,
  editor,
  setBinder,
  setSurface,
  close,
  select,
  fail,
}: PagesInput) {
  const [inboxOpen, setInboxOpen] = useState(false);
  const [captureDragging, setCaptureDragging] = useState(false);
  const [inboxSelection, setInboxSelection] = useState<string | null>(null);
  const resumeInbox = useRef(false);
  const pageSurface =
    surface === 'profile' ||
    surface === 'preferences' ||
    surface === 'tags' ||
    surface === 'entities'
      ? surface
      : null;
  const captureOpen = inboxOpen && !!inboxSelection;
  const pageActive = !!project && !newProject && (!!pageSurface || captureOpen);
  const [drawer, setDrawer] = useState(isWorkspaceNarrow);
  useLayoutEffect(() => {
    const media = window.matchMedia?.(narrowWorkspaceQuery);
    if (!media) return;
    const update = () => setDrawer(media.matches);
    update();
    media.addEventListener?.('change', update);
    return () => media.removeEventListener?.('change', update);
  }, []);
  useLayoutEffect(() => {
    // A resize can otherwise leave the open search field behind an inert drawer.
    if (drawer && (paletteOpen || pageActive || (historyMode && !inboxOpen))) setBinder(false);
  }, [drawer, paletteOpen, pageActive, pageSurface, historyMode, inboxOpen, setBinder]);
  const [pageHost, setPageHost] = useState<HTMLElement | null>(null);
  const [inboxListHost, setInboxListHost] = useState<HTMLDivElement | null>(null);
  const [homeInboxListHost, setHomeInboxListHost] = useState<HTMLDivElement | null>(null);
  const pageReturnFocus = useRef<HTMLElement | null>(null);
  const creatingFrom = useRef<string | null>(null);
  useLayoutEffect(() => {
    const previous = creatingFrom.current;
    creatingFrom.current = newProject ? (project?.path ?? null) : null;
    if (newProject || !previous || captureOpen || resumeInbox.current) return;
    if (previous !== project?.path) {
      pageReturnFocus.current = null;
      return;
    }
    if (document.activeElement !== document.body) return;
    if (pageSurface) {
      pageHost?.querySelector<HTMLElement>('.workspace-page')?.focus({ preventScroll: true });
    } else if (historyMode) {
      const target =
        document.querySelector<HTMLElement>('.history-capture input') ??
        document.querySelector<HTMLElement>('.history-tabs button[aria-current]');
      target?.focus({ preventScroll: true });
    } else if (surface === 'none') editor.current?.focus();
  }, [newProject, project?.path, pageSurface, pageHost, surface, historyMode, captureOpen, editor]);
  const [pageBusy, setPageBusy] = useState(false);
  const pageBusyRef = useRef(false);
  pageBusyRef.current = pageBusy;
  const pageHostContext = useMemo(
    () => ({ target: pageHost, returnFocus: pageReturnFocus, onBusy: setPageBusy }),
    [pageHost],
  );
  const openInbox = useCallback(() => {
    if (pageBusyRef.current || document.documentElement.dataset.flushing) return;
    setSurface('none');
    setInboxOpen(true);
    setBinder(true);
  }, [setBinder, setSurface]);
  useLayoutEffect(() => {
    if (inboxOpen && project && !newProject) setBinder(true);
  }, [inboxOpen, project?.path, newProject, setBinder]);
  const closeCapture = () => setInboxSelection(null);
  const finishCaptureDrag = () => {
    setCaptureDragging(false);
    if (isWorkspaceNarrow()) setBinder(false);
  };
  const insertCapture = (text: string) => {
    const target = editor.current;
    if (!target?.insertCapture(text)) return;
    finishCaptureDrag();
    if (isWorkspaceNarrow())
      requestAnimationFrame(() => {
        if (editor.current === target) target.focus();
      });
  };
  const selectCapture = (id: string) => {
    setInboxSelection(id);
    if (isWorkspaceNarrow()) setBinder(false);
  };
  const closePage = () => {
    if (pageBusy) return;
    setInboxOpen(false);
    if (pageSurface) close();
  };
  const selectFromChrome = async (
    id: string,
    {
      continuous = false,
      closeDrawer = false,
    }: { continuous?: boolean; closeDrawer?: boolean } = {},
  ) => {
    if (pageBusy) return;
    closePage();
    if ((await select(id, continuous)) && closeDrawer && isWorkspaceNarrow()) {
      setBinder(false);
      requestAnimationFrame(() => {
        if (document.activeElement === document.body) editor.current?.focus();
      });
    }
  };
  useLayoutEffect(() => {
    if (newProject || pageActive || captureOpen || !pageReturnFocus.current) return;
    const previous = pageReturnFocus.current;
    pageReturnFocus.current = null;
    const current = document.activeElement;
    if (
      current !== document.body &&
      current instanceof HTMLElement &&
      !current.closest('.workspace-page')
    )
      return;
    const destination =
      previous !== document.body && previous.isConnected && !previous.closest('[hidden], [inert]')
        ? previous
        : editor.current;
    if (destination instanceof HTMLElement) destination.focus({ preventScroll: true });
    else destination?.focus();
  }, [pageActive, captureOpen, newProject]);
  useEffect(() => {
    if (!inboxOpen && !resumeInbox.current) {
      setCaptureDragging(false);
      setInboxSelection(null);
    }
  }, [inboxOpen]);
  useEffect(() => {
    setCaptureDragging(false);
  }, [project?.path, newProject]);
  useEffect(() => {
    if (surface !== 'none') setInboxOpen(false);
  }, [surface]);
  useEffect(() => {
    if (historyMode) setInboxOpen(false);
  }, [historyMode]);
  useEffect(() => {
    window.addEventListener('ariane-inbox-open', openInbox);
    let active = true;
    const cleanups: (() => void)[] = [];
    const add = (fn: () => void) => {
      if (active) cleanups.push(fn);
      else fn();
    };
    if (native)
      void import('@tauri-apps/api/event')
        .then(async ({ listen }) => {
          add(
            await listen<string>('app-command', (e) => {
              if (e.payload === 'inbox-open') openInbox();
            }),
          );
          add(
            await listen<InboxChange>('inbox-changed', (e) => {
              if (e.payload.kind === 'preferences' || e.payload.kind === 'restore')
                void loadGlobalShortcut().catch(fail);
            }),
          );
        })
        .catch(fail);
    if (native) void loadGlobalShortcut().catch(fail);
    return () => {
      active = false;
      cleanups.forEach((fn) => fn());
      window.removeEventListener('ariane-inbox-open', openInbox);
    };
  }, [openInbox, fail]);
  useEffect(() => {
    if (resumeInbox.current && !newProject && project) {
      resumeInbox.current = false;
      openInbox();
    }
  }, [newProject, project?.path, openInbox]);
  return {
    drawer,
    pageActive,
    pageSurface,
    pageBusy,
    pageHostContext,
    setPageHost,
    closePage,
    selectFromChrome,
    inboxOpen,
    setInboxOpen,
    captureDragging,
    setCaptureDragging,
    finishCaptureDrag,
    insertCapture,
    openInbox,
    closeCapture,
    captureOpen,
    inboxListHost: !project || newProject ? homeInboxListHost : inboxListHost,
    setInboxListHost,
    setHomeInboxListHost,
    inboxSelection,
    selectCapture,
    resumeAfterCreation: () => {
      resumeInbox.current = true;
      setInboxOpen(false);
    },
  };
}
