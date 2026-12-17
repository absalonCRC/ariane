import { useLayoutEffect, useRef, type RefObject } from 'react';
import { useDisclosureKeys } from './useDisclosureKeys';

// WebKit can leave the insertion point in the manuscript when a toolbar button
// is clicked. Neither blur nor key events on the menu cover that interaction.
export function useChromeMenu(
  trigger: RefObject<HTMLButtonElement | null>,
  open: boolean,
  setOpen: (open: boolean) => void,
) {
  const ref = useRef<HTMLDivElement>(null);
  const onKeyDown = useDisclosureKeys(trigger, open, setOpen);
  useLayoutEffect(() => {
    const root = ref.current;
    if (!open || !root) return;
    const dismiss = () => setOpen(false);
    const outside = (event: Event) => {
      if (event.target instanceof Node && !root.contains(event.target)) dismiss();
    };
    const escape = (event: KeyboardEvent) => {
      if (
        event.key !== 'Escape' ||
        event.defaultPrevented ||
        event.isComposing ||
        event.keyCode === 229
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      if (root.contains(document.activeElement) || document.activeElement === document.body)
        trigger.current?.focus({ preventScroll: true });
      dismiss();
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('click', outside, true);
    document.addEventListener('focusin', outside, true);
    document.addEventListener('keydown', escape, true);
    window.addEventListener('blur', dismiss);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('click', outside, true);
      document.removeEventListener('focusin', outside, true);
      document.removeEventListener('keydown', escape, true);
      window.removeEventListener('blur', dismiss);
    };
  }, [open, setOpen, trigger]);
  return { ref, onKeyDown };
}
