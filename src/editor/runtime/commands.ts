import { pointAt } from '../sessionPoints';
import {captureSpeech} from '../spokenSelection';
import { blankMarker } from '../../project/writingAids';
import type { OutlineEditor } from '../outline/state';
import type { RefObject } from 'react';
import type { EditorHandle, EditorProps as Props } from '../types';
import { EditorView } from '@codemirror/view';
import { isolateHistory } from '@codemirror/commands';
import { focusTableCell } from '../liveTables';
import { type Span } from '../composite';
import { prepareTextInsertion } from '../insertion';
import { documentBounds, documentScroller } from '../scrolling';
import { findTextMatch, highlightTextMatch, markSourceOccurrence } from '../textSearch';
import { formatMarkdown } from '../formatMarkdown';
import { prepareCitationInsertion } from '../citationInsertion';
import { reviewTarget } from '../reviewTarget';
import { setMarginMatch } from '../entities';
import { normalizedMatches } from '../normalizedSearch';
import { insertCapture } from '../captureDrop';
interface RuntimeRefs {
  view: RefObject<EditorView | null>;
  outlineRef: RefObject<OutlineEditor | null>;
  spans: RefObject<Span[]>;
  latest: RefObject<Props>;
  writingAid: EditorHandle['writingAid'];
}
export function createEditorHandle({ view, outlineRef, spans, latest, writingAid }: RuntimeRefs): EditorHandle {
  const revealPassage: EditorHandle['revealPassage'] = (section, from, quote) => {
    const v = view.current;
    const outline = outlineRef.current;
    const span = spans.current.find((span) => span.id === section);
    if (!v || !span) return false;
    const start = span.from + from;
    const end = start + quote.length;
    if (start < span.from || end > span.to || v.state.sliceDoc(start, end) !== quote) return false;
    if (outline) {
      const owner = [...v.state.field(outline.field).nodes].reverse().find(
        (node) => node.section === section && node.from <= start,
      );
      if (owner) outline.reveal(v, owner.id, false);
    }
    v.dispatch({
      selection: { anchor: start, head: end },
      effects: EditorView.scrollIntoView(start, { y: 'center' }),
    });
    return true;
  };
  return {
    insertCapture(text) {
      const current = view.current;
      if (!current || latest.current.readOnly) return false;
      return insertCapture(current, spans.current, current.state.selection.main.head, text);
    },
    captureMarginLine(anchor, preview) {
      const v = view.current;
      const span = spans.current.find((s) => s.id === anchor.section);
      if (!v || !span || latest.current.readOnly || v.composing) return null;
      const start = span.from + anchor.from;
      if (start >= span.to) return null;
      const line = v.state.doc.lineAt(start);
      if (line.from !== start || line.to !== span.from + anchor.to ||
          !line.text.trim() || !line.text.startsWith(preview)) return null;
      const text = line.text.slice(0, 10000).replace(/[\uD800-\uDBFF]$/, '');
      return {
        ...anchor,
        to: anchor.from + text.length,
        text,
        original: v.state.sliceDoc(span.from, span.to),
        margin: true,
        requestId: crypto.randomUUID(),
      };
    },
    captureSpeech: (onChange)=>view.current && captureSpeech(view.current,onChange),
    writingAid,
    revealPassage,
    revealBlank: (section, from) => revealPassage(section, from, blankMarker),
    removeSmartTag(section, node, tag) {
      const v = view.current,
        outline = outlineRef.current;
      if (!v || !outline || v.state.readOnly) return false;
      const owner = outline.index(v.state).byId.get(node);
      if (!owner || owner.section !== section) return false;
      return outline.setTags(
        v,
        node,
        (owner.tagIds ?? []).filter((id) => id !== tag),
      );
    },
    setLineProperty(section, node, field, value) {
      const v = view.current,
        outline = outlineRef.current;
      if (
        !v ||
        !outline ||
        !v.state.field(outline.field).nodes.some((n) => n.section === section && n.id === node)
      )
        return false;
      return outline.setProperty(v, node, field, value);
    },
    writingPoint() {
      const v = view.current, outline = outlineRef.current;
      return v && outline ? pointAt(v.state.selection.main.head, spans.current, v.state.field(outline.field).nodes, latest.current.writingBranch) : null;
    },
    holdCaretHeight() {
      const v = view.current;
      if (!v) return () => false;
      const head = v.state.selection.main.head;
      const top = v.coordsAtPos(head)?.top;
      const bounds = documentBounds(v);
      return () => {
        if (top === undefined || top < bounds.top || top > bounds.bottom || view.current !== v || v.state.selection.main.head !== head) return false;
        const delta = (v.coordsAtPos(head)?.top ?? top) - top;
        if (Math.abs(delta) < 0.75) return false;
        const scroller = documentScroller(v);
        const previous = scroller.scrollTop;
        scroller.scrollTop += delta;
        return scroller.scrollTop !== previous;
      };
    },
    context() {
      const v = view.current,
        outline = outlineRef.current;
      if (!v || !outline) return null;
      const cursor = v.state.selection.main.head;
      const span = spans.current.find((s) => cursor >= s.from && cursor <= s.to);
      if (!span) return null;
      const entry = [...v.state.field(outline.field).nodes]
        .reverse()
        .find((n) => n.section === span.id && n.from <= cursor);
      const persisted = latest.current.sections.find((s) => s.id === span.id)?.outline;
      return {
        section: span.id,
        node: persisted ? (entry?.id ?? null) : null,
        offset: cursor - (entry?.from ?? span.from),
        cursor,
      };
    },
    passageTop(section,offset) {
      const v=view.current, span=spans.current.find(s=>s.id===section);
      if(!v || !span || offset<0 || span.from+offset>span.to)return null;
      const y=v.coordsAtPos(span.from+offset)?.top, bounds=documentBounds(v);
      return y!==undefined && y>=bounds.top && y<bounds.bottom-70 ? y:null;
    },
    highlightMarginMatch(section, node, terms, lineOffset) {
      const editor = view.current;
      const outline = outlineRef.current;
      if (!editor || !outline) return;
      const span = spans.current.find((entry) => entry.id === section);
      const nodes = editor.state.field(outline.field).nodes;
      const index = nodes.findIndex((entry) => entry.section === section && entry.id === node);
      const line = span && lineOffset !== undefined && lineOffset >= 0 && span.from + lineOffset <= span.to
        ? editor.state.doc.lineAt(span.from + lineOffset)
        : null;
      const start = line ? Math.max(span!.from, line.from) : node ? nodes[index]?.from : span?.from;
      const end = line ? Math.min(span!.to, line.to) : index >= 0 && nodes[index + 1]?.section === section
        ? nodes[index + 1].from : span?.to;
      const text = start !== undefined && end !== undefined ? editor.state.sliceDoc(start, end) : '';
      const word = /[\p{L}\p{N}\p{M}_]/u;
      const candidates = terms.flatMap((term) => normalizedMatches(text, term))
        .filter(({ from, to }) =>
          !(from > 0 && word.test(text[from - 1])) && !(to < text.length && word.test(text[to])))
        .sort((a, b) => a.from - b.from || b.to - a.to);
      const ranges: { from: number; to: number }[] = [];
      for (const match of candidates) {
        if (ranges.length && match.from < ranges[ranges.length - 1].to - (start ?? 0)) continue;
        ranges.push({ from: start! + match.from, to: start! + match.to });
      }
      editor.dispatch({ effects: setMarginMatch.of(ranges) });
    },
    contextTop(section, node) {
      const v = view.current,
        outline = outlineRef.current;
      if (!v || !outline) return null;
      const from = node
        ? v.state.field(outline.field).nodes.find((n) => n.section === section && n.id === node)
            ?.from
        : spans.current.find((s) => s.id === section)?.from;
      if (from === undefined) return null;
      const top = v.coordsAtPos(from)?.top;
      const bounds = documentBounds(v);
      return top !== undefined && top >= bounds.top && top < bounds.bottom - 35 ? top : null;
    },
    restoreContext(context) {
      const v = view.current,
        outline = outlineRef.current;
      if (!v || !outline) return false;
      const span = spans.current.find((s) => s.id === context.section);
      if (!span) return false;
      const nodes = v.state.field(outline.field).nodes;
      const entry = nodes.find((n) => n.section === context.section && n.id === context.node);
      if (entry) outline.reveal(v, entry.id);
      const next = entry ? (nodes.find((n) => n.from > entry.from)?.from ?? span.to) : span.to;
      const position = entry
        ? Math.min(entry.from + context.offset, next)
        : Math.min(span.to, Math.max(span.from, context.cursor));
      v.dispatch({
        selection: { anchor: position },
        effects: EditorView.scrollIntoView(position, { y: 'center' }),
      });
      return true;
    },
    insert(text) {
      const v = view.current;
      if (!v || v.state.readOnly) return;
      v.dispatch(v.state.replaceSelection(text));
      v.focus();
    },
    text: () => view.current?.state.doc.toString() || '',
    focus: () => view.current?.focus(),
    structure(command) {
      const v = view.current,
        outline = outlineRef.current;
      if (!v || !outline || v.state.readOnly) return;
      if (command === 'up' || command === 'down') outline.move(v, command === 'up' ? -1 : 1);
      else if (command === 'fold') outline.toggleFold(v);
      else if (command === 'fold-left' || command === 'fold-right') {
        const folded = v.state.field(outline.field).folded.has(outline.entryAt(v.state).id);
        if (folded === (command === 'fold-right')) outline.toggleFold(v);
      } else outline[command](v);
      v.focus();
    },
    format: (format) => {
      const v = view.current;
      if (!v || v.state.readOnly || !spans.current.length) return;
      v.dispatch({
        ...formatMarkdown(v.state, format, spans.current),
        annotations: isolateHistory.of('full'),
      });
      if (format !== 'table' || !focusTableCell(v, v.state.selection.main.from)) v.focus();
    },
    revealNode: (id) =>
      view.current && outlineRef.current ? outlineRef.current.reveal(view.current, id) : false,
    findText: (query, direction) => {
      const v = view.current;
      if (!v) return;
      const match = findTextMatch(v.state, query, direction);
      const outline = outlineRef.current;
      const node =
        match && outline
          ? [...v.state.field(outline.field).nodes].reverse().find((n) => n.from <= match.from)
          : null;
      if (node && outline) outline.reveal(v, node.id, false);
      highlightTextMatch(v, query, direction, false, match);
    },
    revealMatch(section, from, query, marker) {
      const v = view.current,
        outline = outlineRef.current;
      const span = spans.current.find((s) => s.id === section);
      if (!v || !span) return false;
      const position = Math.min(span.to, span.from + (from ?? 0));
      const node = outline
        ? [...v.state.field(outline.field).nodes]
            .reverse()
            .find((n) => n.section === section && n.from <= position)
        : null;
      if (node && outline) outline.reveal(v, node.id);
      v.dispatch({
        selection: { anchor: position },
        effects: EditorView.scrollIntoView(position, { y: 'center' }),
      });
      if (marker === 'source') {
        const to = position + query.length;
        markSourceOccurrence(v,
          from !== null && query && to <= span.to && v.state.sliceDoc(position, to) === query
            ? { from: position, to }
            : null,
        );
      } else {
        highlightTextMatch(v, from === null ? '' : query, 'current', true);
      }
      return true;
    },
    clearTextSearch: () => {
      if (view.current) highlightTextMatch(view.current, '', 'current', true);
    },
    selection: () => {
      const v = view.current;
      if (!v) return '';
      const s = v.state.selection.main;
      return v.state.sliceDoc(s.from, s.to);
    },
    cursor: () => view.current?.state.selection.main.head || 0,
    reviewTarget: () =>
      view.current ? reviewTarget(view.current, spans.current, () => view.current) : null,
    passage() {
      const v = view.current;
      if (!v) return null;
      const selection = v.state.selection.main;
      const span = spans.current.find((s) => selection.from >= s.from && selection.to <= s.to);
      return span
        ? {
            section: span.id,
            from: selection.from - span.from,
            to: selection.to - span.from,
            text: v.state.sliceDoc(selection.from, selection.to),
          }
        : null;
    },
    prepareCitation() {
      return view.current
        ? prepareCitationInsertion(view.current, spans.current, () => view.current)
        : () => false;
    },
    prepareInsertion() {
      const v = view.current;
      if (!v) return () => false;
      return prepareTextInsertion(v, () => view.current);
    },
  };
}
