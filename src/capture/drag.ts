import { captureDragType } from '../contracts/inbox';

export interface CaptureDrag {
  text: string;
  projectPath: string;
  branch: string;
}

let active: CaptureDrag | null = null;
const listeners = new Set<() => void>();

export function currentCaptureDrag() {
  return active;
}

export function beginCaptureDrag(value: CaptureDrag, transfer: DataTransfer) {
  active = value;
  transfer.effectAllowed = 'copy';
  transfer.setData(captureDragType, JSON.stringify(value));
  const image = document.createElement('canvas');
  image.width = image.height = 1;
  image.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none';
  image.setAttribute('aria-hidden', 'true');
  document.body.append(image);
  image.getBoundingClientRect();
  try {
    transfer.setDragImage?.(image, 0, 0);
  } finally {
    requestAnimationFrame(() => image.remove());
  }
}

export function endCaptureDrag() {
  if (!active) return;
  active = null;
  for (const listener of listeners) listener();
}

export function onCaptureDragEnd(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
