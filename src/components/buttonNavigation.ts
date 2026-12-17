import type { KeyboardEvent } from 'react';

// Move focus only. Space or Enter still activates the current command.
export function navigateOptions(event: KeyboardEvent<HTMLElement>, columns = 0) {
  navigationTarget(event, columns)?.focus();
}

export function navigationTarget(
  event: KeyboardEvent<HTMLElement>,
  columns = 0,
  selector = 'button:enabled',
) {
  if (
    event.defaultPrevented ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.nativeEvent.isComposing ||
    event.nativeEvent.keyCode === 229 ||
    !(event.target instanceof HTMLButtonElement)
  )
    return;
  const step =
    event.key === 'ArrowLeft'
      ? -1
      : event.key === 'ArrowRight'
        ? 1
        : event.key === 'ArrowUp'
          ? -columns
          : event.key === 'ArrowDown'
            ? columns
            : 0;
  if (!step && event.key !== 'Home' && event.key !== 'End') return;
  const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>(selector));
  const index = buttons.indexOf(event.target);
  if (index < 0) return;
  event.preventDefault();
  event.stopPropagation();
  const next =
    event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? buttons.length - 1
        : (index + step + buttons.length) % buttons.length;
  return buttons[next];
}
