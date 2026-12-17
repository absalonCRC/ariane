import { isolateHistory } from '@codemirror/commands';
import { EditorSelection, StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, WidgetType } from '@codemirror/view';
import { currentCaptureDrag, onCaptureDragEnd } from '../capture/drag';
import { captureDragType } from '../contracts/inbox';
import type { Span } from './composite';
import { documentScroller, manuscriptVisibleBounds } from './scrolling';

/** Place the capture on its own line after the line containing the destination. */
export function insertCapture(view: EditorView, spans: Span[], position: number, text: string) {
  if (view.state.readOnly || view.composing || !text.trim() || text.length > 2 * 1024 * 1024)
    return false;
  const span = spans.find((entry, index) =>
    position >= entry.from && (position < entry.to || (index === spans.length - 1 && position === entry.to)),
  );
  if (!span) return false;
  const line = view.state.doc.lineAt(position);
  const at = Math.min(line.to, span.to);
  const prefix = line.from === line.to ? '' : '\n';
  const insert = view.state.toText(prefix + text);
  const transaction = view.state.update({
    changes: { from: at, insert },
    selection: { anchor: at + insert.length },
    annotations: isolateHistory.of('full'),
    userEvent: 'input.drop',
  });
  if (!transaction.docChanged) return false;
  view.dispatch(transaction);
  view.focus();
  return true;
}

interface DropTarget {
  position: number;
  section: string;
  side: -1 | 1;
}

interface Preview extends DropTarget {
  text: string;
}

class CapturePreview extends WidgetType {
  constructor(readonly text: string) {
    super();
  }
  override eq(other: CapturePreview) {
    return this.text === other.text;
  }
  toDOM(view: EditorView) {
    const element = view.dom.ownerDocument.createElement('div');
    element.className = 'cm-capture-preview';
    element.setAttribute('aria-hidden', 'true');
    const content = view.dom.ownerDocument.createElement('div');
    content.className = 'cm-capture-preview-text';
    const excerpt = this.text.slice(0, 4000).replace(/[\uD800-\uDBFF]$/, '');
    content.textContent = excerpt + (excerpt.length < this.text.length ? '…' : '');
    element.append(content);
    return element;
  }
}

const setPreview = StateEffect.define<Preview | null>();
const preview = StateField.define<Preview | null>({
  create: () => null,
  update(value, transaction) {
    if (transaction.docChanged) return null;
    for (const effect of transaction.effects) if (effect.is(setPreview)) return effect.value;
    return value;
  },
  provide: (field) => EditorView.decorations.from(field, (value) =>
    value
      ? Decoration.set(Decoration.widget({
          widget: new CapturePreview(value.text),
          block: true,
          side: value.side,
        }).range(value.position))
      : Decoration.none,
  ),
});

function spanAt(spans: Span[], position: number) {
  return spans.find((span, index) =>
    position >= span.from &&
    (position < span.to || (index === spans.length - 1 && position === span.to)),
  );
}

function targetAt(view: EditorView, spans: Span[], point: { x: number; y: number }): DropTarget | null {
  const position = view.posAtCoords(point);
  if (position === null) return null;
  const span = spanAt(spans, position);
  if (!span) return null;
  const rect = view.coordsAtPos(position);
  const side = rect && point.y < (rect.top + rect.bottom) / 2 ? -1 : 1;
  let boundary = view.moveToLineBoundary(EditorSelection.cursor(position), side === 1, true).head;
  boundary = Math.max(span.from, Math.min(boundary, span.to));
  if (boundary === span.to && span !== spans.at(-1)) boundary = Math.max(span.from, boundary - 1);
  return { position: boundary, section: span.id, side };
}

function insertAtTarget(view: EditorView, spans: Span[], target: DropTarget, text: string) {
  if (view.state.readOnly || view.composing || !text.trim() || text.length > 2 * 1024 * 1024)
    return false;
  const span = spanAt(spans, target.position);
  if (!span || span.id !== target.section) return false;
  const before = target.position > span.from ? view.state.sliceDoc(target.position - 1, target.position) : '\n';
  const after = target.position < span.to ? view.state.sliceDoc(target.position, target.position + 1) : '\n';
  const line = view.state.doc.lineAt(target.position);
  let prefix = before === '\n' ? '' : '\n';
  let suffix = after === '\n' || text.endsWith('\n') ? '' : '\n';
  if (line.from === line.to && span.from < span.to) {
    prefix = target.side === 1 ? '\n' : '';
    suffix = target.side === -1 && !text.endsWith('\n') ? '\n' : '';
  }
  const insert = view.state.toText(prefix + text + suffix);
  view.dispatch({
    changes: { from: target.position, insert },
    selection: { anchor: target.position + insert.length - suffix.length },
    annotations: isolateHistory.of('full'),
    userEvent: 'input.drop',
  });
  view.focus();
  return true;
}

