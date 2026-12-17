import { useLayoutEffect, useRef } from 'react';
import type { ComponentProps, ReactNode, RefObject } from 'react';
import { AlignLeft, Table2, GitCompareArrows } from 'lucide-react';
import { t } from '../../i18n';
import type { EditorHandle } from '../../editor/types';
import { WritingCounter } from '../../components/WritingCounter';
import { DepthControl } from '../../components/DepthControl';
import type { ProjectController } from '../../project/useProject';
import type { Section } from '../../contracts/project';
import { useSceneGoal } from '../../project/useSceneGoal';
import { VoiceButton } from '../../voice/VoiceButton';
import { Settings } from '../Settings';
import type { Surface } from '../workspace/types';
import type { ManuscriptFilters } from '../writing/useManuscriptFilters';
import type { WritingControls } from './useWritingControls';

interface FooterProps {
  controls: WritingControls;
  filters: Pick<ManuscriptFilters, 'activeFilter' | 'tagViewMode' | 'toggleFilterMode' | 'closeFilter'>;
  doc: Pick<ProjectController, 'project' | 'settings' | 'configure' | 'ref' | 'subscribeEdits' | 'persistSettings'>;
  editor: RefObject<EditorHandle | null>;
  projectPath: string;
  busy: boolean;
  historyMode: boolean;
  hasScenes: boolean;
  paletteOpen: boolean;
  focusActive: boolean;
  surface: Surface;
  setSurface: (next: Surface) => void;
  onToggleSettings: () => void;
  scene?: Section;
  onUpdateScene: (scene: Section, goalOnly?: boolean) => Promise<void>;
  onError: (error: unknown) => void;
  counts: Pick<
    ComponentProps<typeof WritingCounter>,
    'words' | 'lines' | 'characters' | 'notes' | 'notesStatus'
  >;
  voice: Pick<
    ComponentProps<typeof VoiceButton>,
    'ref' | 'beforeRecording' | 'needsInstall' | 'onInstall' | 'onActivity' | 'onOpen'
  >;
  children: ReactNode;
}
export function WritingFooter({
  controls,
  filters,
  doc,
  editor,
  projectPath,
  busy,
  historyMode,
  hasScenes,
  paletteOpen,
  focusActive,
  surface,
  setSurface,
  onToggleSettings,
  scene,
  onUpdateScene,
  onError,
  counts,
  voice,
  children,
}: FooterProps) {
  const { activeFilter, tagViewMode, toggleFilterMode } = filters;
  const chapterGoal = doc.settings.goalDisplay === 'sessionChapters';
  const goalUnit = chapterGoal ? 'chapters' : (scene?.goalUnit ?? 'words');
  const goal = chapterGoal ? (doc.settings.sessionChapterGoal ?? 0) : scene?.goal;
  const { count: sceneGoalCount, readCount } = useSceneGoal(doc, scene, goalUnit, goal);
  const {
    panelNode,
    setPanelNode,
    panelMode,
    voiceOpen,
    setVoiceOpen,
    settingsTrigger,
    setVersionToolsHost,
    setFocusPreview,
    setFontPreview,
    setScrollPreview,
  } = controls;
  const caretHeight = useRef<(() => boolean) | undefined>(undefined);
  // Passing a neighbouring trigger must not cover an input or a running dictation.
  const canPeek = () =>
    surface !== 'settings' &&
    panelMode === 'none' &&
    !document.activeElement?.closest(
      '.writing-counter[data-open="true"], .depth-control[data-open="true"]',
    );
  useLayoutEffect(() => {
    if (surface === 'settings' && !historyMode)
      caretHeight.current = editor.current?.holdCaretHeight?.();
  }, [surface, historyMode, editor]);
  useLayoutEffect(() => {
    const restore = caretHeight.current;
    if (!restore) return;
    let cancelled = false,
      frame = 0,
      settled = 0;
    let start = performance.now();
    // Wrapping, the measured CodeMirror viewport and its scroll bounds settle in separate frames.
    const adjust = () => {
      if (cancelled) return;
      settled = restore() ? 0 : settled + 1;
      const elapsed = performance.now() - start;
      if (elapsed < 180 || (settled < 3 && elapsed < 650)) frame = requestAnimationFrame(adjust);
    };
    const schedule = () => {
      if (cancelled) return;
      start = performance.now();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(adjust);
    };
    const stop = () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
    schedule();
    void document.fonts?.ready.then(schedule);
    window.addEventListener('wheel', stop, { once: true, passive: true });
    if (surface !== 'settings') caretHeight.current = undefined;
    return () => {
      stop();
      window.removeEventListener('wheel', stop);
    };
  }, [
    controls.fontPreview,
    controls.lineHeightPreview,
    doc.settings.font,
    doc.settings.fontSize,
    doc.settings.columnWidth,
    doc.settings.lineHeight,
    surface,
  ]);
  return (
    <footer
      className="statusbar"
      onFocusCapture={(event) => {
        if (surface === 'settings' && event.target.closest('.writing-counter, .depth-control'))
          setSurface('none');
      }}
    >
      <div className="chrome-blur chrome-blur-bottom" aria-hidden="true">
        <span />
        <span />
      </div>
      <div
        className="bottom-controls"
        inert={busy}
        data-panel={panelMode}
      >
        <VoiceButton
          {...voice}
          disabled={focusActive}
          projectPath={projectPath}
          language={doc.settings.language}
          prepareInsertion={() => editor.current?.prepareInsertion() ?? (() => false)}
          panel={panelNode}
          retainContent={panelMode === 'none'}
          open={voiceOpen && !paletteOpen}
          onClose={() => setVoiceOpen(false)}
        />
        <WritingCounter
          {...counts}
          canPeek={canPeek}
          modeOnly={focusActive}
          sceneGoal={!activeFilter && (chapterGoal || scene?.kind === 'scene') ? goal : undefined}
          sceneKey={projectPath + ':' + (scene?.id ?? '')}
          canSetSceneGoal={scene?.kind === 'scene'}
          readGoalCount={readCount}
          sceneGoalUnit={goalUnit}
          sceneGoalCount={sceneGoalCount}
          onSceneGoalChange={async (value, unit) => {
            const current = doc.ref.current;
            if (current?.path !== projectPath) throw new Error(t('Le projet actif a changé.'));
            if (unit === 'chapters') {
              await doc.persistSettings({ goalDisplay: 'sessionChapters', sessionChapterGoal: value }, true);
              return;
            }
            const target = current?.sections.find((section) => section.id === scene?.id);
            if (!target || current?.path !== projectPath)
              throw new Error(t('Le projet actif a changé.'));
            await onUpdateScene({ ...target, goal: value, goalUnit: unit }, true);
            if (chapterGoal) await doc.persistSettings({ goalDisplay: 'scene' }, true);
          }}
          onSceneGoalError={onError}
          showSceneGoal={panelMode === 'none'}
          mode={doc.settings.countMode}
          onChange={(countMode) => {
            doc.configure({ countMode });
            if (!activeFilter) editor.current?.focus();
          }}
        />
        {children}
        <div
          ref={setPanelNode}
          id="bottom-writing-panel"
          className="bottom-panel"
          data-open={paletteOpen || voiceOpen}
          inert={!paletteOpen && !voiceOpen}
        />
      </div>
      <DepthControl
        canPeek={canPeek}
        disabled={!!activeFilter}
        value={doc.settings.depth}
        onChange={(depth) => doc.configure({ depth })}
      />
      <div className="settings-control" data-open={surface === 'settings'}>
        {activeFilter ? (
          <button
            className="settings-trigger tag-view-switch"
            aria-label={
              tagViewMode === 'text'
                ? t('Afficher les passages en tableau')
                : t('Afficher les passages en texte')
            }
            data-tooltip={tagViewMode === 'text' ? t('Vue tableau') : t('Vue texte')}
            aria-pressed={tagViewMode === 'table'}
            onClick={(event) => {
              // A pointer click in the Mac web view can leave focus on the document.
              event.currentTarget.focus({ preventScroll: true });
              toggleFilterMode();
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Escape' || event.defaultPrevented) return;
              event.preventDefault();
              filters.closeFilter();
            }}
          >
            {tagViewMode === 'text' ? <Table2 size={16} /> : <AlignLeft size={16} />}
          </button>
        ) : (
          <>
            <button
              ref={settingsTrigger}
              className="settings-trigger"
              aria-label={historyMode ? t('Outils des versions') : t('Réglages d’écriture')}
              data-tooltip={historyMode ? t('Outils des versions') : t('Écriture et lecture')}
              aria-expanded={surface === 'settings'}
              aria-controls={historyMode ? 'version-settings' : 'writing-settings'}
              onClick={onToggleSettings}
            >
              {historyMode ? <GitCompareArrows size={16} aria-hidden="true" /> : 'Aa'}
            </button>
            {historyMode ? (
              <div ref={setVersionToolsHost} />
            ) : (
              <Settings
                open={surface === 'settings'}
                value={doc.settings}
                onChange={doc.configure}
                onFocusPreview={setFocusPreview}
                onFontPreview={setFontPreview}
                lineHeightPreview={controls.lineHeightPreview}
                onLineHeightPreview={controls.setLineHeightPreview}
                onScrollPreview={setScrollPreview}
                canFormat={hasScenes}
                onFormat={(format) => editor.current?.format(format)}
                onClose={() => {
                  setSurface('none');
                  settingsTrigger.current?.focus();
                }}
              />
            )}
          </>
        )}
      </div>
    </footer>
  );
}
