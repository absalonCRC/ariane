import { captureRange, openWritingAid, WritingAidDialog, type WritingAidCommand } from './WritingAidDialog';
import { Presence } from '../components/Presence';
import { SelectionActions, SelectionToolbar, type SelectionActionsProps } from '../components/SelectionToolbar';
import type { SelectionAnchor } from '../components/selectionPopover';
import type { AnnotationTarget } from '../project/annotations';
import { updateAnnotationMarkers, type OpenMarker } from './passageMarkers';
import { cycleWritingTrial } from './writingAids';
import { SelectionLink } from './SelectionLink';
import { InlineAnnotationPanel } from './InlineAnnotationPanel';
import { useCapturePreferences } from '../capture/preferences';
import { typewriterStroke } from './typewriterInput';
import { mountEditor } from './runtime/mount';
import { createEditorHandle } from './runtime/commands';
import { paintRevision } from './runtime/revision';
import type { EditorHandle, EditorProps as Props } from './types';
import { setNoteLinkData } from './noteLinks';
import { selectionFormats } from './selectionFormats';
import { refreshSmartTags } from './smartTags';
import { entityMarks, setEntityMarks } from './entities';
import type { SelectedEntity } from '../enrichment/entityTypes';
import { t, useLocale } from '../i18n';
import { editorPhrases } from '../i18n/editor';
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { EditorState, Compartment } from '@codemirror/state';
import { EditorView, placeholder } from '@codemirror/view';
import { type Span } from './composite';
import { type OutlineEditor } from './outline/state';
import { sentenceFocus, paragraphFocus, wordFocus, focusPreviewPosition, immersiveWriting } from './focus';
import { useContextMenu } from '../components/ContextMenu';
import { documentScroller } from './scrolling';
import { typewriterScrolling } from './typewriter';
import { createTypewriterSound, type TypewriterSound } from './typewriterSound';
import { refreshPrediction, type PredictionConfiguration } from './nextWord';
import { usePredictionPreferences } from '../prediction/usePredictionPreferences';
export type { VisibleText, EditorHandle } from './types';

