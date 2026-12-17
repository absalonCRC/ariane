import { EditorSelection, StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';
import { immersiveWriting } from './focus';

type Range = { from: number; to: number };
const cover = StateEffect.define<Range | null>();
const underlay = Decoration.mark({ class: 'cm-formulation-underlay' });
const coveredText = StateField.define<Range | null>({
  create: () => null,
  update(value, tr) {
    for (const effect of tr.effects) if (effect.is(cover)) return effect.value;
    return tr.docChanged || tr.state.readOnly || tr.state.facet(immersiveWriting) ? null : value;
  },
  provide: (field) =>
    EditorView.decorations.compute([field], (state) => {
      const value = state.field(field);
      return value ? Decoration.set(underlay.range(value.from, value.to)) : Decoration.none;
    }),
});

function rollLayer(
  view: EditorView,
  range: Range,
  after: string,
  beforeColor: string,
  afterColor: string,
) {
  const doc = view.dom.ownerDocument;
  const win = doc.defaultView!;
  const layer = doc.createElement('div');
  layer.className = 'cm-formulation-roll-layer';
  layer.setAttribute('aria-hidden', 'true');
  const rest = Array.from(after);
  for (let from = range.from; from < range.to;) {
    const to = Math.min(
      range.to,
      view.moveToLineBoundary(EditorSelection.cursor(from, 1), true, true).head,
    );
    if (to <= from) {
      if (view.state.sliceDoc(from, from + 1) !== '\n') return null;
      from++;
      continue;
    }
    const first = view.coordsAtPos(from, 1);
    const last = view.coordsAtPos(to, -1);
    if (!first || !last) return null;
    const node = view.domAtPos(from, 1).node;
    const style = win.getComputedStyle(
      node instanceof Element ? node : (node.parentElement ?? view.contentDOM),
    );
    const height = parseFloat(style.lineHeight) || first.bottom - first.top;
    const left = Math.min(first.left, last.left);
    const before = view.state.sliceDoc(from, to);
    const next =
      to >= range.to ? rest.join('') : rest.splice(0, Array.from(before).length).join('');
    if (height && Math.abs(first.left - last.left) > 0) {
      const track = doc.createElement('span');
      track.className = 'cm-formulation-roll';
      Object.assign(track.style, {
        left: `${left}px`,
        top: `${(first.top + first.bottom - height) / 2}px`,
        width: `${Math.abs(first.left - last.left)}px`,
        height: `${height}px`,
        lineHeight: `${height}px`,
        fontFamily: style.fontFamily,
        fontSize: style.fontSize,
        fontWeight: style.fontWeight,
        fontStyle: style.fontStyle,
        letterSpacing: style.letterSpacing,
      });
      const outgoing = doc.createElement('span');
      outgoing.className = 'cm-formulation-outgoing';
      outgoing.textContent = before;
      outgoing.style.color = beforeColor;
      const incoming = doc.createElement('span');
      incoming.className = 'cm-formulation-incoming';
      incoming.textContent = next;
      incoming.style.color = afterColor;
      track.append(outgoing, incoming);
      layer.appendChild(track);
    }
    from = to;
  }
  return layer.childElementCount ? layer : null;
}

const rolling = ViewPlugin.fromClass(
  class {
    cleanup?: () => void;
    constructor(readonly view: EditorView) {}
    start(
      range: Range,
      after: string,
      beforeColor: string,
      afterColor: string,
      commit: () => boolean,
    ) {
      if (this.cleanup) return true;
      const view = this.view;
      const doc = view.dom.ownerDocument;
      const win = doc.defaultView!;
      if (!view.dom.isConnected || win.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
        return commit();
      const layer = rollLayer(view, range, after, beforeColor, afterColor);
      if (!layer) return commit();
      const finish = () => {
        this.cleanup?.();
        const before = view.coordsAtPos(range.to, -1)?.bottom;
        if (!commit()) {
          view.dispatch({ effects: cover.of(null) });
          return;
        }
        // Only ease the following paragraphs. Never transform the caret or its line.
        if (before == null || !view.dom.animate) return;
        const end = range.from + after.length;
        const current = view.coordsAtPos(end, -1)?.bottom;
        if (current == null || Math.abs(before - current) < 1) return;
        const { node } = view.domAtPos(end, -1);
        let line = (node instanceof Element ? node : node.parentElement)?.closest('.cm-line')?.nextElementSibling;
        const y = Math.max(-40, Math.min(40, before - current));
        for (let i = 0; i < 12 && line?.matches('.cm-line'); i++, line = line.nextElementSibling) {
          line.animate([{ translate: '0 ' + y + 'px' }, { translate: 'none' }], {
            duration: 180, easing: 'ease-out',
          });
        }
      };
      const timer = setTimeout(finish, 260);
      this.cleanup = () => {
        clearTimeout(timer);
        layer.remove();
        win.removeEventListener('scroll', finish, true);
        win.removeEventListener('resize', finish);
        this.cleanup = undefined;
      };
      win.addEventListener('scroll', finish, { capture: true, passive: true });
      win.addEventListener('resize', finish);
      doc.body.appendChild(layer);
      view.dispatch({ effects: cover.of(range) });
      return true;
    }
    update(update: ViewUpdate) {
      if (!update.state.field(coveredText)) this.cleanup?.();
    }
    destroy() {
      this.cleanup?.();
    }
  },
);

export function animateFormulation(
  view: EditorView,
  range: Range,
  after: string,
  beforeColor: string,
  afterColor: string,
  commit: () => boolean,
) {
  return view.plugin(rolling)?.start(range, after, beforeColor, afterColor, commit) ?? commit();
}

export const formulationRoll = [coveredText, rolling];
