import { useLayoutEffect } from 'react';

// The bottom edge always wraps the actual button row. Additional lines can extend
// further on either side, with a continuous curve back to the microphone and search.
function capsuleOutline(
  width: number,
  height: number,
  rowHeight: number,
  left: number,
  right: number,
) {
  const edge = Math.max(height / 2, height - rowHeight);
  const radius = Math.min(rowHeight / 2, width / 2);
  const shoulder = (space: number) =>
    Math.min(16, Math.max(0, space / 2), Math.max(0, edge - radius));
  const l = shoulder(left);
  const r = shoulder(width - right);
  return [
    `M${radius} 0 H${width - radius} A${radius} ${radius} 0 0 1 ${width} ${radius}`,
    `V${edge - r} q0 ${r} ${-r} ${r} H${right + r} q${-r} 0 ${-r} ${r}`,
    `V${height - radius} a${radius} ${radius} 0 0 1 ${-radius} ${radius}`,
    `H${left + radius} a${radius} ${radius} 0 0 1 ${-radius} ${-radius}`,
    `V${edge + l} q0 ${-l} ${-l} ${-l} H${l} q${-l} 0 ${-l} ${-l}`,
    `V${radius} A${radius} ${radius} 0 0 1 ${radius} 0 Z`,
  ].join(' ');
}

/** Follow intrinsic content sizes and the CSS transition, without resizing the editor. */
export function useBottomPanel(panel: HTMLDivElement | null) {
  useLayoutEffect(() => {
    const row = panel?.parentElement;
    const goal = row?.querySelector<HTMLElement>('.counter-goal-slot');
    const choices = row?.querySelector<HTMLElement>('.counter-choices');
    const capsule = row?.querySelector<SVGSVGElement>('.writing-capsule');
    const path = capsule?.querySelector('path');
    if (!panel || !row || !goal || !choices || !capsule || !path) return;
    const layers = [panel, goal, choices];
    const footer = row.closest('footer') ?? row;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const panelHeight = panel.offsetHeight;
      const goalHeight = goal.offsetHeight;
      // The adjacent depth slider also needs to clear the search or dictation row.
      footer.style.setProperty('--panel-height', `${panelHeight}px`);
      row.style.setProperty('--goal-height', `${goalHeight}px`);
    };
    const draw = () => {
      const box = capsule.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const base = row.getBoundingClientRect();
      const left = Math.max(0, base.left - 5 - box.left);
      const right = Math.min(box.width, base.right + 5 - box.left);
      // Reveal the actual controls only as the silhouette reaches them, including
      // when a long results list replaces a single line or an animation reverses.
      const clips = layers.map((element) => {
        const rect = element.getBoundingClientRect();
        if (!rect.height || rect.bottom > base.top) return '';
        const top = Math.max(0, box.top - rect.top);
        const start = Math.max(0, box.left - rect.left);
        const end = Math.max(0, rect.right - box.right);
        return `inset(${top}px ${end}px 0 ${start}px round 18px 18px 0 0)`;
      });
      path.setAttribute('d', capsuleOutline(box.width, box.height, base.height, left, right));
      layers.forEach((element, index) => {
        element.style.clipPath = clips[index];
      });
    };
    measure();
    draw();
    if (typeof ResizeObserver === 'undefined') return;
    const content = new ResizeObserver(() => {
      // Changing height here would immediately resize the observed SVG when
      // transitions are disabled. Keep new rows clipped until the next frame.
      draw();
      if (!frame) frame = requestAnimationFrame(measure);
    });
    content.observe(panel);
    content.observe(goal);
    const outline = new ResizeObserver(draw);
    outline.observe(row);
    outline.observe(capsule);
    window.addEventListener('resize', draw);
    return () => {
      cancelAnimationFrame(frame);
      content.disconnect();
      outline.disconnect();
      window.removeEventListener('resize', draw);
    };
  }, [panel]);
}
