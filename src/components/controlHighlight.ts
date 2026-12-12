import type { FocusEvent, PointerEvent } from 'react';

// Only the paint moves. The button, its label and the keyboard outline stay in place.
export function positionHighlight(parent: HTMLElement, button: HTMLElement | null) {
  if (!button) {
    delete parent.dataset.highlight;
    return;
  }
  parent.style.setProperty('--item-left', button.offsetLeft + 'px');
  parent.style.setProperty('--item-top', button.offsetTop + 'px');
  parent.style.setProperty('--item-width', button.offsetWidth + 'px');
  parent.style.setProperty('--item-height', button.offsetHeight + 'px');
  parent.dataset.highlight = button.dataset.tone ?? 'normal';
}

function follow(event: PointerEvent<HTMLElement> | FocusEvent<HTMLElement>) {
  const button = event.target instanceof Element ? event.target.closest('button') : null;
  if (button && !button.disabled) positionHighlight(event.currentTarget, button);
}

export const menuHighlight = {
  onPointerOver: follow,
  onFocus: follow,
  onPointerLeave(event: PointerEvent<HTMLElement>) {
    positionHighlight(
      event.currentTarget,
      event.currentTarget.querySelector('button:focus-visible'),
    );
  },
};
