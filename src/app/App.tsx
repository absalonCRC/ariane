import { marginFontSize } from '../contracts/settings';
import type { SearchPosition } from '../editor/textSearch';
import { useGoalProgress } from '../project/useGoalProgress';
import { WritingLandmarks } from './writing/WritingLandmarks';
import { WorkspaceMargin } from './writing/WorkspaceMargin';
import { useSelectionReading } from './writing/useSelectionReading';
import { SidebarTrigger, WorkspaceSidebar } from './chrome/WorkspaceSidebar';
import { WorkspaceHome } from './chrome/WorkspaceHome';
import { WorkspaceTitle, workspaceTitleView } from './chrome/WorkspaceTitle';
import { WritingFooter } from './chrome/WritingFooter';
import { useWritingControls } from './chrome/useWritingControls';
import { WorkspacePalette } from './WorkspacePalette';
import { ManuscriptEditor } from './writing/ManuscriptEditor';
import { FilteredManuscript, ManuscriptLineDetails } from './writing/ManuscriptTagViews';
import { useDocumentaryRail } from '../sources/margin/useDocumentaryRail';
import { useWorkspacePages } from './workspace/useWorkspacePages';
import { WorkspaceInbox } from './workspace/WorkspaceInbox';
import { useManuscriptFilters } from './writing/useManuscriptFilters';
import { nativeBindings } from './commands/shortcuts';
import { useEntityManager } from '../entities/useEntityManager';
import { useEntityDrafts } from '../entities/drafts';
import { EntityManager } from '../entities/EntityManager';
import { ArianeSymbol } from '../components/ArianeWordmark';
import { WindowDragRegion } from '../components/WindowDragRegion';
import { useNoteObservations } from '../notes/useNoteObservations';
import { WorkspaceHeader } from './chrome/WorkspaceHeader';
import { HistoryEdge } from './chrome/HistoryEdge';
import { useWritingBranches } from '../history/useWritingBranches';
import { useNoteCreation } from '../enrichment/useNoteCreation';
import { useInlineEntities } from '../enrichment/useInlineEntities';
import { EntityProposal } from '../enrichment/EntityProposal';
import { t, useLocale } from '../i18n';
import { useCallback, lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useInlineAnnotations } from '../project/useInlineAnnotations';
import { request, native } from '../platform/client';
import { modelNotifications } from './modelNotifications';
import { RuntimeModelsProvider, useRuntimeModels } from './runtimeModels';
import { Annotations } from '../project/AnnotationMargin';
import { WorkspaceSourcePanels } from './writing/WorkspaceSourcePanels';
import { FloatingVaultResults } from '../sources/FloatingVaultResults';
import { useWorkspace } from './useWorkspace';
import { useMemory } from '../enrichment/useMemory';
import { MemoryReader } from '../enrichment/MemoryReader';
import { ViewTitleCapsuleProvider, type TitleView } from '../components/ViewTitleCapsule';
import { WorkspaceNotices } from './WorkspaceNotices';
import { useTitleNotices } from './useTitleNotices';
import { WorkspaceDialogs } from './WorkspaceDialogs';
import { WorkspaceScreenHost } from '../components/WorkspaceScreen';
import { countVaultNotes } from '../sources/countNotes';
import type { AnnotationRecorder } from '../voice/types';
import { useScrollActivity } from '../components/useScrollActivity';
import { useWorkspaceNavigation } from './workspace/useWorkspaceNavigation';
import { useChromeObstructions } from '../components/useChromeObstructions';
const History = lazy(() => import('../history/History').then((m) => ({ default: m.History })));
export function App() {
  return (
    <RuntimeModelsProvider>
      <WorkspaceApp />
    </RuntimeModelsProvider>
  );
}
function WorkspaceApp() {
  const locale = useLocale();
  const catalog = useRuntimeModels()!;
  const recorder = useRef<AnnotationRecorder | null>(null);
  const finishDictation = useCallback(async () => {
    await recorder.current?.finish();
  }, []);
  const workspace = useWorkspace(finishDictation);
  const inlineAnnotations = useInlineAnnotations(workspace.p, workspace.doc, workspace.fail);
  const pages = useWorkspacePages({
    project: workspace.p,
    newProject: workspace.newProject,
    surface: workspace.surface,
    historyMode: workspace.historyMode,
    paletteOpen: !!workspace.palette,
    editor: workspace.editor,
    setBinder: workspace.setBinder,
    setSurface: workspace.setSurface,
    close: workspace.close,
    select: workspace.select,
    fail: workspace.fail,
  });
  const { pageActive, pageBusy, inboxOpen } = pages;
  const entityDrafts = useEntityDrafts(workspace.p, workspace.doc.session);
  const manager = useEntityManager(
    workspace.p?.path,
    workspace.sourceVersion + workspace.doc.generation,
  );
  const memory = useMemory(workspace, catalog.status?.installed.includes('memory') ?? false);
  const inlineEntities = useInlineEntities(
    workspace,
    memory.entityError,
    memory.entityRevision,
  );
  const closeEntityPanels = () => {
    memory.close();
    inlineEntities.close();
  };
  const goalProgress = useGoalProgress(workspace.doc);
  const filters = useManuscriptFilters({
    project: workspace.p,
    active: workspace.active,
    historyMode: workspace.historyMode,
    palette: workspace.palette,
    editor: workspace.editor,
    reader: workspace.reader,
    memoryView: memory.view,
    entityAnalysisEnabled: memory.entityAnalysisEnabled,
    annotationsOpen: workspace.annotationsOpen,
    manager,
    batches: inlineEntities.batches,
    removeAssignment: workspace.doc.removeTagAssignment,
    prepareProperties: (automatic) => {
      closeEntityPanels();
      workspace.setCard(null);
      workspace.setReader(null);
      workspace.setAnnotationsOpen(false);
      if (!automatic) workspace.setBinder(false);
    },
    stageSettings: workspace.doc.stageSettings,
    enterTagFilter: () => {
      workspace.setSurface('none');
      workspace.setHistoryMode(false);
      workspace.setPalette(null);
      workspace.setReader(null);
      workspace.setCard(null);
      closeEntityPanels();
    },
  });
  useEffect(() => {
    document.documentElement.lang = locale;
    if (native)
      void request('appLanguage', { value: locale })
        .then(() => request('appShortcuts', { bindings: nativeBindings() }))
        .catch(workspace.fail);
  }, [locale, workspace.fail]);
  const scrollActivity = useScrollActivity();
  const [historyBusy, setHistoryBusy] = useState(false);
  const [variantsRequest, setVariantsRequest] = useState(0);
  useEffect(() => {
    if (!workspace.historyMode) setVariantsRequest(0);
  }, [workspace.historyMode]);
  const branches = useWritingBranches({
    path: workspace.p?.path ?? null,
    generation: workspace.doc.generation,
    checkpoint: async () => {
      await finishDictation();
      await workspace.doc.checkpoint();
    },
    onChanged: (project) => {
      workspace.activate(project);
      workspace.setHistoryMode(false);
      workspace.setSurface('none');
      setVariantsRequest(0);
    },
    onError: workspace.fail,
  });
  const speech = useSelectionReading(
    workspace.editor,
    workspace.doc.settings.language,
    [
      workspace.p?.path,
      branches.state?.activeBranch,
      workspace.active,
      workspace.historyMode,
      workspace.surface,
      workspace.doc.settings.immersiveFocus,
      workspace.reader?.id,
      pageActive, workspace.newProject,
    ].join('|'),
    workspace.fail,
  );
  const titleNotices = useTitleNotices(workspace, memory.pending);
  const createNote = useNoteCreation(workspace);
  useNoteObservations({
    path: workspace.p?.path,
    activity: workspace.activity,
    active: workspace.active,
    sources: workspace.sources,
    card: workspace.card?.source ?? null,
    reader: workspace.reader,
    batches: inlineEntities.batches,
    result: memory.result,
    node: memory.anchor?.node,
  });
  useEffect(() => {
    if (import.meta.env.VITE_PERFORMANCE === '1')
      void import('../performance/native')
        .then(({ attach }) => attach(workspace, memory))
        .catch((error) => {
          document.title = `ariane — recette : ${String(error)}`;
        });
  });
  const [lines, setLines] = useState(1);
  const [characters, setCharacters] = useState(0);
  const controls = useWritingControls(workspace.surface, workspace.palette, workspace.setSurface);
  const [appRoot, setAppRoot] = useState<HTMLDivElement | null>(null);
  const keyboardBinder = useRef(false);
  useWorkspaceNavigation(appRoot);
  useChromeObstructions(appRoot, workspace.binder, workspace.historyMode);
  const [searchPosition, setSearchPosition] = useState<SearchPosition | null>(null);
  const {
    fail,
    doc,
    surface,
    setSurface,
    binder,
    setBinder,
    setPalette,
    words,
    card,
    setCard,
    reader,
    setReader,
    searching,
    setSearch,
    createPage,
    menu,
    setMenu,
    newProject,
    setNewProject,
    editor,
    activate,
    p,
    active,
    selected,
    scenes,
    select,
    commands,
    cite,
    read,
    update,
  } = workspace;
  const previewSettings = surface === 'settings' && !workspace.historyMode;
  const chromeBusy = workspace.libraryBusy || historyBusy || branches.busy || pageBusy;
  const documentOpen = reader?.kind === 'PDF' || reader?.kind === 'Image';
  const focusActive =
    !!doc.settings.immersiveFocus && surface === 'none' && !pageActive && !inboxOpen && !documentOpen &&
    !workspace.annotationsOpen && !workspace.historyMode && !newProject && !workspace.newSection;
  const drawerOpen = binder && pages.drawer && !focusActive;
  const { activeFilter, lineDetailVisible } = focusActive ? {} : filters;
  useEffect(() => {
    if (focusActive) closeEntityPanels();
    if (focusActive || newProject) controls.setVoiceOpen(false);
  }, [focusActive, newProject]);
  const pinSection = workspace.editor.current?.context()?.section ?? workspace.scenes[0]?.id;
  const rail = useDocumentaryRail({
    project: p,
    active,
    pinSection,
    sourceVersion: workspace.sourceVersion,
    continuous: doc.settings.continuous,
    activity: workspace.activity,
    bounds: workspace.marginBounds,
    groups: workspace.groups, sourceCatalog: manager.sources, batches: inlineEntities.batches, scenes, viewport: workspace.viewport,
    memory,
  });
  const { marginPins, railVisible, layout: { railLeft, railWidth } } = rail;
  const renderCapsule = (view?: TitleView) => (
    <WorkspaceTitle
      allowHover={!menu}
      project={p ?? undefined}
      view={view}
      selected={selected}
      continuous={doc.settings.continuous}
      onSelect={pages.selectFromChrome}
      onAdd={(parent) => {
        if (!pageBusy)
          void createPage(parent, doc.settings.continuous ? 'manuscript' : selected?.role);
      }}
      notifications={[
        ...titleNotices.pathNotices.filter((notice) => notice.tone === 'error'),
        ...modelNotifications(catalog, locale),
        ...titleNotices.pathNotices.filter((notice) => notice.tone !== 'error'),
      ]}
      hasPending={titleNotices.hasPending}
      hasError={titleNotices.hasError}
      noticeDetails={<WorkspaceNotices workspace={workspace} embedded />}
      branches={branches}
      busy={workspace.libraryBusy || historyBusy}
      onManage={() => {
        setVariantsRequest((v) => v + 1);
        setSurface('history');
      }}
    />
  );
  const currentView = workspaceTitleView(pages, filters, workspace.historyMode, workspace.leaveVersions);
  const inbox = inboxOpen ? (
    <WorkspaceInbox
      project={p}
      branches={branches.state}
      onBranch={branches.switchBranch}
      selectedId={pages.inboxSelection}
      onSelection={pages.selectCapture}
      onClose={pages.closeCapture}
      onOpenFiled={() => pages.setInboxOpen(false)}
      listTarget={pages.inboxListHost}
      canInsert={!!p && !newProject && !pageActive && !workspace.historyMode && !activeFilter && scenes.length > 0 && !chromeBusy}
      onCaptureDrag={pages.setCaptureDragging} onInsertCapture={pages.insertCapture}
      returnLabel={!p || newProject ? t('Accueil') : undefined}
      onError={fail}
      onNotice={(message) => workspace.setLibraryNotice({ message, undo: false })}
      onOpenProject={workspace.openProject}
      onCreate={() => {
        pages.resumeAfterCreation();
        setNewProject(true);
      }}
      doc={doc}
      flushActivity={workspace.activity.flush}
      activate={activate}
    />
  ) : null;
  if (!workspace.ready)
    return (
      <div className="boot" aria-label={t('Ouverture du projet')} aria-busy="true">
        <ArianeSymbol />
        <WindowDragRegion onError={fail} />
        <div className="window-title">
          {renderCapsule({ title: t('Ouverture du projet'), home: true })}
        </div>
      </div>
    );
  const home = (!p || newProject) && (
    <WorkspaceHome pages={pages} inbox={inbox} currentPath={p?.path}
      beforeOpen={workspace.prepareProjectChange} onOpen={workspace.openCreatedProject}
      onOpenExisting={(path) => workspace.openProject(path, undefined, 'home')}
      onError={fail} onReturn={newProject && p ? () => setNewProject(false) : undefined} />
  );
  if (!p) return <ViewTitleCapsuleProvider value={renderCapsule}>{home}</ViewTitleCapsuleProvider>;
  return (
    <ViewTitleCapsuleProvider value={renderCapsule}>
      {home}
      <div
        ref={setAppRoot}
        hidden={newProject} inert={newProject}
        style={
          { '--column-width': (doc.settings.columnWidth ?? 750) + 'px',
            '--margin-font-size': marginFontSize(doc.settings.marginFontSize) + 'px' } as React.CSSProperties
        }
        data-page={pageActive || undefined}
        data-macos-window={(native && navigator.platform.startsWith('Mac')) || undefined}
        data-page-busy={(pageActive && pageBusy) || undefined}
        data-scrolling={scrollActivity.scrolling}
        data-focus={focusActive}
        data-writing-font={
          (workspace.surface === 'settings' && !workspace.historyMode
            ? controls.fontPreview
            : null) ?? doc.settings.font
        }
        className={
          'app ' +
          (documentOpen ? 'with-document ' : '') +
          (reader || (memory.view && !memory.origin) ? 'with-reader ' : '') +
          (searching ? 'searching-project ' : '') +
          (workspace.historyMode ? 'versions-mode' : '') +
          (lineDetailVisible ? ' with-line-details' : '')
        }
      >
        <WindowDragRegion onError={workspace.fail} />
        <div className="chrome-blur chrome-blur-top" aria-hidden="true">
          <span />
          <span />
        </div>
        {!binder && (
          <SidebarTrigger
            command={commands.find((command) => command.id === 'binder')}
            onOpen={(keyboard) => { keyboardBinder.current = keyboard; setBinder(true); }}
          />
        )}
        {!workspace.historyMode && !focusActive && !pageActive && !drawerOpen && (
          <HistoryEdge
            open={memory.view?.kind === 'resume'}
            disabled={workspace.libraryBusy || historyBusy || branches.busy}
            onToggle={() => {
              setMenu(false);
              if (memory.view?.kind === 'resume') memory.close();
              else memory.open({ kind: 'resume' });
            }}
          />
        )}
        <WorkspaceHeader
          libraryBusy={chromeBusy}
          historyMode={workspace.historyMode}
          pageMode={pageActive}
          immersiveFocus={doc.settings.immersiveFocus}
          onToggleFocus={workspace.toggleFocus}
          menu={menu}
          setMenu={setMenu}
          commands={commands}
        />
        <div className="window-title">{renderCapsule(currentView)}</div>
        <WorkspaceSidebar
          project={p}
          active={active}
          historyMode={workspace.historyMode}
          busy={chromeBusy}
          binder={binder}
          focusActive={focusActive} drawerOpen={drawerOpen} keyboardBinder={keyboardBinder}
          setBinder={setBinder}
          appearance={workspace.appearance}
          pages={pages}
          setSurface={setSurface}
          doc={doc}
          read={read}
          select={select}
          fail={fail}
          update={update}
          onOperation={workspace.operate}
          onOpenProject={(path, section) => workspace.openProject(path, section, 'binder')}
          sourceVersion={workspace.sourceVersion}
          reveal={workspace.revealInBinder}
          onRevealed={() => workspace.setRevealInBinder(0)}
          onAdd={workspace.startCreation}
          creation={workspace.newSection}
          creationTitle={workspace.newTitle}
          onCreationTitle={workspace.setNewTitle}
          onConfirmCreation={workspace.add}
          onCancelCreation={() => {
            workspace.setNewSection(null);
            workspace.setNewTitle('');
          }}
          onMove={(...args) => void workspace.move(...args)}
        />
        <main
          hidden={pageActive}
          inert={pageActive || (drawerOpen && !pages.captureDragging) || workspace.libraryBusy || branches.busy}
          aria-busy={workspace.libraryBusy || historyBusy || branches.busy}
          className={
            'writing-layout' +
            ((focusActive || ((previewSettings ? controls.scrollPreview : null) ?? doc.settings.typewriter))
              ? ' typewriter'
              : '') +
            (binder ? ' sidebar-open' : '') +
            (workspace.historyMode ? ' history-layout' : '')
          }
        >
          <ManuscriptEditor
            project={p}
            selected={selected}
            doc={doc}
            editor={editor}
            hidden={workspace.historyMode || !!activeFilter}
            filters={filters}
            scrollActivity={scrollActivity}
            input={{
              sections: scenes, onCaptureDrop: pages.finishCaptureDrag,
              readOnly:
                pageActive ||
                workspace.historyMode ||
                workspace.libraryBusy ||
                branches.busy ||
                !!activeFilter,
              immersiveFocus: focusActive,
              noteCreate: createNote,
              entities: inlineEntities.batches,
              sourceVersion: workspace.sourceVersion,
              searchQuery: searching && !/^[#@/]/.test(workspace.searchQuery.trim()) ? workspace.searchQuery : undefined,
              onSearchPosition: setSearchPosition,
              focusPreview: previewSettings ? controls.focusPreview : null,
              scrollPreview: previewSettings ? controls.scrollPreview : null,
              writingBranch: p.activeBranch ?? branches.state?.activeBranch ?? 'main',
              lineHeightPreview: previewSettings ? controls.lineHeightPreview : null,
              onWritingEdit: workspace.recordWritingEdit,
              onVisible: workspace.onVisible,
              onCursor: (v) => {
                workspace.cursor.current = v;
              },
              onSearchSources: setSearch,
              onOpenNote: (id) => void read(id, closeEntityPanels),
              onEntityHover: rail.setEntityHover,
              onEntity: (mention) => {
                memory.close();
                void inlineEntities.open(mention);
              },
              onTyping: () => {
                memory.onTyping();
                inlineEntities.close();
                workspace.serial.current++;
                setCard(null);
              },
              selectionTools: {
                ...speech.toolbar, hidden: focusActive || searching || pageActive || workspace.historyMode || !!activeFilter,
                annotations: inlineAnnotations.tools && { ...inlineAnnotations.tools, openMargin: () => workspace.openAnnotations(true), selectInMargin: workspace.annotationsOpen },
              },
              onWords: workspace.setWords,
              onCharacters: setCharacters,
              onLines: setLines,
            }}
            onOutlineDetails={filters.openProperties}
            fail={fail}
            update={update}
            onChooseTexts={() => {
              setBinder(true);
              workspace.setRevealInBinder((v) => v + 1);
            }}
            onAdd={() => void createPage(active)}
          >
            <EntityProposal entities={inlineEntities} />
          </ManuscriptEditor>
          {activeFilter && <FilteredManuscript
            project={p}
            filters={filters}
            batches={inlineEntities.batches}
            locatePassage={workspace.locatePassage}
            read={read}
            fail={fail}
            projectRef={doc.ref}
          />}
          {workspace.historyMode && (
            <Suspense fallback={<p className="history-empty">{t('Ouverture des versions…')}</p>}>
              <History
                key={p.path + ':' + variantsRequest}
                initialTab={variantsRequest ? 'variants' : 'changes'}
                project={p}
                active={active}
                flush={doc.flush}
                checkpoint={doc.checkpoint}
                versionRevision={doc.versionRevision}
                onBusyChange={setHistoryBusy}
                onClose={workspace.leaveVersions}
                toolsHost={controls.versionToolsHost}
                toolsOpen={surface === 'settings'}
                onCloseTools={() => {
                  setSurface('none');
                  controls.settingsTrigger.current?.focus();
                }}
                onRestore={activate}
                onApply={workspace.apply}
                onError={fail}
                onSelectText={(id) => void select(id)}
              />
            </Suspense>
          )}
        </main>
        <main
          ref={pages.setPageHost}
          className={'workspace-page-layout' + (binder && !drawerOpen ? ' sidebar-open' : '')}
          hidden={!pageActive}
          inert={drawerOpen || workspace.libraryBusy || historyBusy || branches.busy}
          aria-busy={workspace.libraryBusy || historyBusy || branches.busy}
        />
        <div className="writing-tools" hidden={pageActive} inert={pageActive || drawerOpen}>
          <ManuscriptLineDetails
            project={p}
            filters={filters}
            batches={inlineEntities.batches}
            locatePassage={workspace.locatePassage}
            read={read}
            fail={fail}
            editor={editor}
            onManage={() => setSurface('tags')}
            changeSectionProperty={doc.tagOperation}
          />
          {workspace.annotationsOpen &&
            !workspace.historyMode &&
            !activeFilter &&
            !lineDetailVisible && (
              <Annotations
                key={p.path + ':' + branches.state?.activeBranch + ':' + workspace.doc.generation}
                recorder={recorder}
                onChange={inlineAnnotations.invalidate}
                branch={branches.state?.activeBranch}
                onManage={() => setSurface('sources')}
                onDocument={(source, a, replacing) => {
                  workspace.setAnnotationsOpen(false);
                  workspace.setReader({
                    ...source,
                    page: replacing ? source.page : a.document!.page,
                    reveal: replacing ? undefined : a.document,
                    replacement: replacing ? a : undefined,
                  });
                }}
                workspace={workspace}
                left={railVisible ? railLeft : Math.max(12, innerWidth - 290)}
                width={railVisible ? railWidth : 270}
              />
            )}
          <WritingLandmarks
            key={p.path}
            workspace={workspace}
            branches={branches}
            visible={
              !pageActive &&
              !workspace.historyMode &&
              !activeFilter &&
              !lineDetailVisible &&
              !reader &&
              !focusActive &&
              !workspace.annotationsOpen
            }
            clearViews={() => {
              closeEntityPanels();
              filters.setFilter(null);
              workspace.setReader(null);
              workspace.setAnnotationsOpen(false);
              workspace.setSurface('none');
              workspace.setSearch(null);
            }}
          />
          <WorkspaceMargin
            rail={rail} viewport={workspace.viewport} annotationTools={inlineAnnotations.tools}
            settings={doc.settings}
            hidden={pageActive || focusActive || workspace.historyMode || !!activeFilter || !!lineDetailVisible}
            annotationsOpen={workspace.annotationsOpen}
            reader={reader}
            words={words}
            memory={memory}
            editor={editor}
            fail={fail}
            read={read}
            cite={cite}
            card={card}
            setCard={setCard}
            setSurface={setSurface}
          />
          <MemoryReader
            memory={memory}
            workspace={workspace}
            projectMenuOpen={menu}
            writingMenuOpen={surface === 'settings'}
          />
          <WorkspaceSourcePanels
            project={p}
            doc={doc}
            active={active}
            branchId={branches.state?.activeBranch}
            branchBusy={branches.busy}
            card={card}
            setCard={setCard}
            reader={reader}
            onReturnToText={() => editor.current?.signalPassage?.()}
            setReader={setReader}
            read={read}
            cite={cite}
            fail={fail}
            marginPinFor={rail.marginPinFor}
            associated={rail.associated}
            locateSourceMatch={workspace.locateSourceMatch}
            registerCitation={workspace.registerCitation}
            locatePassage={workspace.locatePassage}
            linkDocument={workspace.linkDocument}
            beginReaderRequest={workspace.beginReaderRequest}
            recordDocumentPosition={workspace.recordDocumentPosition}
            record={workspace.activity.record}
            onAssociated={() => {
              rail.refreshAssociations();
              setSurface('prepare');
            }}
            onSourceChanged={() => {
              workspace.refreshEnrichment();
              workspace.setSourceVersion((v) => v + 1);
            }}
            onRevealAnnotations={(clearTarget) => {
              if (clearTarget) { workspace.setAnnotationTarget(null); inlineAnnotations.invalidate(); }
              workspace.setAnnotationsOpen(true);
            }}
          />{' '}
          <WritingFooter
            controls={controls}
            filters={filters}
            doc={doc}
            editor={editor}
            projectPath={p.path}
            busy={historyBusy || branches.busy}
            historyMode={workspace.historyMode}
            hasScenes={scenes.length > 0}
            paletteOpen={!!workspace.palette}
            focusActive={focusActive || newProject}
            surface={surface}
            setSurface={setSurface}
            onToggleSettings={() => {
              setPalette(null);
              controls.setVoiceOpen(false);
              setCard(null);
              if (memory.origin) memory.close();
              setSurface(surface === 'settings' ? 'none' : 'settings');
            }}
            scene={selected} onUpdateScene={workspace.update} onError={fail}
            counts={{
              words: activeFilter ? filters.filterCounts.words : words,
              characters: activeFilter ? filters.filterCounts.characters : characters,
              lines: activeFilter ? filters.filterCounts.lines : lines,
              notes: countVaultNotes([...workspace.sources, ...marginPins.sources]),
              notesStatus: workspace.sourceStatus,
            }}
            voice={{
              ref: recorder,
              beforeRecording: speech.stop,
              needsInstall: !!catalog.status && !catalog.status.installed.includes('voice'),
              onInstall: () => catalog.offer({ key: 'voice', id: 'voice' }),
              onActivity: memory.setRecording,
              onOpen: () => {
                filters.setFilter(null);
                setPalette(null);
                workspace.setHistoryMode(false);
                if (surface === 'settings') setSurface('none');
                controls.setVoiceOpen(true);
              },
            }}
          >
            <WorkspacePalette
              position={searchPosition}
              sourcesEmpty={searching && !/^[#@/]/.test(workspace.searchQuery.trim()) &&
                !workspace.vaultSearch.busy && !workspace.vaultSearch.error && !marginPins.error &&
                !workspace.vaultSearch.sources.length}
              mode={workspace.palette}
              project={p}
              manager={manager}
              initialQuery={workspace.initialSearch}
              onTextSearch={workspace.setSearchQuery}
              panel={controls.panelNode}
              retainContent={controls.panelMode === 'none'}
              editor={editor}
              commands={commands}
              select={(id) => select(id, false, 'palette')}
              canSplit={!pageActive && !activeFilter}
              historyMode={workspace.historyMode}
              captureSplitPreview={workspace.captureSplitPreview}
              splitPreview={workspace.splitPreview}
              confirmSplitPreview={workspace.confirmSplitPreview}
              onOpenQuery={(query, name) => {
                setSearch(null);
                filters.setFilter({ query, name, mode: 'text' });
                setSurface('none');
                setReader(null);
                setCard(null);
                closeEntityPanels();
              }}
              onMemory={memory.open}
              onOpen={() => {
                controls.setVoiceOpen(false);
                if (surface === 'settings') setSurface('none');
                setSearch('');
              }}
              onClose={() => {
                setSearch(null);
                setCard(null);
                editor.current?.focus();
              }}
            >
              {searching && !/^[#@/]/.test(workspace.searchQuery.trim()) && (
                <FloatingVaultResults
                  query={workspace.searchQuery}
                  sources={workspace.vaultSearch.sources}
                  hasTextMatches={searchPosition?.query === workspace.searchQuery && searchPosition.total > 0}
                  combinedStatus={searchPosition?.query === workspace.searchQuery}
                  busy={workspace.vaultSearch.busy}
                  error={workspace.vaultSearch.error || marginPins.error}
                  onRetry={workspace.vaultSearch.error ? workspace.vaultSearch.retry : undefined}
                  colors={doc.settings.entityColors}
                  pinned={rail.pinIds}
                  pinning={marginPins.busy}
                  canPin={!!pinSection}
                  onOpen={(source) => void read(source)}
                  onPin={rail.pinSource}
                />
              )}
            </WorkspacePalette>
          </WritingFooter>
        </div>
        <WorkspaceScreenHost value={pages.pageHostContext}>
          {!newProject && inbox}
          {surface === 'entities' && (
            <EntityManager
              key={entityDrafts.scope}
              drafts={entityDrafts}
              project={p}
              manager={manager}
              batches={inlineEntities.batches}
              onClose={workspace.close}
              onError={fail}
              onChanged={() => workspace.setSourceVersion((v) => v + 1)}
              onPassage={(section, node, quote, from) => {
                workspace.close();
                if (from === undefined) void workspace.locatePassage(section, node, quote);
                else void workspace.locateSourceMatch({ section, from }, quote, 'source');
              }}
              onSource={(id) => void read(id, workspace.close)}
            />
          )}
          <WorkspaceDialogs
            goalProgress={goalProgress}
            onTagFilter={filters.openTagFilter}
            onCloseManuscriptFilter={filters.closeFilter}
            onTagProperties={filters.openProperties}
            onNotice={titleNotices.notify}
            onLoading={titleNotices.setDialogLoading}
            workspace={workspace}
            onMemory={() => memory.open({ kind: 'list' })}
          />
        </WorkspaceScreenHost>
      </div>
    </ViewTitleCapsuleProvider>
  );
}
