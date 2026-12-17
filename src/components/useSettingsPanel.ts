import { useEffectEvent, useLayoutEffect, useRef } from 'react';
import { usePanelFocus } from './usePanelFocus';

/** Both footer panels can lose button focus to the document on a WebKit click. */
export function useSettingsPanel(open: boolean, onClose?: () => void) {
  const ref = useRef<HTMLElement>(null);
  usePanelFocus(ref, open);
  const dismiss = useEffectEvent(() => onClose?.());
  useLayoutEffect(() => {
    const panel = ref.current;
    if (!open || !panel) return;
    const escape = (event: KeyboardEvent) => {
      if (
        event.key !== 'Escape' ||
        event.defaultPrevented ||
        event.isComposing ||
        event.keyCode === 229 ||
        panel.closest('[inert], [hidden]')
      )
        return;
      const target = event.target;
      if (
        target !== document.body &&
        !(
          target instanceof Element &&
          (panel.contains(target) || target.getAttribute('aria-controls') === panel.id)
        )
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      dismiss();
    };
    // Let a field cancel its draft or preview first, before workspace Escape.
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [open]);
  return ref;
}
