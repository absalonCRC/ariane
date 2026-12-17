import {
  matchesSceneSplit,
  sceneSplitPreview,
  type SceneSplitPreview,
} from '../project/splitPreview';
import { nextBlank } from '../project/writingAids';
import { useWritingActivity } from '../profile/useWritingActivity';
import { useNoteActivity } from '../notes/useNoteActivity';
import { useWorkspaceCommands } from './commands/useWorkspaceCommands';
import { createSourceActions } from '../sources/actions';
import { createProjectOperations } from '../project/operations';
import { t, useLocale } from '../i18n';
import { useTheme } from './useTheme';
import { type DocumentRole } from '../contracts/library';
import type { PanelOrigin } from '../components/useSharedPanel';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { request, native } from '../platform/client';
import type { Annotation, DocumentAnchor } from '../contracts/annotations';
import type { AnnotationDraft, AnnotationTarget } from '../project/annotations';
import type { Project, Section } from '../contracts/project';
import type { DocumentPosition } from '../contracts/writingSession';
import type { Source } from '../contracts/sources';
import type { ProjectSwitch, Surface } from './workspace/types';
import { isWorkspaceNarrow } from './workspace/viewport';
import { useProject } from '../project/useProject';
import { manuscriptSections, scenesFor, sectionPath } from '../project/tree';
import type { EditorHandle, VisibleText } from '../editor/Editor';
import type { IndexProgress } from '../sources/Library';
import { useNativeClose } from './useNativeClose';
import { useExport } from '../export/useExport';
import { useVaultSearch } from '../sources/useVaultSearch';
import type { ManuscriptLocation } from '../sources/occurrences';
import { useEnrichment } from '../enrichment/useEnrichment';
import { usePassageSuggestions } from '../enrichment/usePassageSuggestions';
import { marginGroups } from '../sources/marginGroups';
export function useWorkspace(beforeLeave?: () => Promise<void>) {
  useLocale();
  const appearance = useTheme();
  const [error, setError] = useState('');
  const fail = useCallback((e: unknown) => setError(String(e)), []);
  const doc = useProject(fail);
  const exportJob = useExport(doc.ref, doc.generation);
  const writingActivity = useWritingActivity(fail);
  function recordWritingEdit(delta: number, sectionIds: Set<string>) {
    writingActivity.record(delta);
    const { sessionClosed, sessionWords, sessionWrittenChapters } = doc.settingsRef.current;
    if (sessionClosed) return;
    const sections = doc.ref.current?.sections ?? [];
    const chapters = new Set(sessionWrittenChapters ?? []);
    for (const id of sectionIds) {
      const scene = sections.find((section) => section.id === id);
      const chapter = sectionPath(sections, scene).find((section) => section.kind === 'chapter');
      if (chapter) chapters.add(chapter.id);
    }
    if (delta || chapters.size !== (sessionWrittenChapters?.length ?? 0))
      doc.stageSettings({
        ...(delta ? { sessionWords: (sessionWords ?? 0) + delta } : {}),
        ...(chapters.size !== (sessionWrittenChapters?.length ?? 0)
          ? { sessionWrittenChapters: [...chapters] }
          : {}),
      });
  }
  const activity = useNoteActivity(doc.project?.path);
  const [annotationsOpen, setAnnotationsOpen] = useState(false);
  const annotationDrafts = useMemo(() => new Map<string, AnnotationDraft>(),
    [doc.project?.path, doc.project?.activeBranch, doc.session]);
  const [annotationTarget, setAnnotationTarget] = useState<AnnotationTarget | null>(null);
  const [splitPreview, setSplitPreview] = useState<
    (SceneSplitPreview & { active: string | null; continuous: boolean }) | null
  >(null);
  const [manuscriptSelection, setManuscriptSelection] =
    useState<ReturnType<EditorHandle['passage']>>(null);
  const [surface, setSurface] = useState<Surface>('none');
  const [historyMode, setHistoryMode] = useState(false);
  const historyModeRef = useRef(historyMode);
  historyModeRef.current = historyMode;
  const [libraryBusy, setLibraryBusy] = useState(false);
  const [libraryNotice, setLibraryNotice] = useState<{ message: string; undo: boolean } | null>(
    null,
  );
  const [revealInBinder, setRevealInBinder] = useState(0);
  const libraryLock = useRef(false);
  const projectSwitch = useRef<ProjectSwitch | null>(null);
  const [binder, setBinder] = useState(false);
  // Versions opens its own navigation without changing the manuscript layout on return.
  const binderBeforeVersions = useRef(binder);
  if (!historyMode) binderBeforeVersions.current = binder;
  const binderBeforeFocus = useRef<boolean | null>(null);
  const [palette, storePalette] = useState<'text' | 'commands' | 'sections' | null>(null);
  const writingOnly = doc.settings.immersiveFocus && surface === 'none' && !historyMode;
  const setPalette: typeof storePalette = useCallback((value) => {
    if (!writingOnly || value === null) storePalette(value);
  }, [writingOnly]);
  useEffect(() => {
    if (!palette || palette === 'sections') setSplitPreview(null);
  }, [palette]);
  const [words, setWords] = useState(0);
  const [sources, setSources] = useState<Source[]>([]);
  const [sourceStatus, setSourceStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [card, setCard] = useState<{ source: Source; top: number; origin?: PanelOrigin; groupId?: string } | null>(
    null,
  );
  const [reader, storeReader] = useState<
    (Source & { reveal?: DocumentAnchor; replacement?: Annotation; resume?: DocumentPosition; restoreFailed?: () => void }) | null
  >(null);
  const readerGeneration = useRef(0);
  const readerId = useRef<string | null>(null);
  const setReader: typeof storeReader = useCallback((value) => {
    readerGeneration.current++;
    if (typeof value !== 'function') {
      readerId.current = value?.id ?? null;
      const position = value && (value.kind === 'PDF' || value.kind === 'Image')
        ? { id: value.id, fingerprint: value.fingerprint, page: value.reveal?.page ?? value.page ?? 1, zoom: 1, top: 0, left: 0 } : null;
      if (position || doc.settingsRef.current.documentPosition) doc.stageSettings({ documentPosition: position });
    }
    storeReader(value);
  }, [doc.stageSettings]);
  const recordDocumentPosition = (path: string, position: DocumentPosition) => {
    if (doc.ref.current?.path === path && readerId.current === position.id)
      doc.stageSettings({ documentPosition: position });
  };
  const beginReaderRequest = useCallback(() => {
    const generation = ++readerGeneration.current;
    const path = doc.ref.current?.path;
    return () => readerGeneration.current === generation && doc.ref.current?.path === path;
  }, [doc.ref]);
  const openSurface = useCallback((value: Surface) => {
    if (value === 'history') {
      setHistoryMode(true);
      setSurface('none');
      setBinder(true);
      setCard(null);
      setReader(null);
      setPalette(null);
    } else setSurface(value);
  }, []);
  const [searchQuery, setSearchQuery] = useState('');
  const [initialSearch, setInitialSearch] = useState('');
  const searching = palette === 'text' && !!searchQuery.trim();
  const setSearch = useCallback((query: string | null) => {
    if (query === null) {
      setPalette(null);
      setSearchQuery('');
      return;
    }
    if (writingOnly) return;
    setInitialSearch(query);
    setSearchQuery(query);
    setPalette('text');
    setHistoryMode(false);
    if (!doc.settingsRef.current.immersiveFocus) {
      if (!historyModeRef.current) setBinder(false);
    }
  }, [setPalette, writingOnly]);
  const [progress, setProgress] = useState<IndexProgress | null>(null);
  const [sourceVersion, setSourceVersion] = useState(0);
  const [enrichmentVersion, setEnrichmentVersion] = useState(0);
  const refreshEnrichment = useCallback(() => setEnrichmentVersion((v) => v + 1), []);
  const enrichmentError = useEnrichment(
    doc.project?.path,
    doc.settings.enrichment,
    doc.status,
    doc.generation,
    sourceVersion,
    refreshEnrichment,
  );
  const [ready, setReady] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [newSection, setNewSection] = useState<{
    parent: string | null;
    kind: Section['kind'];
    role?: DocumentRole;
    after?: string;
  } | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const metadataQueue = useRef<Promise<void>>(Promise.resolve());
  const [menu, setMenu] = useState(false);
  const [newProject, setNewProject] = useState(false);
  const [viewport, setViewport] = useState<VisibleText | null>(null);
  const serial = useRef(0);
  const editor = useRef<EditorHandle>(null);
  const resumeVersions = useRef(false);
  function leaveVersions() {
    resumeVersions.current = true;
    setBinder(binderBeforeVersions.current && !isWorkspaceNarrow());
    setHistoryMode(false);
    setSurface('none');
  }
  useEffect(() => {
    if (historyMode || !resumeVersions.current) return;
    resumeVersions.current = false;
    if (surface !== 'none' || palette || reader || libraryBusy) return;
    editor.current?.focus();
    editor.current?.signalPassage?.();
  }, [historyMode, surface, palette, reader, libraryBusy]);
  const cursor = useRef(0);
  const selectionRequest = useRef(0);
  const memorySessionSaver = useRef<() => Promise<unknown>>(() => Promise.resolve());
  const [pendingPassage, setPendingPassage] = useState<{
    section: string;
    node: string | null;
    quote: string;
    position?: { offset: number; cursor: number };
  } | null>(null);
  const close = useCallback(() => setSurface('none'), []);
  const toggleFocus = useCallback(() => {
    const entering = !doc.settingsRef.current.immersiveFocus;
    if (entering) {
      binderBeforeFocus.current = binder;
      setBinder(false);
      setAnnotationsOpen(false);
      setCard(null);
      setReader(null);
    } else if (binderBeforeFocus.current !== null) {
      setBinder(binderBeforeFocus.current);
      binderBeforeFocus.current = null;
    }
    doc.configure({ immersiveFocus: entering });
    setHistoryMode(false);
    setSurface('none');
    setMenu(false);
    setPalette(null);
    requestAnimationFrame(() => editor.current?.focus());
  }, [binder, doc.configure, setPalette, setReader]);
  const activate = useCallback(
    (p: Project) => {
      binderBeforeFocus.current = null;
      if (doc.ref.current?.path !== p.path) setHistoryMode(false);
      doc.activate(p);
      selectionRequest.current++;
      cursor.current = p.settings.cursor ?? 0;
      setBinder(p.settings.immersiveFocus ? false : (p.settings.binderOpen ?? false));
      setPendingPassage(null);
      setPendingMatch(null);
      serial.current++;
      setViewport(null);
      setAnnotationsOpen(false);
      setAnnotationTarget(null);
      setSources([]);
      setSourceStatus('loading');
      setCard(null);
      readerGeneration.current++;
      readerId.current = null;
      storeReader(null);
      const saved = p.settings.documentPosition;
      if (saved?.id) {
        const current = beginReaderRequest();
        void request('source', { id: saved.id }).then(source => {
          if (!current()) return;
          if ((source.kind === 'PDF' || source.kind === 'Image') && source.fingerprint === saved.fingerprint) {
            readerId.current = source.id;
            storeReader({ ...source, resume: saved, restoreFailed: () => {
              if (current()) setReader(null);
            } });
          } else doc.stageSettings({ documentPosition: null });
        }).catch(() => { if (current()) doc.stageSettings({ documentPosition: null }); });
      }
      setSearch(p.settings.searchText || null);
      setRecovery(p.recovered);
      setError(p.conflicts?.length ? 'EXTERNAL:' + p.conflicts[0] : '');
      setNewProject(false);
      setNewSection(null);
      setNewTitle('');
      setLibraryNotice(null);
      setRevealInBinder(0);
    },
    [doc.activate],
  );
  useEffect(() => {
    void request('bootstrap')
      .then((p) => {
        if (p) activate(p);
      })
      .catch(fail)
      .finally(() => setReady(true));
  }, []);
  useNativeClose(
    doc.checkpoint,
    () =>
      activity.flush().then(() =>
        doc.ref.current
          ? memorySessionSaver.current().then(() =>
              doc.persistSettings({ cursor: cursor.current }, true),
            )
          : Promise.resolve(),
      ),
    fail,
  );
  const p = doc.project;
  // Consume the intent after the new CodeMirror view has mounted, without taking focus from a control.
  const writingTarget = useRef<{ path: string; section?: string } | null>(null);
  function openCreatedProject(project: Project) {
    writingTarget.current = { path: project.path };
    setSurface('none');
    activate(project);
  }
  useEffect(() => {
    const target = writingTarget.current;
    writingTarget.current = null;
    if (target && target.path === p?.path && (!target.section || target.section === doc.settings.active)
      && document.activeElement === document.body) editor.current?.focus();
  }, [p?.path, doc.settings.active, doc.settings.continuous]);
  useEffect(() => {
    if (!p || doc.ref.current?.path !== p.path) return;
    const text = palette === 'text' ? searchQuery : '';
    const saved = doc.settingsRef.current;
    const binderOpen = historyMode ? binderBeforeVersions.current : binder;
    if (text !== (saved.searchText ?? '') || binderOpen !== (saved.binderOpen ?? false))
      doc.stageSettings({ searchText: text, binderOpen });
  }, [p?.path, palette, searchQuery, binder, historyMode, doc.stageSettings]);
  const vaultSearch = useVaultSearch(
    p,
    searching && !/^[#@/]/.test(searchQuery.trim()) ? searchQuery : '',
    sourceVersion,
  );
  const active = p?.sections.some((s) => s.id === doc.settings.active)
    ? doc.settings.active
    : p?.sections.find((s) => s.kind === 'scene')?.id || null;
  const selected = p?.sections.find((s) => s.id === active);
  const scenes = useMemo(
    () => (p ? scenesFor(p.sections, active, doc.settings.continuous) : []),
    [p, active, doc.settings.continuous],
  );
  useEffect(() => {
    if (!native) return;
    let alive = true;
    let dispose: (() => void) | undefined;
    import('@tauri-apps/api/event')
      .then(({ listen }) =>
        listen<{ project?: string; projectPath?: string; changed?: boolean }>('index-finished', (event) => {
          if (alive) {
            setProgress(null);
            const path = event.payload.project ?? event.payload.projectPath;
            if (event.payload.changed !== false && (!path || path === doc.ref.current?.path))
              setSourceVersion((v) => v + 1);
          }
        }),
      )
      .then((f) => {
        if (alive) dispose = f;
        else f();
      });
    return () => {
      alive = false;
      dispose?.();
    };
  }, []);
  useEffect(() => {
    if (!p) return;
    let alive = true;
    const generation = readerGeneration.current;
    const refresh = async () => {
      try {
        if (card) {
          const source = await request('source', { id: card.source.id });
          if (alive) setCard((v) => (v?.source.id === source.id ? { ...v, source } : v));
        }
        if (reader) {
          const source = await request('source', { id: reader.id });
          if (alive)
            storeReader((v) =>
              v?.id === source.id
                ? {
                    ...v,
                    ...source,
                    page: v.page,
                    selectedExcerpt:
                      v.fingerprint === source.fingerprint ? v.selectedExcerpt : undefined,
                  }
                : v,
            );
        }
      } catch (error) {
        if (
          alive &&
          reader &&
          (reader.kind === 'PDF' || reader.kind === 'Image') &&
          readerGeneration.current === generation
        ) {
          setReader(null);
          if (reader.reveal || reader.replacement) setAnnotationsOpen(true);
          fail(error);
        }
      }
    };
    void refresh();
    return () => {
      alive = false;
    };
  }, [p?.path, sourceVersion, enrichmentVersion, doc.settings.enrichment]);
  const select = useCallback(
    async (id: string, continuous = false, origin?: 'source' | 'palette') => {
      if (libraryLock.current) return false;
      try {
        const selection = ++selectionRequest.current;
        const owner = doc.ref.current?.path;
        await doc.checkpoint();
        await memorySessionSaver.current();
        if (selection !== selectionRequest.current || !owner || doc.ref.current?.path !== owner || !doc.ref.current.sections.some(s => s.id === id)) return false;
        const current = doc.settingsRef.current;
        if (origin === 'palette' && (current.active !== id || !!current.continuous !== continuous))
          writingTarget.current = { path: owner, section: id };
        doc.configure({ active: id, continuous, cursor: 0, writingPosition: null, manuscriptScroll: undefined });
        serial.current++;
        if (origin !== 'source') setCard(null);
        if (origin !== 'source') setReader(null);
        setRevealInBinder((v) => v + 1);
        return true;
      } catch {
        return false;
      }
    },
    [doc.checkpoint, doc.configure],
  );
  async function locatePassage(
    section: string,
    node: string | null,
    quote: string,
    position?: { offset: number; cursor: number },
  ) {
    setHistoryMode(false);
    if (!(await select(section, false, 'source'))) return;
    setPendingPassage({ section, node, quote, position });
  }
  useEffect(() => {
    if (!pendingPassage || active !== pendingPassage.section) return;
    const frame = requestAnimationFrame(() => {
      const restored =
        pendingPassage.position &&
        editor.current?.restoreContext({ ...pendingPassage, ...pendingPassage.position });
      if (!restored && (!pendingPassage.node || !editor.current?.revealNode(pendingPassage.node)))
        editor.current?.findText(pendingPassage.quote);
      editor.current?.focus();
      setPendingPassage(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [active, pendingPassage]);
  const [pendingMatch, setPendingMatch] = useState<{ hit: ManuscriptLocation; query: string; marker?: 'source' } | null>(
    null,
  );
  async function locateSourceMatch(hit: ManuscriptLocation, matched: string, marker?: 'source') {
    setHistoryMode(false);
    if (!(await select(hit.section, false, 'source'))) return;
    if (card) {
      setReader(card.source);
      setCard(null);
    }
    setPendingMatch({ hit, query: matched, marker });
    if (!doc.settingsRef.current.immersiveFocus && !isWorkspaceNarrow()) setBinder(true);
  }
  useEffect(() => {
    if (!pendingMatch || active !== pendingMatch.hit.section) return;
    const frame = requestAnimationFrame(() => {
      editor.current?.revealMatch(
        pendingMatch.hit.section,
        pendingMatch.hit.from,
        pendingMatch.query,
        pendingMatch.marker,
      );
      setPendingMatch(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [active, pendingMatch]);
  const onVisible = useCallback((v: VisibleText) => setViewport(v), []);
  const passageSources = usePassageSuggestions(
    p?.path,
    scenes,
    viewport,
    doc.status,
    doc.settings.enrichment,
    doc.settings.depth,
    String(sourceVersion),
    setSources,
    setSourceStatus,
  );
  useEffect(() => {
    if (!native) return;
    let dispose: (() => void) | undefined;
    import('@tauri-apps/api/event')
      .then(({ listen }) => listen<IndexProgress>('index-progress', (e) => setProgress(e.payload)))
      .then((f) => (dispose = f));
    return () => dispose?.();
  }, []);
  useEffect(() => {
    const f = () => {
      if (!doc.ref.current) return;
      doc.stageSettings({ cursor: cursor.current });
      void doc.checkpoint().catch(fail);
    };
    window.addEventListener('blur', f);
    const before = (e: BeforeUnloadEvent) => {
      if (doc.status !== 'saved') {
        e.preventDefault();
        void doc.flush().catch(() => {});
      }
    };
    window.addEventListener('beforeunload', before);
    return () => {
      window.removeEventListener('blur', f);
      window.removeEventListener('beforeunload', before);
    };
  }, [doc.flush, doc.checkpoint, doc.status]);
  const {
    openProject, prepareProjectChange, manuscriptOperation, operate, startCreation, createPage, add, move, update, apply,
  } = createProjectOperations({
    projectSwitch,
    onSceneCreated: (section) => {
      if (p) writingTarget.current = { path: p.path, section };
      if (isWorkspaceNarrow()) setBinder(false);
    },
    beforeSwitch: async () => {
      await beforeLeave?.();
      await activity.flush();
    },
    libraryLock,
    setLibraryBusy,
    doc,
    metadataQueue,
    memorySessionSaver,
    cursor,
    activate,
    setSurface,
    setBinder,
    fail,
    setLibraryNotice,
    setNewSection,
    setNewTitle,
    setSearch,
    newSection,
    newTitle,
    p,
  });
  const { registerCitation, cite, read } = createSourceActions({
    activity,
    editor,
    doc,
    setCard,
    fail,
    setReader,
    beginReaderRequest,
  });
  const [blankTarget, setBlankTarget] = useState<{ project: Project; section: string; from: number } | null>(null);
  async function locateNextBlank() {
    const project = doc.ref.current;
    if (!project || libraryLock.current) return;
    const passage = editor.current?.passage();
    const target = nextBlank(manuscriptSections(project.sections), passage?.section ?? active, passage?.to ?? 0);
    if (!target) {
      fail(t('Aucun blanc dans le manuscrit.'));
      return;
    }
    setHistoryMode(false);
    openSurface('none');
    if (scenes.some((scene) => scene.id === target.section) || await select(target.section)) {
      if (doc.ref.current === project) setBlankTarget({ ...target, project });
    }
  }
  useEffect(() => {
    if (!blankTarget) return;
    const frame = requestAnimationFrame(() => {
      if (doc.ref.current === blankTarget.project &&
        editor.current?.revealBlank(blankTarget.section, blankTarget.from)) editor.current.focus();
      setBlankTarget(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [blankTarget]);
  const landmarkActions = useRef<{ lastEdit: () => void; tomorrow: () => void } | null>(null);
  const commands = useWorkspaceCommands({
    projectSwitch,
    libraryBusy,
    landmarkActions,
    p,
    doc,
    toggleFocus,
    setBinder,
    setPalette,
    setSearch,
    editor,
    locateNextBlank,
    openAnnotations,
    setSurface,
    prepareManuscript,
    openSurface,
    select,
    active,
    createPage,
    selected,
    setNewProject,
    fail,
    libraryLock,
    newProject,
    setCard,
    setReader,
    setMenu,
  });

  function captureSplitPreview(enabled: boolean) {
    const project = doc.ref.current;
    const passage =
      enabled && native && !historyMode && !libraryLock.current ? editor.current?.passage() : null;
    const preview = project && passage ? sceneSplitPreview(project, passage) : null;
    const { active, continuous } = doc.settingsRef.current;
    setSplitPreview(preview && { ...preview, active, continuous });
  }
  function confirmSplitPreview(preview: NonNullable<typeof splitPreview>) {
    const current = () => {
      const { active, continuous } = doc.settingsRef.current;
      return (
        active === preview.active &&
        continuous === preview.continuous &&
        matchesSceneSplit(doc.ref.current, preview)
      );
    };
    if (!current()) {
      fail(t('Le texte a changé. Replacez le curseur puis réessayez.'));
      return;
    }
    void manuscriptOperation(
      { action: 'split', sourceId: preview.section, offset: preview.offset },
      current,
    );
  }

  async function linkDocument(document: DocumentAnchor, branch: string) {
    const current = beginReaderRequest();
    const passage = editor.current?.passage();
    if (!passage?.text) throw new Error(t('Sélectionnez un passage du manuscrit.'));
    await doc.flush();
    if (!current()) return;
    const selected = editor.current?.passage();
    if (
      selected?.section !== passage.section ||
      selected.from !== passage.from ||
      selected.to !== passage.to
    )
      throw new Error(t('Le passage a changé. Sélectionnez-le à nouveau pour l’annoter.'));
    const section = doc.ref.current?.sections.find((s) => s.id === passage?.section);
    if (!section || !passage?.text || section.text.slice(passage.from, passage.to) !== passage.text)
      throw new Error(t('Sélectionnez un passage du manuscrit.'));
    setAnnotationTarget({
      ...passage,
      original: section.text,
      document,
      branch,
      requestId: crypto.randomUUID(),
    });
    setReader(null);
    setAnnotationsOpen(true);
    setSearch(null);
  }
  function openAnnotations(forceMargin = false) {
    if (doc.settingsRef.current.immersiveFocus && surface === 'none' && !historyMode) return;
    if (!forceMargin && !annotationsOpen && editor.current?.annotateSelection?.()) return;
    const passage = editor.current?.passage();
    const section = doc.ref.current?.sections.find((s) => s.id === passage?.section);
    setAnnotationTarget(passage?.text && section ? { ...passage, original: section.text, requestId: crypto.randomUUID() } : null);
    setAnnotationsOpen(true);
    setCard(null);
    setReader(null);
    setSearch(null);
  }
  async function prepareManuscript() {
    const selection = editor.current?.passage();
    if (!selection) return;
    const text = editor.current?.text();
    try {
      await doc.flush();
      if (editor.current?.text() !== text)
        throw new Error(t('Le texte a changé. Replacez le curseur puis réessayez.'));
      setManuscriptSelection(selection);
      setSurface('manuscript');
    } catch (e) {
      fail(e);
    }
  }

  const groups = useMemo(
    () => marginGroups(viewport, passageSources),
    [passageSources, viewport],
  );
  return {
    writingActivity,
    recordWritingEdit,
    landmarkActions,
    recordDocumentPosition,
    activity,
    appearance,
    exportJob,
    libraryBusy,
    libraryNotice,
    setLibraryNotice,
    revealInBinder,
    setRevealInBinder,
    locateSourceMatch,
    operate,
    annotationsOpen,
    annotationDrafts,
    setAnnotationsOpen,
    annotationTarget,
    linkDocument,
    setAnnotationTarget,
    openAnnotations,
    manuscriptSelection,
    splitPreview:
      splitPreview &&
      splitPreview.active === doc.settings.active &&
      splitPreview.continuous === doc.settings.continuous &&
      matchesSceneSplit(p, splitPreview)
        ? splitPreview
        : null,
    captureSplitPreview,
    confirmSplitPreview,
    manuscriptOperation,
    prepareManuscript,
    prepareProjectChange,
    openProject,
    enrichmentError,
    refreshEnrichment,
    locatePassage,
    error,
    setError,
    fail,
    doc,
    surface,
    setSurface: openSurface,
    historyMode,
    setHistoryMode,
    leaveVersions,
    binder,
    setBinder,
    palette,
    setPalette,
    words,
    setWords,
    sources,
    setSources,
    sourceStatus,
    setSourceStatus,
    card,
    setCard,
    reader,
    beginReaderRequest,
    setReader,
    searching,
    searchQuery,
    initialSearch,
    setSearchQuery,
    vaultSearch,
    setSearch,
    progress,
    setProgress,
    setSourceVersion,
    sourceVersion,
    enrichmentVersion,
    ready,
    recovery,
    setRecovery,
    newSection,
    setNewSection,
    startCreation,
    newTitle,
    setNewTitle,
    menu,
    setMenu,
    newProject,
    setNewProject,
    serial,
    editor,
    cursor,
    close,
    activate,
    openCreatedProject,
    p,
    active,
    selected,
    scenes,
    select,
    onVisible,
    commands,
    toggleFocus,
    createPage,
    add,
    move,
    cite,
    registerCitation,
    read,
    update,
    apply,
    groups,
    marginBounds: viewport?.bounds,
    viewport,
    memorySessionSaver,
  };
}

export type Workspace = ReturnType<typeof useWorkspace>;
