import { useLayoutEffect, useRef } from 'react';
import type { Project } from '../../contracts/project';
import type { BinderController } from './useBinder';

// Animate only confirmed trash changes. Scrolling the virtual list, folding a
// chapter or switching projects must not look like deleting a manuscript.
export function useTreeTransitions(
  project: Project,
  { rows, view, rowHeight, rowInset, indent }: BinderController,
) {
  const tree = useRef<HTMLDivElement>(null);
  const previous = useRef({ path: project.path, trash: project.trash, rows, view });
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = { path: project.path, trash: project.trash, rows, view };
    const host = tree.current;
    if (
      !host?.animate ||
      view !== 'texts' ||
      before.path !== project.path ||
      before.view !== view ||
      before.trash === project.trash ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const wasRemoved = new Set(before.trash?.map((row) => row.id));
    const removed = new Set(project.trash?.map((row) => row.id));
    const parent = host.parentElement;
    if (!parent || !parent.clientHeight) return;
    const first = Math.max(0, Math.floor(parent.scrollTop / rowHeight) - 1);
    const count = Math.ceil(parent.clientHeight / rowHeight) + 2;
    const ghosts: HTMLElement[] = [];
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
      if (item && wasRemoved.has(item.section.id) && !removed.has(item.section.id)) {
        row.animate(
          [
            { opacity: 0, translate: '0 -4px' },
            { opacity: 1, translate: 'none' },
          ],
          { duration: 190, easing: 'ease-out' },
        );
      }
    }
    return () => ghosts.forEach((ghost) => ghost.remove());
  }, [project.path, project.trash, view, rows, rowHeight, rowInset, indent]);
  return tree;
}
