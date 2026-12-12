export interface SelectionAnchor {
  left: number;
  top: number;
  bottom: number;
}

export function placeSelectionPopover(panel: HTMLElement, anchor: SelectionAnchor) {
  const { offsetWidth: width, offsetHeight: height } = panel;
  const { innerWidth, innerHeight } = panel.ownerDocument.defaultView!;
  const above = anchor.top - height - 9;
  panel.dataset.side = above >= 40 ? 'above' : 'below';
  panel.style.left = `${Math.max(8, Math.min(anchor.left - width / 2, innerWidth - width - 8))}px`;
  panel.style.top = `${above >= 40 ? above : Math.max(8, Math.min(anchor.bottom + 9, innerHeight - height - 8))}px`;
}
