import type { WritingAid } from '../../contracts/writingAids';
import { editorAids, writingAids } from '../writingAids';
import { pointAt, positionOf } from '../sessionPoints';
import type { Settings } from '../../contracts/settings';
import { nearbyRepetitions } from '../nearbyRepetitions';
import { immersiveWriting } from '../focus';
import { writingWordDelta } from '../writingDelta';
import type { OutlineEditor } from '../outline/state';
import type { RefObject } from 'react';
import type { OpenMenu } from '../../components/ContextMenu';
import type { VisibleText, EditorProps as Props } from '../types';
import { noteCommands } from '../noteCommands';
import { smartTags } from '../smartTags';
import { effectiveTags } from '../../tags/model';
import { noteLinks } from '../noteLinks';
import { entityMarks, entityInteractions, marginMatches } from '../entities';
import { EditorState, Compartment } from '@codemirror/state';
import { EditorView, keymap, drawSelection } from '@codemirror/view';
import { history, defaultKeymap, historyKeymap, isolateHistory } from '@codemirror/commands';
import { searchKeymap } from '@codemirror/search';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { footnoteScenes } from '../footnoteReading';
import { liveMarkdown } from '../markdown';
import { formatMarkdown } from '../formatMarkdown';
import {speechMarks} from '../spokenSelection';
import { compose, editedSpans, sectionMapping, type Span } from '../composite';
import type { Outline } from '../../contracts/project';
import { outlineEditor } from '../outline/state';
import { outlinePresentation } from '../outline/view';
import { selectionAnchor } from '../selectionAnchor';
import { passageMarkers, type OpenMarker } from '../passageMarkers';
import type { SelectionAnchor } from '../../components/selectionPopover';
import { editorContext } from '../contextMenu';
import { signalPassage, documentScroller, documentBounds, MANUSCRIPT_CHROME_INSET } from '../scrolling';
import { sceneHeadings } from '../sceneHeadings';
import { smoothCaret } from '../smoothCaret';
import { sectionDraft, type SectionDraft } from '../../project/draft';
import { DocumentCounts } from '../counts';
import { highlightTextMatch, textSearchHighlight } from '../textSearch';
import { matchContours } from '../matchContours';
import { prepareCitationInsertion } from '../citationInsertion';
import { captureDrop } from '../captureDrop';
import { nextWord, type PredictionConfiguration } from '../nextWord';
interface RuntimeRefs {
  host: RefObject<HTMLDivElement | null>;
  latest: RefObject<Props>;
  spans: RefObject<Span[]>;
  outlineRef: RefObject<OutlineEditor | null>;
  view: RefObject<EditorView | null>;
  notifyTimer: RefObject<NodeJS.Timeout | null>;
  options: RefObject<Compartment>;
  wordTimer: RefObject<NodeJS.Timeout | null>;
  menuRef: RefObject<OpenMenu>;
  focusPreviewScroll: RefObject<{ scroller: HTMLElement; top: number; left: number } | null>;
  prediction: RefObject<PredictionConfiguration | null>;
  onAidUpdate: () => void;
  writingAidOpen: RefObject<boolean>;
  onSelection: (anchor: SelectionAnchor | null) => void;
  onMarker: OpenMarker;
}
export function mountEditor({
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
  onAidUpdate,
  writingAidOpen,
  onSelection,
  onMarker,
}: RuntimeRefs) {
  if (!host.current) return;
  if (!latest.current.sections.length) {
    spans.current = [];
    outlineRef.current = null;
    latest.current.onWords(0);
    latest.current.onCharacters(0);
    latest.current.onLines?.(0);
    latest.current.onCursor(0);
    latest.current.onVisible({ text: '', from: 0, allowEnd: false, paragraphs: [] });
    return;
  }
  const data = compose(latest.current.sections);
  const counter = new DocumentCounts((words, characters) => {
    latest.current.onWords(words);
    latest.current.onCharacters(characters);
  });
  const pendingCounts = new Map<string, SectionDraft>();
  spans.current = data.spans;
  const mapping = sectionMapping(data.spans);
  const initialSettings = latest.current.settings;
  const outline = outlineEditor(latest.current.sections, data.spans, mapping.field, initialSettings.foldedPassages);
  outlineRef.current = outline;
  const tags = smartTags(outline, {
    tags: () => latest.current.smartTags ?? [],
    onTag: (id) => latest.current.onSmartTag?.(id),
    onAssigned: (section, node, tag) => latest.current.onTagProperties?.(section, node, tag),
    onPending: (task) => latest.current.onTagWork?.(task),
    sections: () => latest.current.tagSections ?? latest.current.sections,
    hidden: () => !!latest.current.immersiveFocus,
    create: (name) =>
      latest.current.createSmartTag
        ? latest.current.createSmartTag(name)
        : Promise.reject(new Error('Smart-tag indisponible.')),
    onError: (error) => latest.current.onNoteError?.(error),
    isCurrent: (candidate) => view.current === candidate,
    standalone: !(latest.current.noteLookup && latest.current.noteCreate),
  });
  let sampled: VisibleText | null = null;
  let geometryFrame = 0;
  const selectionMeasureKey = {};
  const selectionGeometry = () => {
    const v = view.current;
    if (!v) return;
    v.requestMeasure({
      key: selectionMeasureKey,
      read: () => {
        const selection = v.state.selection.main;
        const active = document.activeElement;
        if (
          selection.empty ||
          v.state.facet(immersiveWriting) ||
          writingAidOpen.current ||
          v.state.readOnly ||
          v.composing ||
          (!v.hasFocus &&
            !(active instanceof HTMLElement && active.closest('.selection-toolbar'))) ||
          !spans.current.some((span) => selection.from >= span.from && selection.to <= span.to)
        )
          return null;
        return selectionAnchor(v, selection.from, selection.to);
      },
      write: (anchor) => {
        // Reading a margin anchor can flush CodeMirror's measure during React render.
        queueMicrotask(() => {
          if (view.current === v) onSelection(anchor);
        });
      },
    });
  };
  const bounds = (v: EditorView) => {
    const rect = documentBounds(v);
    return { top: rect.top, bottom: rect.bottom, right: rect.right };
  };
  // Move existing anchors immediately; source detection remains debounced.
  const geometry = () => {
    cancelAnimationFrame(geometryFrame);
    geometryFrame = requestAnimationFrame(() => {
      const v = view.current;
      if (!v || !sampled) return;
      sampled = {
        ...sampled,
        bounds: bounds(v),
        paragraphs: sampled.paragraphs.map((p) => ({
          ...p,
          top:
            p.from === undefined || p.from > v.state.doc.length
              ? Infinity
              : (v.coordsAtPos(p.from)?.top ?? Infinity),
        })),
      };
      latest.current.onVisible(sampled);
    });
  };
  const visible = () => {
    const v = view.current;
    if (!v || v.composing) return;
    const { from, to } = v.viewport;
    const viewportBounds = documentBounds(v);
    // A wrapped Markdown paragraph can be enormous; source lookup stays bounded.
    const sampleFrom = v.visibleRanges[0]?.from ?? from;
    const sampleTo = Math.min(v.visibleRanges.at(-1)?.to ?? to, sampleFrom + 8000);
    const first = v.state.doc.lineAt(sampleFrom),
      last = v.state.doc.lineAt(sampleTo);
    const paragraphs: VisibleText['paragraphs'] = [];
    for (let n = first.number; n <= Math.min(last.number, first.number + 80); n++) {
      const line = v.state.doc.line(n);
      if (!line.text.trim()) continue;
      const start = Math.max(line.from, sampleFrom);
      const text = v.state.sliceDoc(start, Math.min(line.to, sampleTo));
      const coords = v.coordsAtPos(start);
      if (
        coords &&
        coords.top >= viewportBounds.top - 10 &&
        coords.top < viewportBounds.bottom - 10
      ) {
        const span = latest.current.selectionTools?.annotations && start === line.from
          ? spans.current.find((s) => start >= s.from && line.to <= s.to)
          : undefined;
        paragraphs.push({
          line: n, text, top: coords.top, from: start,
          marginAnchor: span ? { section: span.id, from: start - span.from, to: line.to - span.from } : undefined,
        });
      }
    }
    sampled = {
      bounds: bounds(v),
      cursor: v.state.selection.main.head,
      text: v.state.sliceDoc(sampleFrom, sampleTo),
      from: sampleFrom,
      allowEnd: sampleTo === last.to && (!v.hasFocus || v.state.selection.main.head < sampleTo),
      paragraphs,
    };
    latest.current.onVisible(sampled);
  };
  const schedule = () => {
    if (notifyTimer.current) clearTimeout(notifyTimer.current);
    notifyTimer.current = setTimeout(visible, 600);
  };
  const count = () => {
    latest.current.onLines?.(view.current?.state.doc.lines ?? 1);
    counter.update(Array.from(pendingCounts, ([id, draft]) => ({ id, text: draft().text })));
    pendingCounts.clear();
  };
  const state = EditorState.create({
    doc: data.text,
    selection: { anchor: Math.max(0, Math.min(initialSettings.cursor, data.text.length)) },
    extensions: [
      speechMarks,
      history(),
      nextWord(() => prediction.current),
      EditorState.transactionFilter.of((tr) =>
        tr.docChanged && latest.current.readOnly ? [] : tr,
      ),
      mapping.extensions,
      outline.extensions,
      drawSelection(),
      smoothCaret,
      markdown({ base: markdownLanguage }),
      footnoteScenes.of(state => state.field(mapping.field)),
      liveMarkdown,
      noteLinks(
        (id) => latest.current.onOpenNote?.(id),
        (ids) => latest.current.noteResolve?.(ids) ?? Promise.resolve([]),
      ),
      ...(latest.current.noteLookup && latest.current.noteCreate
        ? [
            noteCommands({
              additionalCompletions: [tags.source],
              lookup: (query) => latest.current.noteLookup!(query),
              create: (name, context) => latest.current.noteCreate!(name, context),
              isCurrent: (candidate) => view.current === candidate,
              onError: (error) => latest.current.onNoteError?.(error),
            }),
          ]
        : []),
      // Note validation must run before the outline Enter binding at the same precedence.
      tags.extensions,
      outlinePresentation(outline, tags.tagsForNode, (section, node) => {
        const current = view.current;
        const span = current?.state.field(mapping.field).find((s) => s.id === section);
        if (current && span)
          latest.current.onOutlineDetails?.(section, node, outline.serialize(current.state, span));
      }),
      ...(data.spans.length > 1 || (data.spans.length === 1 && latest.current.settings.continuous)
        ? [
            sceneHeadings(
              mapping.field,
              (section) =>
                latest.current.immersiveFocus
                  ? []
                  : effectiveTags(
                      latest.current.smartTags ?? [],
                      latest.current.tagSections ?? latest.current.sections,
                      section,
                    ),
              (id) => latest.current.onSmartTag?.(id),
              (assignment) => {
                void Promise.resolve(
                  latest.current.onRemoveSmartTag?.(
                    assignment.section,
                    assignment.node,
                    assignment.tag.id,
                  ),
                ).catch((error) => latest.current.onNoteError?.(error));
              },
            ),
          ]
        : []),
      nearbyRepetitions(mapping.field),
      writingAids(latest.current.sections, mapping.field),
      passageMarkers(mapping.field, onMarker),
      textSearchHighlight,
      entityMarks,
      marginMatches,
      matchContours,
      entityInteractions(
        (mention) => {
          const span = spans.current.find((s) => s.id === mention.section);
          if (span)
            latest.current.onEntity?.({
              ...mention,
              from: mention.from - span.from,
              to: mention.to - span.from,
            });
        },
        (mention, editor) => {
          const hover = latest.current.onEntityHover;
          if (!hover) return;
          if (!mention?.sourceId) return hover(null);
          const point = pointAt(
            mention.from,
            editor.state.field(mapping.field),
            editor.state.field(outline.field).nodes,
          );
          if (!point) return hover(null);
          const section = latest.current.sections.find((s) => s.id === point.section);
          hover({
            sourceId: mention.sourceId,
            section: point.section,
            node: section?.outline?.nodes.length ? point.node : null,
            from: point.position,
          });
        },
      ),
      keymap.of(
        ['ArrowDown', 'ArrowUp'].map((key) => ({
          key,
          run: (v: EditorView) => {
            const query = latest.current.searchQuery;
            if (!query?.trim() || v.composing) return false;
            const direction = key === 'ArrowUp' ? 'previous' : 'next';
            highlightTextMatch(v, query, direction, false, (match) => outline.unfoldAt(v, match.from));
            return true;
          },
        })),
      ),
      keymap.of(
        ([['Mod-b', 'bold'], ['Mod-i', 'italic']] as const).map(([key, format]) => ({
          key,
          run: (editor: EditorView) => {
            if (editor.state.readOnly || editor.composing) return false;
            editor.dispatch({
              ...formatMarkdown(editor.state, format, editor.state.field(mapping.field)),
              annotations: isolateHistory.of('full'),
            });
            return true;
          },
        })),
      ),
      keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap]),
      EditorView.lineWrapping,
      EditorView.scrollMargins.of((view) =>
        documentScroller(view) === view.scrollDOM
          ? null
          : { top: MANUSCRIPT_CHROME_INSET, bottom: MANUSCRIPT_CHROME_INSET + Math.min(42, view.defaultLineHeight) },
      ),
      EditorView.contentAttributes.of({
        spellcheck: 'true',
        lang: latest.current.settings.language,
      }),
      captureDrop(() => ({
        spans: spans.current,
        projectPath: latest.current.projectPath,
        branch: latest.current.writingBranch ?? 'main',
        readOnly: latest.current.readOnly,
      }), () => latest.current.onCaptureDrop?.()),
      options.current.of(immersiveWriting.of(!!latest.current.immersiveFocus)),
      EditorView.updateListener.of((u) => {
        const search = u.state.field(textSearchHighlight);
        if (search !== u.startState.field(textSearchHighlight)) {
          latest.current.onSearchPosition?.(search?.text === undefined ? null : {
            query: search.text,
            index: search.index,
            total: search.matches.length,
            singleScene: u.state.field(mapping.field).length === 1,
          });
        }
        if (u.docChanged && latest.current.onWritingEdit) {
          latest.current.onWritingEdit(
            writingWordDelta(u.startState.doc, u.state.doc, u.changes),
            editedSpans(u.startState.field(mapping.field), u.changes),
          );
        }
        const before = u.startState.field(outline.field).nodes;
        const after = u.state.field(outline.field).nodes;
        const session = latest.current.onSessionChange;
        if (session) {
          const old = u.startState.field(outline.field), next = u.state.field(outline.field);
          const sections = u.state.field(mapping.field);
          const saved = latest.current.sessionSettings?.() ?? latest.current.settings;
          const patch: Partial<Settings> = {};
          const branch = latest.current.writingBranch;
          if (u.selectionSet || u.docChanged) {
            const head = u.state.selection.main.head;
            patch.cursor = head;
            patch.writingPosition = pointAt(head, sections, after, branch);
            if (u.docChanged) {
              let end = head, atSelection = false;
              u.changes.iterChangedRanges((_a, _b, from, to) => {
                if (head >= from && head <= to) atSelection = true;
                end = to;
              });
              patch.lastEdit = pointAt(atSelection ? head : end, sections, after, branch);
              const note = saved.tomorrow;
              if (note && (!note.point.branch || note.point.branch === branch)) {
                const anchor = positionOf(note.point, u.startState.field(mapping.field), before, true);
                if (anchor !== null && (!note.point.node || after.some(n => n.id === note.point.node))) {
                  const moved = pointAt(u.changes.mapPos(anchor, 1), sections, after, branch);
                  if (moved?.section === note.point.section) patch.tomorrow = { ...note, point: moved };
                }
              }
            }
          }
          if (old.folded !== next.folded) {
            const displayed = new Set(before.map(n => n.id));
            patch.foldedPassages = [...(saved.foldedPassages ?? []).filter(id => !displayed.has(id)), ...next.folded];
          }
          if (Object.keys(patch).length) session(patch);
        }
        const aidsBefore = editorAids(u.startState);
        const aidsAfter = editorAids(u.state);
        const aidSections = new Set<string>();
        if (aidsBefore !== aidsAfter) {
          const oldStarts = new Map(spans.current.map((span) => [span.id, span.from]));
          const newStarts = new Map(u.state.field(mapping.field).map((span) => [span.id, span.from]));
          const key = (aid: (typeof aidsBefore)[number]) => aid.section + ':' + aid.id;
          const previous = new Map(aidsBefore.map((aid) => [key(aid), aid]));
          for (const aid of aidsAfter) {
            const old = previous.get(key(aid));
            previous.delete(key(aid));
            const shift = (newStarts.get(aid.section) ?? 0) - (oldStarts.get(aid.section) ?? 0);
            if (!old || aid.kind !== old.kind || aid.value !== old.value || aid.quote !== old.quote ||
              aid.from !== (old.from === null ? null : old.from + shift)) aidSections.add(aid.section);
          }
          for (const aid of previous.values()) aidSections.add(aid.section);
          onAidUpdate();
        }
        if (u.docChanged || before !== after || aidSections.size) {
          const touched = u.docChanged || before !== after
            ? u.state.field(outline.field).changedSections
            : new Set<string>();
          spans.current = u.state.field(mapping.field);
          const snapshot = u.state;
          const drafts = new Map<string, SectionDraft>();
          for (const span of spans.current)
            if (touched.has(span.id) || aidSections.has(span.id)) {
              const keepOutline = !touched.has(span.id)
                ? latest.current.sections.find((section) => section.id === span.id)?.outline
                : undefined;
              const draft = sectionDraft(() => {
                const text = snapshot.sliceDoc(span.from, span.to);
                const value = touched.has(span.id) ? outline.serialize(snapshot, span) : keepOutline;
                return {
                  text,
                  writingAids: aidsAfter.filter((aid) => aid.section === span.id)
                    .map(({ section: _, ...aid }) => ({
                      ...aid, from: aid.from === null ? null : aid.from - span.from,
                    })),
                  outline: value && { ...value, nodes: value.nodes.filter((n) => n.start <= text.length) },
                };
              });
              drafts.set(span.id, draft);
              if (u.docChanged && touched.has(span.id)) pendingCounts.set(span.id, draft);
            }
          if (latest.current.onDraftChange) latest.current.onDraftChange(drafts);
          else {
            const changes = new Map<string, string>(),
              outlines = new Map<string, Outline>(),
              aids = new Map<string, WritingAid[]>();
            for (const [id, draft] of drafts) {
              const value = draft();
              changes.set(id, value.text);
              if (value.writingAids) aids.set(id, value.writingAids);
              if (value.outline) outlines.set(id, value.outline);
            }
            latest.current.onChange(changes, outlines, aids);
          }
          if (u.docChanged || before !== after) {
            sampled = null;
            latest.current.onTyping();
          }
          if (u.docChanged) {
            if (wordTimer.current) clearTimeout(wordTimer.current);
            wordTimer.current = setTimeout(count, 350);
          }
        }
        if (u.docChanged || u.viewportChanged || u.selectionSet) {
          schedule();
        }
        if (u.geometryChanged && !u.docChanged) geometry();
        if (
          u.selectionSet || u.docChanged || u.geometryChanged || u.focusChanged ||
          u.startState.facet(immersiveWriting) !== u.state.facet(immersiveWriting)
        )
          selectionGeometry();
        if (u.selectionSet) latest.current.onCursor(u.state.selection.main.head);
      }),
      EditorView.domEventHandlers({
        mousedown: (event) => {
          // The context handler decides whether to preserve or move the selection.
          if (event.button === 2 || (event.button === 0 && event.ctrlKey)) {
            event.preventDefault();
            return true;
          }
          return false;
        },
        contextmenu: (event, currentView) => {
          const handle = (event.target as HTMLElement).closest<HTMLElement>(
            '[data-outline-handle]',
          );
          const node =
            handle &&
            currentView.state
              .field(outline.field)
              .nodes.find((node) => node.id === handle.dataset.outlineHandle);
          const position = node
            ? node.from
            : event.clientX || event.clientY
              ? currentView.posAtCoords({ x: event.clientX, y: event.clientY })
              : null;
          const selected = currentView.state.selection.main;
          if (
            position !== null &&
            (selected.empty || position < selected.from || position > selected.to)
          )
            currentView.dispatch({
              selection: { anchor: position },
              userEvent: 'select.context',
            });
          else currentView.dispatch({ userEvent: 'select.context' });
          const coords = currentView.coordsAtPos(currentView.state.selection.main.head);
          menuRef.current(
            {
              clientX: event.clientX || coords?.left || 0,
              clientY: event.clientY || coords?.bottom || 0,
              currentTarget: currentView.contentDOM,
              preventDefault: () => event.preventDefault(),
              stopPropagation: () => event.stopPropagation(),
            },
            editorContext(
              currentView,
              outline,
              spans.current,
              () => view.current,
              latest.current.onSearchSources,
            ),
          );
          return event.defaultPrevented;
        },
        scroll: () => {
          geometry();
          schedule();
          return false;
        },
        drop: (e, v) => {
          if (e.dataTransfer?.types.includes('application/x-ariane-citation')) {
            e.preventDefault();
            const pos =
              v.posAtCoords({ x: e.clientX, y: e.clientY }) ?? v.state.selection.main.head;
            prepareCitationInsertion(v, spans.current, () => view.current, {
              from: pos,
              to: pos,
            })(e.dataTransfer.getData('application/x-ariane-citation'));
            return true;
          }
          return false;
        },
      }),
    ],
  });
  const v = new EditorView({ state, parent: host.current });
  view.current = v;
  // Persist the outline's existing logical boundaries before the first
  // analysis, including legacy pages. Text remains byte-for-byte unchanged.
  if (latest.current.onDraftChange) {
    const initial = new Map<string, SectionDraft>();
    for (const span of data.spans) {
      const section = latest.current.sections.find((s) => s.id === span.id);
      if (!section || section.outline) continue;
      const text = section.text;
      const value = outline.serialize(v.state, span);
      initial.set(
        span.id,
        sectionDraft(() => ({
          text,
          outline: value && { ...value, nodes: value.nodes.filter((n) => n.start <= text.length) },
        })),
      );
    }
    if (initial.size) latest.current.onDraftChange(initial);
  }
  // Keep the first visible passage in place when a sidebar changes the wrapping width.
  let anchor: { pos: number; offset: number } | null = null;
  let frame = 0;
  let width = v.scrollDOM.clientWidth;
  const typography = () => {
    const style = getComputedStyle(v.dom);
    return `${style.fontSize}/${style.lineHeight}/${style.fontFamily}`;
  };
  let textStyle = typography();
  const rememberAnchor = () => {
    const bounds = documentBounds(v);
    const pos = v.posAtCoords({
      x: bounds.left + Math.min(60, bounds.width / 2),
      y: bounds.top + 8,
    });
    const coords = pos === null ? null : v.coordsAtPos(pos);
    if (pos !== null && coords) anchor = { pos, offset: coords.top - bounds.top };
  };
  const rememberLater = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(rememberAnchor);
  };
  const observer =
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(() => {
          geometry();
          const nextWidth = v.scrollDOM.clientWidth;
          const nextStyle = typography();
          if (nextWidth === width && nextStyle === textStyle) return;
          width = nextWidth;
          textStyle = nextStyle;
          if (v.dom.closest('.app')?.querySelector('#writing-settings[aria-hidden="false"]')) {
            rememberLater();
            return;
          }
          const previous = anchor;
          if (!previous) {
            rememberLater();
            return;
          }
          v.requestMeasure({
            read: () => {
              const pos = Math.min(previous.pos, v.state.doc.length);
              const coords = v.coordsAtPos(pos);
              return coords ? coords.top - documentBounds(v).top - previous.offset : 0;
            },
            write: (delta) => {
              if (delta) documentScroller(v).scrollTop += delta;
              rememberLater();
            },
          });
        });
  observer?.observe(v.scrollDOM);
  const scroller = documentScroller(v);
  const scrolled = () => {
    if (scroller.clientHeight && !latest.current.readOnly)
      latest.current.onSessionChange?.({ manuscriptScroll: scroller.scrollTop });
    rememberLater();
    geometry();
    schedule();
    selectionGeometry();
  };
  scroller.addEventListener('scroll', scrolled, { passive: true });
  const resized = () => {
    geometry();
    selectionGeometry();
  };
  window.addEventListener('resize', resized);
  rememberLater();
  counter.update(
    data.spans.map((span) => ({ id: span.id, text: data.text.slice(span.from, span.to) })),
  );
  count();
  schedule();
  const savedPoint = initialSettings.writingPosition;
  const restored = savedPoint && (!savedPoint.branch || !latest.current.writingBranch || savedPoint.branch === latest.current.writingBranch)
    ? positionOf(savedPoint, data.spans, v.state.field(outline.field).nodes) : null;
  if (restored != null && restored !== v.state.selection.main.head)
    v.dispatch({ selection: { anchor: restored } });
  const savedTop = initialSettings.manuscriptScroll;
  if (typeof savedTop === 'number' && Number.isFinite(savedTop)) {
    const selection = v.state.selection;
    v.requestMeasure({ read: () => v.state.selection === selection, write: current => {
      if (current && view.current === v) scroller.scrollTop = Math.max(0, savedTop);
    } });
  } else v.dispatch({ effects: EditorView.scrollIntoView(v.state.selection.main.head, { y: 'center' }) });
  const cue = restored != null && restored === v.state.selection.main.head
    ? requestAnimationFrame(() => {
        if (view.current === v && v.state.selection.main.head === restored) signalPassage(v);
      })
    : 0;
  const unregisterTags = latest.current.registerTagFlusher?.(() => tags.flush(v));
  return () => {
    cancelAnimationFrame(cue);
    unregisterTags?.();
    if (notifyTimer.current) clearTimeout(notifyTimer.current);
    if (wordTimer.current) clearTimeout(wordTimer.current);
    onSelection(null);
    counter.destroy();
    observer?.disconnect();
    scroller.removeEventListener('scroll', scrolled);
    window.removeEventListener('resize', resized);
    cancelAnimationFrame(frame);
    cancelAnimationFrame(geometryFrame);
    v.destroy();
    view.current = null;
    outlineRef.current = null;
    focusPreviewScroll.current = null;
  };
}
