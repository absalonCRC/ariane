import { Decoration, Direction, layer, type EditorView, type LayerMarker } from '@codemirror/view';

export function contourMark(className: string, from: number, to: number) {
  return Decoration.mark({
    class: className,
    attributes: { 'data-match-contour': `${className}:${from}:${to}` },
  }).range(from, to);
}

interface Rect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
const height = (rect: Rect) => rect.bottom - rect.top;
const middle = (rect: Rect) => (rect.top + rect.bottom) / 2;

// Inline markup can divide the same match into several DOM boxes on one visual line.
export function mergeMatchRects(rects: readonly Rect[]): Rect[] {
  const rows: Rect[][] = [];
  const visible = rects.filter((rect) => rect.right > rect.left && height(rect) > 0);
  for (const rect of visible.sort((a, b) => middle(a) - middle(b))) {
    const row = rows.at(-1);
    const first = row?.[0];
    if (
      row &&
      first &&
      Math.abs(middle(first) - middle(rect)) <= Math.min(height(first), height(rect)) / 3
    )
      row.push(rect);
    else rows.push([rect]);
  }
  return rows.flatMap((row) => {
    const runs: Rect[] = [];
    for (const rect of row.sort((a, b) => a.left - b.left)) {
      const last = runs.at(-1);
      if (last && rect.left <= last.right + 2) {
        last.right = Math.max(last.right, rect.right);
        last.top = Math.min(last.top, rect.top);
        last.bottom = Math.max(last.bottom, rect.bottom);
      } else {
        runs.push({ left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom });
      }
    }
    return runs;
  });
}

const svgNS = 'http://www.w3.org/2000/svg';
const pixel = (n: number) => Math.round(n * 8) / 8;

function newStroke() {
  const offset = () => Math.random() * 2 - 1;
  return { seam: offset(), tilt: offset(), top: offset(), bottom: offset(), sides: offset() };
}

type Stroke = ReturnType<typeof newStroke>;
const visibleStrokes = new WeakMap<EditorView, Map<string, Stroke>>();

function outline(w: number, h: number, stroke: Stroke) {
  // Keep the variations small in pixels, even on long lines.
  const deviation = Math.min(h * 0.075, 1.8);
  const tilt = deviation * stroke.tilt;
  const top = deviation * stroke.top;
  const bottom = deviation * stroke.bottom;
  const endRadius = Math.min(h * 0.43, w * 0.37);
  const left = endRadius * (1 + stroke.sides * 0.09);
  const right = endRadius * (1 - stroke.sides * 0.09);
  const { seam } = stroke;
  return [
    `M ${w - right * (0.48 + seam * 0.12)} ${h * (0.27 - seam * 0.045) + tilt}`,
    `C ${w - right * 0.82} ${h * 0.04 + tilt} ${w - right * 1.3} ${1.9 + tilt} ${w - right * 1.55} ${1.7 + tilt}`,
    `C ${w * 0.62} ${0.3 + top} ${w * 0.27} ${1.8 - top} ${left} ${h * 0.11 - tilt}`,
    `C ${-left * 0.23} ${h * 0.17 - tilt} 0 ${h * 0.81 - tilt} ${left} ${h * 0.91 - tilt}`,
    `C ${w * 0.33} ${h - 0.2 + bottom} ${w * 0.68} ${h - 0.7 - bottom} ${w - right} ${h * 0.88 + tilt}`,
    `C ${w + right * 0.08} ${h * 0.76 + tilt} ${w + right * 0.01} ${h * 0.32 + tilt} ${w - right * (0.72 + seam * 0.12)} ${h * (0.2 - seam * 0.035) + tilt}`,
  ].join(' ');
}

class ContourMarker implements LayerMarker {
  constructor(
    readonly doc: Document,
    readonly key: string,
    readonly left: number,
    readonly top: number,
    readonly width: number,
    readonly height: number,
    readonly color: string,
    readonly secondary: boolean,
    readonly delay: number,
    readonly stroke: Stroke,
  ) {}
  eq(other: ContourMarker) {
    return (
      this.key === other.key &&
      this.left === other.left &&
      this.top === other.top &&
      this.width === other.width &&
      this.height === other.height &&
      this.color === other.color &&
      this.secondary === other.secondary &&
      this.delay === other.delay &&
      this.stroke === other.stroke
    );
  }
  draw() {
    const element = this.doc.createElement('div');
    element.className = 'cm-match-contour';
    const svg = this.doc.createElementNS(svgNS, 'svg');
    const path = this.doc.createElementNS(svgNS, 'path');
    path.setAttribute('pathLength', '1');
    svg.append(path);
    element.append(svg);
    this.paint(element);
    return element;
  }
  update(element: HTMLElement, previous: LayerMarker) {
    if (
      !(previous instanceof ContourMarker) ||
      previous.key !== this.key ||
      previous.stroke !== this.stroke
    )
      return false;
    this.paint(element);
    return true;
  }
  private paint(element: HTMLElement) {
    element.style.left = this.left + 'px';
    element.style.top = this.top + 'px';
    element.style.width = this.width + 'px';
    element.style.height = this.height + 'px';
    element.style.color = this.color;
    element.style.opacity = this.secondary ? '0.48' : '0.85';
    element.style.setProperty('--match-contour-delay', this.delay + 'ms');
    element.firstElementChild!.firstElementChild!.setAttribute(
      'd',
      outline(this.width, this.height, this.stroke),
    );
  }
}

export const matchContours = layer({
  above: true,
  class: 'cm-match-contours',
  update: () => false,
  markers(view) {
    const groups = new Map<string, { rects: Rect[]; color: string; secondary: boolean }>();
    const window = view.dom.ownerDocument.defaultView!;
    for (const mark of view.contentDOM.querySelectorAll<HTMLElement>('[data-match-contour]')) {
      const key = mark.dataset.matchContour!;
      let group = groups.get(key);
      if (!group) {
        group = {
          rects: [],
          color: window.getComputedStyle(mark).color,
          secondary: mark.matches('.cm-text-search-match:not(.current)'),
        };
        groups.set(key, group);
      }
      group.rects.push(...mark.getClientRects());
    }
    // Preserve a stroke while its fragment is shown, including during layout updates.
    // Clearing the match discards it so the same text can be circled again differently.
    const previous = visibleStrokes.get(view);
    if (!groups.size) {
      visibleStrokes.delete(view);
      return [];
    }
    const strokes = new Map<string, Stroke>();
    visibleStrokes.set(view, strokes);
    const scroller = view.scrollDOM;
    const bounds = scroller.getBoundingClientRect();
    const left =
      (view.textDirection === Direction.LTR
        ? bounds.left
        : bounds.right - scroller.clientWidth * view.scaleX) -
      scroller.scrollLeft * view.scaleX;
    const top = bounds.top - scroller.scrollTop * view.scaleY;
    return [...groups].flatMap(([key, { rects, color, secondary }]) =>
      mergeMatchRects(rects).map((rect, index) => {
        const fragment = `${key}:${index}`;
        const stroke = previous?.get(fragment) ?? newStroke();
        strokes.set(fragment, stroke);
        const h = height(rect);
        const padX = Math.min(8, h * 0.2);
        const padY = Math.min(3, h * 0.07);
        return new ContourMarker(
          view.dom.ownerDocument,
          fragment,
          pixel(rect.left - left - padX),
          pixel(rect.top - top - padY),
          pixel(rect.right - rect.left + padX * 2),
          pixel(h + padY * 2),
          color,
          secondary,
          Math.min(index * 30, 90),
          stroke,
        );
      }),
    );
  },
});
