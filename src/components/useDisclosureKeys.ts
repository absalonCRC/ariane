import { useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from 'react';

// Only the trigger and the disclosed actions participate. Nested fields keep their editing keys.
export function useDisclosureKeys(
  trigger: RefObject<HTMLButtonElement | null>,
  open: boolean,
  setOpen: (open: boolean) => void,
  axis: 'vertical' | 'horizontal' = 'vertical',
) {
  const pending = useRef<'first' | 'last' | null>(null);
  useLayoutEffect(() => {
    const edge = pending.current;
    pending.current = null;
    if (!open || !edge) return;
    // Some lists, including recent projects, only mount once their trigger opens.
    const id = trigger.current?.getAttribute('aria-controls');
    const panel = id && document.getElementById(id);
    if (!panel) return;
    const items = panel.querySelectorAll<HTMLButtonElement>('button:enabled');
    items[edge === 'first' ? 0 : items.length - 1]?.focus();
  }, [open, trigger]);

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.nativeEvent.isComposing ||
      event.nativeEvent.keyCode === 229
    )
      return;
    const next = axis === 'horizontal' ? 'ArrowRight' : 'ArrowDown';
    const previous = axis === 'horizontal' ? 'ArrowLeft' : 'ArrowUp';
    if (![next, previous, 'Home', 'End'].includes(event.key)) return;
    const target = event.target;
    if (!(target instanceof HTMLButtonElement)) return;
    const id = trigger.current?.getAttribute('aria-controls');
    if (!id) return;
    const last = event.key === 'End' || event.key === previous;
    if (!open && target === trigger.current) {
      event.preventDefault();
      event.stopPropagation();
      pending.current = last ? 'last' : 'first';
      setOpen(true);
      return;
    }
    const body = document.getElementById(id);
    if (!open || !body || (target !== trigger.current && !body.contains(target))) return;
    const items = Array.from(body.querySelectorAll<HTMLButtonElement>('button:enabled'));
    if (!items.length) return;
    event.preventDefault();
    event.stopPropagation();
    const index = items.indexOf(target);
    if (index < 0 || event.key === 'Home' || event.key === 'End') {
      items[last ? items.length - 1 : 0].focus();
    } else {
      items[(index + (last ? -1 : 1) + items.length) % items.length].focus();
    }
  }
  return onKeyDown;
}
