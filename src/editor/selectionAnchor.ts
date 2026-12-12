import type { EditorView } from '@codemirror/view';
import type { SelectionAnchor } from '../components/selectionPopover';
import { documentBounds } from './scrolling';

export function selectionAnchor(
  view: EditorView,
  from: number,
  to: number,
): SelectionAnchor | null {
  const first = view.coordsAtPos(from);
  const last = view.coordsAtPos(to, -1);
  const box = documentBounds(view);
  if (!first || first.top < box.top || first.top >= box.bottom - 30) return null;
  return {
    top: first.top,
    // At the end of a scene unfold into the empty area, away from the previous paragraph.
    preferBelow: !!last && view.state.doc.lineAt(to).number === view.state.doc.lines &&
      last.bottom < box.bottom - 200,
    // A second surface below a wrapped selection should clear its last visible line.
    bottom: last && last.bottom <= box.bottom - 48 ? last.bottom : first.bottom,
    left:
      last && Math.abs(first.top - last.top) < 2
        ? (first.left + last.right) / 2
        : (box.left + box.right) / 2,
  };
}