interface CaptureDropContext {
  spans: Span[];
  projectPath?: string;
  branch: string;
  readOnly?: boolean;
}

export function captureDrop(context: () => CaptureDropContext, onDrop: () => void) {
  const interaction = ViewPlugin.fromClass(class {
    private frame = 0;
    private point: { x: number; y: number } | null = null;
    private stopListening: () => void;

    constructor(readonly view: EditorView) {
      this.stopListening = onCaptureDragEnd(() => this.clear());
    }

    private set(value: Preview | null) {
      const current = this.view.state.field(preview);
      if (current === value || (current && value && current.position === value.position &&
          current.side === value.side && current.section === value.section && current.text === value.text)) return;
      this.view.dispatch({ effects: setPreview.of(value) });
    }

    private overPreview(point: { x: number; y: number }) {
      const rect = this.view.dom.querySelector('.cm-capture-preview')?.getBoundingClientRect();
      return !!rect && point.x >= rect.left && point.x <= rect.right &&
        point.y >= rect.top && point.y <= rect.bottom;
    }

    private show(point: { x: number; y: number }, text: string) {
      if (this.overPreview(point) && this.view.state.field(preview)) return;
      const target = targetAt(this.view, context().spans, point);
      this.set(target ? { ...target, text } : null);
    }

    private stopScroll() {
      if (this.frame) cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.point = null;
    }

    private scroll() {
      this.frame = 0;
      const point = this.point;
      const capture = currentCaptureDrag();
      if (!point || !capture) return;
      const scroller = documentScroller(this.view);
      const bounds = manuscriptVisibleBounds(scroller);
      if (bounds.bottom <= bounds.top) return;
      const edge = 48;
      const speed = point.y < bounds.top + edge
        ? -Math.min(14, (bounds.top + edge - point.y) / 3)
        : point.y > bounds.bottom - edge
          ? Math.min(14, (point.y - bounds.bottom + edge) / 3)
          : 0;
      if (!speed) return;
      const previous = scroller.scrollTop;
      scroller.scrollTop += speed;
      if (scroller.scrollTop === previous) return;
      this.show(point, capture.text);
      this.frame = requestAnimationFrame(() => this.scroll());
    }

    clear() {
      this.stopScroll();
      this.set(null);
    }

    dragover(event: DragEvent) {
      if (!event.dataTransfer?.types.includes(captureDragType)) return false;
      event.preventDefault();
      const capture = currentCaptureDrag();
      const current = context();
      if (!capture || capture.projectPath !== current.projectPath || capture.branch !== current.branch ||
          current.readOnly || this.view.state.readOnly || this.view.composing || !capture.text.trim() ||
          capture.text.length > 2 * 1024 * 1024) {
        event.dataTransfer.dropEffect = 'none';
        this.clear();
        return true;
      }
      event.dataTransfer.dropEffect = 'copy';
      this.point = { x: event.clientX, y: event.clientY };
      this.show(this.point, capture.text);
      if (!this.frame) this.frame = requestAnimationFrame(() => this.scroll());
      return true;
    }

    dragleave(event: DragEvent) {
      const related = event.relatedTarget;
      if (related instanceof Node && this.view.dom.contains(related)) return false;
      const rect = this.view.dom.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) this.clear();
      return false;
    }

    drop(event: DragEvent) {
      if (!event.dataTransfer?.types.includes(captureDragType)) return false;
      event.preventDefault();
      const current = context();
      const point = { x: event.clientX, y: event.clientY };
      const target = this.overPreview(point)
        ? this.view.state.field(preview)
        : targetAt(this.view, current.spans, point);
      this.clear();
      let payload: { text?: unknown; projectPath?: unknown; branch?: unknown } | null = null;
      try {
        payload = JSON.parse(event.dataTransfer.getData(captureDragType));
      } catch {
        // Ignore an incomplete or malformed drag.
      }
      if (!current.readOnly && payload && target &&
          payload.projectPath === current.projectPath && payload.branch === current.branch &&
          typeof payload.text === 'string' && insertAtTarget(this.view, current.spans, target, payload.text))
        onDrop();
      else event.dataTransfer.dropEffect = 'none';
      return true;
    }

    destroy() {
      this.stopScroll();
      this.stopListening();
    }
  }, {
    eventHandlers: {
      dragover(event) { return this.dragover(event); },
      dragleave(event) { return this.dragleave(event); },
      drop(event) { return this.drop(event); },
    },
  });
  return [preview, interaction];
}
