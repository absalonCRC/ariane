import type { EditorView } from '@codemirror/view';

export const MANUSCRIPT_CHROME_INSET = 55;

// The title and editor share this viewport; standalone editors keep their own scroller.
export function documentScroller(view: EditorView): HTMLElement {
  return view.dom.closest<HTMLElement>('.manuscript-column') ?? view.scrollDOM;
}

// A two-row capture header can reach the middle of a short window. Leave room
// for the preceding line and a quarter-line gap, keeping the caret on screen.
export function standaloneTypewriterCenter(height: number, middle: number, lineHeight: number) {
  const maxCenter = Math.max(height / 2, height - 0.75 * lineHeight);
  return Math.min(maxCenter, Math.max(middle, 1.75 * lineHeight));
}

// The manuscript can scroll under the blurred chrome, while anchored controls
// stay within the unobscured writing area.
export function manuscriptVisibleBounds(scroller: HTMLElement) {
  const viewport = scroller.getBoundingClientRect();
  if (!scroller.classList.contains('manuscript-column')) return viewport;
  const height = scroller.ownerDocument.defaultView?.innerHeight ?? viewport.bottom;
  const top = Math.max(viewport.top, MANUSCRIPT_CHROME_INSET);
  return {
    top,
    bottom: Math.max(top, Math.min(viewport.bottom, height - MANUSCRIPT_CHROME_INSET)),
  };
}

export function documentBounds(view: EditorView) {
  const viewport = manuscriptVisibleBounds(documentScroller(view));
  const editor = view.scrollDOM.getBoundingClientRect();
  return {
    top: viewport.top,
    bottom: viewport.bottom,
    left: editor.left,
    right: editor.right,
    width: editor.width,
  };
}

// Only point out the existing line. No transaction, focus change or scrolling.
export function signalPassage(view: EditorView) {
  const { doc, selection } = view.state;
  const pos = selection.main.head;
  if (
    !doc.length ||
    !view.dom.animate ||
    view.dom.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  )
    return;
  view.requestMeasure({
    read: () => {
      if (
        view.state.doc !== doc ||
        view.state.selection !== selection ||
        view.composing ||
        view.dom.closest('[hidden], [inert], [data-focus="true"]')
      )
        return;
      const coords = view.coordsAtPos(pos);
      const bounds = documentBounds(view);
      if (!coords || coords.top < bounds.top || coords.bottom > bounds.bottom) return;
      const { node } = view.domAtPos(pos);
      return (node instanceof Element ? node : node.parentElement)?.closest('.cm-line');
    },
    write: (line) => {
      if (!line || view.state.doc !== doc || view.state.selection !== selection) return;
      line.animate(
        [
          { backgroundColor: 'color-mix(in srgb, var(--theme-accent) 11%, transparent)' },
          { backgroundColor: 'transparent' },
        ],
        { duration: 950, easing: 'ease-out' },
      );
    },
  });
}