export const Editor = forwardRef<EditorHandle, Props>(function Editor(props, ref) {
  const locale = useLocale();
  const { volume } = useCapturePreferences();
  const openMenu = useContextMenu();
  const menuRef = useRef(openMenu);
  menuRef.current = openMenu;
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const prediction = useRef<PredictionConfiguration | null>(null);
  const { enabled, distinct, epoch } = usePredictionPreferences(props.projectPath);
  prediction.current =
    enabled && !props.readOnly && !props.immersiveFocus
      ? {
          language: props.settings.language,
          distinct,
          epoch,
          projectPath: props.projectPath,
        }
      : null;
  const spans = useRef<Span[]>([]);
  const outlineRef = useRef<OutlineEditor | null>(null);
  const options = useRef(new Compartment());
  const notifyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wordTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusPreviewScroll = useRef<{ scroller: HTMLElement; top: number; left: number } | null>(
    null,
  );
  const typingSound = useRef<TypewriterSound | null>(null);
  useEffect(() => {
    if (!(props.immersiveFocus || props.settings.typewriter) || !props.settings.typewriterSound) return;
    const sound = createTypewriterSound(volume);
    typingSound.current = sound;
    return () => {
      typingSound.current = null;
      sound.destroy();
    };
  }, [props.immersiveFocus, props.settings.typewriter, props.settings.typewriterSound]);
  useEffect(() => {
    typingSound.current?.setVolume?.(volume);
  }, [volume]);
  const [aidPanel, setAidPanel] = useState<ReturnType<typeof openWritingAid>>(null);
  const [linkPanel, setLinkPanel] = useState<EditorState | null>(null);
  const [annotationPanel, setAnnotationPanel] = useState<{ target: AnnotationTarget; from: number; to: number; list: boolean } | null>(null);
  const [anchor, setAnchor] = useState<SelectionAnchor | null>(null);
  const panelOpen = useRef(false);
  const [, refreshAids] = useState(0);
  const closeAid = () => {
    panelOpen.current = false;
    setAidPanel(null);
    setLinkPanel(null);
    setAnnotationPanel(null);
  };
  const closeExtension = (restoreFocus = true) => {
    closeAid();
    const openedIn = view.current;
    if (restoreFocus) requestAnimationFrame(() => {
      if (view.current === openedIn) openedIn?.focus();
    });
  };
  const writingAid = (command: WritingAidCommand) => {
    const v = view.current;
    const panel = v && !props.immersiveFocus && openWritingAid(v, spans.current, command);
    if (!panel) return false;
    panelOpen.current = true;
    setAnchor(null);
    setLinkPanel(null);
    setAnnotationPanel(null);
    setAidPanel(panel);
    return true;
  };
  const handle = createEditorHandle({ view, outlineRef, spans, latest, writingAid });
  const openAnnotation = (list = false) => {
    const v = view.current;
    if (!v || props.immersiveFocus || v.state.readOnly || v.composing || !props.selectionTools?.annotations) return false;
    const { from, to } = v.state.selection.main;
    const capture = captureRange(v, spans.current, from, to);
    const span = spans.current.find((entry) => entry.id === capture?.section);
    if (!capture?.quote.trim() || !span) return false;
    panelOpen.current = true;
    setAnchor(null);
    setAidPanel(null);
    setLinkPanel(null);
    setAnnotationPanel({ from, to, list, target: {
      section: span.id, from: from - span.from, to: to - span.from, text: capture.quote,
      original: v.state.sliceDoc(span.from, span.to), requestId: crypto.randomUUID(),
    } });
    return true;
  };
  useImperativeHandle(ref, () => ({ ...handle, annotateSelection: () => openAnnotation() }));
  const markerAction = useRef<OpenMarker>(() => {});
  markerAction.current = (kind, range, trigger, backwards) => {
    const v = view.current;
    const span = spans.current.find((entry) => entry.id === range.section);
    if (!v || !span || props.immersiveFocus || v.state.readOnly || v.composing || props.selectionTools?.hidden) return;
    const from = span.from + range.from, to = span.from + range.to;
    if (to > span.to || v.state.sliceDoc(from, to) !== range.text) return;
    if (kind === 'annotations') {
      v.dispatch({ selection: { anchor: from, head: to } });
      openAnnotation(true);
    } else {
      const hadFocus = trigger === v.dom.ownerDocument.activeElement;
      let origin = trigger.matches(':hover') ? trigger.getBoundingClientRect() : null;
      if (origin) trigger.addEventListener('pointerleave', () => { origin = null; }, { once: true });
      closeAid();
      setAnchor(null);
      cycleWritingTrial(v, range.section, from, range.text, () => {
        const document = v.dom.ownerDocument;
        if (view.current !== v) return;
        const buttons = v.dom.querySelectorAll<HTMLButtonElement>('.cm-passage-chevron[data-kind="trials"]');
        const next = [...buttons].find((button) => button.dataset.section === range.section &&
          button.dataset.from === String(range.from));
        if (!next) return;
        if (origin && document.elementFromPoint && !v.dom.closest('[hidden], [inert]')) {
          const box = next.getBoundingClientRect();
          next.style.translate = (origin.x - box.x) + 'px ' + (origin.y - box.y) + 'px';
          if (Math.hypot(origin.x - box.x, origin.y - box.y) > 2) next.dataset.held = '';
          const release = () => {
            next.style.translate = '';
            delete next.dataset.held;
          };
          if (document.elementFromPoint(origin.x + origin.width / 2, origin.y + origin.height / 2) === next)
            next.addEventListener('pointerleave', release, { once: true });
          else release();
        }
        if (hadFocus && (document.activeElement === document.body || document.activeElement === trigger))
          next.focus({ preventScroll: true });
      }, backwards);
    }
  };
  const sceneKey = props.sections.map((section) => section.id).join(':');
  useEffect(closeAid, [props.projectPath, props.generation, sceneKey, props.readOnly, props.immersiveFocus, props.selectionTools?.hidden]);
  useEffect(
    () =>
      mountEditor({
        host,
        latest,
        spans,
        outlineRef,
        view,
        notifyTimer,
        options,
        wordTimer,
        menuRef,
        focusPreviewScroll,
        prediction,
        writingAidOpen: panelOpen,
        onSelection: setAnchor,
        onMarker: (...args) => markerAction.current(...args),
        onAidUpdate: () => {
          if (panelOpen.current) refreshAids((version) => version + 1);
        },
      }),
    [props.projectPath, props.generation, props.sections.map((s) => s.id).join(':')],
  );
  const annotationEntries = props.selectionTools?.annotations?.entries;
  useEffect(() => {
    if (props.searchQuery) handle.findText(props.searchQuery, 'first');
    else handle.clearTextSearch();
  }, [props.searchQuery, props.generation, props.projectPath, sceneKey]);
  useEffect(() => {
    const passages = annotationEntries?.filter(({ annotation }) => !annotation.margin);
    view.current?.dispatch({ effects: updateAnnotationMarkers.of(passages ?? []) });
  }, [annotationEntries, props.projectPath, props.generation, sceneKey]);
  useEffect(() => {
    view.current?.dispatch({ effects: refreshPrediction.of() });
  }, [enabled, distinct, epoch, props.readOnly, props.immersiveFocus, props.projectPath, props.settings.language]);
  useEffect(() => {
    view.current?.dispatch({ effects: refreshSmartTags.of() });
  }, [props.smartTags, props.tagSections, props.immersiveFocus, props.generation]);
  useEffect(() => {
    view.current?.dispatch({
      effects: setNoteLinkData.of({
        colors: props.settings.entityColors ?? {},
        enabled: props.settings.entityHighlighting !== false,
        refresh: true,
      }),
    });
  }, [
    props.settings.entityColors,
    props.settings.entityHighlighting,
    props.sourceVersion,
    props.projectPath,
    props.generation,
    props.sections.map((s) => s.id).join(':'),
  ]);
  const entityProject = useRef(props.projectPath);
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    const mentions: SelectedEntity[] = [];
    const currentBatches = new Set<string>();
    if (props.settings.enrichment) {
      for (const batch of props.entities ?? []) {
        const span = spans.current.find((s) => s.id === batch.section);
        if (
          !span ||
          v.state.sliceDoc(span.from, span.to).replace(/\n+$/, '') !==
            batch.text.replace(/\n+$/, '')
        )
          continue;
        currentBatches.add(batch.section);
        for (const mention of batch.mentions) {
          const nodes = outlineRef.current ? v.state.field(outlineRef.current.field).nodes : [];
          const entry = [...nodes]
            .reverse()
            .find((n) => n.section === batch.section && n.from <= span.from + mention.from);
          mentions.push({
            ...mention,
            section: batch.section,
            revision: batch.revision,
            from: span.from + mention.from,
            to: span.from + mention.to,
            blockFrom: entry?.from,
            blockTo: entry
              ? (nodes.find((n) => n.section === batch.section && n.from > entry.from)?.from ??
                span.to)
              : undefined,
          });
        }
      }
    }
    if (props.settings.enrichment && entityProject.current === props.projectPath) {
      for (const previous of v.state.field(entityMarks).mentions) {
        if (
          !currentBatches.has(previous.section) &&
          spans.current.some((s) => s.id === previous.section) &&
          !mentions.some((m) => m.from < previous.to && m.to > previous.from)
        )
          mentions.push(previous);
      }
    }
    entityProject.current = props.projectPath;
    v.dispatch({
      effects: setEntityMarks.of({
        mentions,
        colors: props.settings.entityColors ?? {},
        enabled: !props.immersiveFocus && props.settings.entityHighlighting !== false,
        hidden: props.immersiveFocus,
      }),
    });
  }, [
    props.entities,
    props.settings.entityColors,
    props.settings.entityHighlighting,
    props.settings.enrichment,
    props.immersiveFocus,
    props.generation,
    props.sections.map((s) => s.id).join(':'),
    locale,
  ]);
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    const mode = props.immersiveFocus ? 'sentence' : (props.focusPreview ?? props.settings.focus);
    v.dom.dataset.focus = mode;
    v.contentDOM.lang = props.settings.language;
    const visualTypewriter = props.immersiveFocus || (props.scrollPreview ?? props.settings.typewriter);
    v.dom.dataset.typewriter = String(visualTypewriter);
    const diagnostics = props.settings.revision && !props.immersiveFocus
      ? EditorView.updateListener.of((u) => {
          if (u.docChanged || u.viewportChanged) paintRevision(u.view);
        })
      : [];
    v.dispatch({
      effects: options.current.reconfigure([
        diagnostics,
        EditorState.phrases.of(editorPhrases()),
        props.readOnly || props.immersiveFocus || props.settings.continuous
          ? []
          : placeholder(t('Commencez à écrire…')),
        EditorView.contentAttributes.of({
          'aria-label': t('Manuscrit'),
          lang: props.settings.language,
        }),
        EditorState.readOnly.of(!!props.readOnly),
        immersiveWriting.of(!!props.immersiveFocus),
        ...(mode === 'sentence'
          ? [sentenceFocus(props.focusPreview != null)]
          : mode === 'paragraph'
            ? [paragraphFocus(props.focusPreview != null)]
            : mode === 'word'
              ? [wordFocus(props.focusPreview != null)]
              : []),
        ...(visualTypewriter ? [typewriterScrolling(props.scrollPreview != null)] : []),
      ]),
    });
    if (visualTypewriter) v.requestMeasure();
    if (props.settings.revision && !props.immersiveFocus) paintRevision(v);
    else v.dom.querySelectorAll('[data-remark]').forEach((e) => e.removeAttribute('data-remark'));
  }, [
    locale,
    props.readOnly,
    props.settings.continuous,
    props.settings.focus,
    props.focusPreview,
    props.settings.revision,
    props.immersiveFocus,
    props.settings.language,
    props.settings.typewriter,
    props.scrollPreview,
    props.generation,
    props.sections.map((section) => section.id).join(':'),
  ]);
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    const needsPreviewPosition =
      (props.focusPreview != null && props.focusPreview !== 'none') || props.scrollPreview != null;
    if (needsPreviewPosition) {
      const scroller = documentScroller(v);
      if (!focusPreviewScroll.current)
        focusPreviewScroll.current = {
          scroller,
          top: scroller.scrollTop,
          left: scroller.scrollLeft,
        };
      v.dispatch({
        effects: EditorView.scrollIntoView(focusPreviewPosition(v.state.doc), {
          y: props.scrollPreview === true ? 'center' : 'nearest',
        }),
      });
    } else if (
      props.focusPreview == null &&
      props.scrollPreview == null &&
      focusPreviewScroll.current
    ) {
      const { scroller, top, left } = focusPreviewScroll.current;
      focusPreviewScroll.current = null;
      scroller.scrollTop = top;
      scroller.scrollLeft = left;
    }
  }, [
    props.focusPreview,
    props.scrollPreview,
    props.generation,
    props.sections.map((section) => section.id).join(':'),
  ]);
  const selectionState = (anchor || panelOpen.current) && view.current?.state;
  const formats = useMemo(() => selectionState ? selectionFormats(selectionState) : undefined,
    [selectionState && selectionState.doc, selectionState && selectionState.selection]);
  const actions: SelectionActionsProps | undefined = props.selectionTools && {
    ...props.selectionTools,
    formats,
    onFormat: (format) => {
      const v = view.current;
      if (!v || v.composing || v.state.readOnly) return;
      closeAid();
      if (format !== 'link' || v.state.selection.main.empty) return handle.format(format);
      panelOpen.current = true;
      setAnchor(null);
      setLinkPanel(v.state);
    },
    onTry: () => writingAid('trial-start'),
    onAnnotate: props.selectionTools.annotations ? () => {
      const annotations = props.selectionTools?.annotations;
      if (annotations?.selectInMargin) {
        closeAid();
        annotations.openMargin?.();
      } else openAnnotation();
    } : undefined,
  };
  const toolbar = actions && (
    <SelectionActions {...actions} expanded={linkPanel ? 'link' : annotationPanel ? 'annotation' : 'trial'} />
  );
  return (
    <>
    <div
      className={
        'editor-host ' +
        ((props.immersiveFocus || (props.focusPreview ?? props.settings.focus) !== 'none') ? 'concentrating' : '')
      }
      onKeyDownCapture={(event) => {
        const viewInstance = view.current;
        if (!(props.immersiveFocus || props.settings.typewriter) || !props.settings.typewriterSound || !viewInstance) return;
        const stroke = typewriterStroke(event.nativeEvent, viewInstance, props.readOnly);
        if (stroke) typingSound.current?.play(stroke);
      }}
      style={
        {
          '--writing-size': props.settings.fontSize + 'px',
          '--writing-leading': props.lineHeightPreview ?? props.settings.lineHeight ?? 1.5,
          ...(props.sections.length ? {} : { height: 0 }),
        } as React.CSSProperties
      }
      ref={host}
    />
    {actions && !props.immersiveFocus && !panelOpen.current && !props.selectionTools?.hidden && !props.readOnly && (
      <SelectionToolbar anchor={anchor} {...actions} onReturn={() => view.current?.focus()} />
    )}
    <Presence>{linkPanel && view.current && !props.immersiveFocus && !props.readOnly && !props.selectionTools?.hidden && (
      <SelectionLink state={linkPanel} view={view.current} toolbar={toolbar} onClose={closeExtension} />
    )}</Presence>
    <Presence>{aidPanel && !props.immersiveFocus && !props.readOnly && !props.selectionTools?.hidden && (
      <WritingAidDialog
        key={aidPanel.kind === 'aid' ? aidPanel.key.section + ':' + aidPanel.key.id : aidPanel.kind}
        panel={aidPanel}
        editor={view}
        spans={spans.current}
        onSelect={setAidPanel}
        onClose={closeExtension}
        toolbar={toolbar}
        onError={(message) => latest.current.onNoteError?.(message)}
        reveal={(aid) => {
          const span = spans.current.find((span) => span.id === aid.section);
          if (aid.from != null && span)
            handle.revealPassage(aid.section, aid.from - span.from, aid.quote);
        }}
      />
    )}</Presence>
    <Presence>{annotationPanel && !props.immersiveFocus && view.current && props.selectionTools?.annotations && !props.readOnly && !props.selectionTools.hidden && (
      <InlineAnnotationPanel key={annotationPanel.target.requestId} {...annotationPanel}
        view={view.current} tools={props.selectionTools.annotations} toolbar={toolbar} onClose={closeExtension} />
    )}</Presence>
    </>
  );
});
