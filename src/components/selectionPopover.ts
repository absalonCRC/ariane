export interface SelectionAnchor {
  left: number;
  top: number;
  bottom: number;
  preferBelow?: boolean;
}

export function placeSelectionPopover(panel: HTMLElement, anchor: SelectionAnchor) {
  const { innerWidth, innerHeight } = panel.ownerDocument.defaultView!;
  const actions = panel.querySelector<HTMLElement>('.selection-actions');
  const content = panel.querySelector<HTMLElement>('.selection-extension-content');
  const edge = 8;
  const gap = 9;
  const inset = panel.clientLeft + (parseFloat(getComputedStyle(panel).paddingLeft) || 0);
  const center = (width: number) =>
    Math.max(edge, Math.min(anchor.left - width / 2, innerWidth - width - edge));
  const width = panel.offsetWidth;
  const left = center(width);
  const rowHeight = actions ? actions.offsetHeight + inset * 2 : panel.offsetHeight;
  const above = anchor.top - rowHeight - gap;
  const belowFits = anchor.bottom + gap + panel.offsetHeight < innerHeight - 55;
  const side = above >= 40 && !(anchor.preferBelow && belowFits) ? 'above' : 'below';
  panel.style.setProperty('--selection-origin', (anchor.left - left) + 'px');
  const below = anchor.bottom + gap;
  const rowTop =
    side === 'above' ? above : Math.max(edge, Math.min(below, innerHeight - rowHeight - edge));
  panel.style.left = left + 'px';
  panel.dataset.side = side;
  if (!content || !actions) {
    panel.style.top = rowTop + 'px';
    return;
  }

  // Keep the action under the pointer when the wider form meets a window edge.
  panel.style.setProperty('--action-width', (actions.offsetWidth + inset * 2) + 'px');
  panel.style.setProperty('--action-height', rowHeight + 'px');
  const rowLeft = center(actions.offsetWidth + inset * 2);
  panel.style.setProperty('--actions-offset', rowLeft - left + 'px');
  const roomAbove = rowTop - 40;
  const roomBelow = innerHeight - below - edge;
  // A short space above the line can fit the toolbar but not the form. Put the
  // form on the other side of the text while leaving the toolbar in place.
  const split = side === 'above' && content.scrollHeight + 6 > roomAbove && roomBelow > roomAbove;
  panel.toggleAttribute('data-split', split);
  if (split) {
    panel.style.setProperty('--form-offset', below - rowTop - inset + 'px');
    content.style.maxHeight = Math.max(48, roomBelow) + 'px';
  } else {
    const room = side === 'above' ? roomAbove : innerHeight - rowTop - rowHeight - edge;
    content.style.maxHeight = Math.max(48, room - 4) + 'px';
  }
  panel.style.top =
    (side === 'above' && !split ? anchor.top - panel.offsetHeight - gap : rowTop) + 'px';
}
