import type { EditorView } from '@codemirror/view';
import type { SelectionAnchor } from '../components/selectionPopover';
import { documentBounds } from './scrolling';

export function selectionAnchor(view: EditorView, from: number, to: number): SelectionAnchor | null {
  const first = view.coordsAtPos(from);
  const last = view.coordsAtPos(to, -1);
  const box = documentBounds(view);
  if (!first || first.top < box.top || first.top >= box.bottom - 30) return null;
  return {
    top: first.top,
    bottom: first.bottom,
    left: last && Math.abs(first.top - last.top) < 2
      ? (first.left + last.right) / 2
      : (box.left + box.right) / 2,
  };
}
