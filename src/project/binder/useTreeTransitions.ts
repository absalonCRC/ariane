import { useLayoutEffect, useRef } from 'react';
import { useReducedMotion } from '../../components/useReducedMotion';
import type { Project } from '../../contracts/project';
import type { BinderController } from './useBinder';

// Keep motion tied to a structural change, never to virtual rows mounting on scroll.
export function useTreeTransitions(
  project: Project,
  { rows, view, rowHeight, rowInset, indent, collapsed }: BinderController,
) {
  const tree = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const previous = useRef({ path: project.path, trash: project.trash, rows, view, collapsed });
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = { path: project.path, trash: project.trash, rows, view, collapsed };
    const host = tree.current;
    if (
      !host?.animate ||
      view !== 'texts' ||
      before.path !== project.path ||
      before.view !== view ||
      (before.trash === project.trash && before.collapsed === collapsed) ||
      reduced
    )
      return;
    const wasRemoved = new Set(before.trash?.map((row) => row.id));
    const removed = new Set(project.trash?.map((row) => row.id));
    const parent = host.parentElement;
    if (!parent || !parent.clientHeight) return;
    const first = Math.max(0, Math.floor(parent.scrollTop / rowHeight) - 1);
    const count = Math.ceil(parent.clientHeight / rowHeight) + 2;
    const ghosts: HTMLElement[] = [];
    const entering: Animation[] = [];
    const unfolding = before.collapsed.size > collapsed.size && before.rows.length < rows.length;
    const previouslyShown = unfolding ? new Set(before.rows.map((r) => r.section.id)) : null;
    before.rows.slice(first, first + count).forEach(({ section, depth }, index) => {
      if (!removed.has(section.id) || wasRemoved.has(section.id)) return;
      const label = host.ownerDocument.createElement('span');
      label.className = 'tree-leaving-title';
      label.setAttribute('aria-hidden', 'true');
      label.textContent = section.title;
      label.style.top = (first + index) * rowHeight + 'px';
      label.style.paddingLeft = rowInset + 22 + depth * indent + 'px';
      label.style.lineHeight = rowHeight + 'px';
      host.append(label);
      ghosts.push(label);
      const motion = label.animate(
        [
          { opacity: 0.75, clipPath: 'inset(0)' },
          { opacity: 0, clipPath: 'inset(0 0 100%)' },
        ],
        { duration: 130, easing: 'ease-out' },
      );
      motion.onfinish = motion.oncancel = () => label.remove();
    });
    for (const row of host.querySelectorAll<HTMLElement>('[data-row-index]')) {
      const item = rows[Number(row.dataset.rowIndex)];
      if (!item) continue;
      const restored = wasRemoved.has(item.section.id) && !removed.has(item.section.id);
      if (restored || (previouslyShown && !previouslyShown.has(item.section.id))) {
        entering.push(
          row.animate(
            [
              { opacity: 0, translate: '0 -4px' },
              { opacity: 1, translate: 'none' },
            ],
            { duration: 190, easing: 'ease-out' },
          ),
        );
      }
    }
    return () => {
      ghosts.forEach((ghost) => ghost.remove());
      entering.forEach((animation) => animation.cancel());
    };
  }, [project.path, project.trash, view, rows, rowHeight, rowInset, indent, collapsed, reduced]);
  return tree;
}
