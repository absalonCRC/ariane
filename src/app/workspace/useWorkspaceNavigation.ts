import { useEffect } from 'react';
import { effectiveBindings } from '../commands/shortcuts';

const controls =
  'button:enabled, input:enabled, select:enabled, textarea:enabled, [tabindex="0"], [contenteditable="true"]';

// Tab stays local to the normal document order. F6 skips whole groups, including
// the virtualized tree, without changing the saved selection or opening a panel.
const regions = [
  ['#project-sidebar', '.tree-title[aria-current="page"]', '.tree-title', '.library-project-title'],
  ['.edge-trigger[aria-controls="project-sidebar"]'],
  ['.manuscript-column', '.cm-content', '.document-title'],
  ['.workspace-page, .history-editor'],
  ['.source-margin, .annotation-margin', '.source-label', '.annotation-draft'],
  ['.source-card, .reader, .outline-details'],
  ['.statusbar', '.palette-field input', '.counter-value', '.header-search-trigger'],
  ['.floating-vault-results', '.vault-result-open'],
  ['.binder-footer', '.theme-switcher'],
  ['.window-title', '.path-trigger'],
  ['.app-header', '.menu-trigger', '.focus-mode-trigger'],
];

function available(element: HTMLElement) {
  return (
    !element.closest('[inert], [hidden], [aria-hidden="true"], :disabled') &&
    element.getClientRects().length > 0 &&
    getComputedStyle(element).visibility === 'visible'
  );
}

function entry(region: HTMLElement, preferred: string[]) {
  if (region.matches(controls) && available(region)) return region;
  for (const selector of [...preferred, controls]) {
    for (const item of region.querySelectorAll<HTMLElement>(selector)) {
      if (available(item)) return item;
    }
  }
  return undefined;
}

export function useWorkspaceNavigation(root: HTMLElement | null) {
  useEffect(() => {
    if (!root) return;
    function navigate(event: KeyboardEvent) {
      if (
        event.key !== 'F6' ||
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.keyCode === 229
      )
        return;
      const active = document.activeElement;
      if (
        !root ||
        !active ||
        (active !== document.body && !root.contains(active)) ||
        active.closest('dialog, [aria-modal="true"]') ||
        document.querySelector('dialog[open]') ||
        Object.values(effectiveBindings()).includes(event.shiftKey ? 'Shift+F6' : 'F6')
      )
        return;
      const visible = regions.flatMap(([selector, ...preferred]) => {
        const result = [];
        for (const region of root.querySelectorAll<HTMLElement>(selector)) {
          if (region.closest('[hidden], [inert], [aria-hidden="true"]')) continue;
          const target = entry(region, preferred);
          if (target) result.push({ region, target });
        }
        return result;
      });
      if (!visible.length) return;
      // The vault results live inside the status bar and form a separate stop.
      const index = visible.reduce((at, { region }, i) => (region.contains(active) ? i : at), -1);
      const start = index < 0 && event.shiftKey ? 0 : index;
      const next = (start + (event.shiftKey ? -1 : 1) + visible.length) % visible.length;
      event.preventDefault();
      const { target } = visible[next];
      target.focus({ preventScroll: true });
      if (!target.matches('.cm-content'))
        target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
    window.addEventListener('keydown', navigate);
    return () => window.removeEventListener('keydown', navigate);
  }, [root]);
}
