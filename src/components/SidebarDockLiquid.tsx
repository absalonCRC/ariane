import { useId, useLayoutEffect, useRef } from 'react';

interface Drop {
  angle: number;
  bend: number;
  reach: number;
}

const center = { x: 19, y: 99 };
const radius = 78;
const vector = (angle: number) => ({ x: Math.cos(angle), y: Math.sin(angle) });
const offset = (point: typeof center, direction: typeof center, distance: number) => ({
  x: point.x + direction.x * distance,
  y: point.y + direction.y * distance,
});
const side = (origin: typeof center, axis: typeof center, distance: number) =>
  offset(origin, { x: -axis.y, y: axis.x }, distance);
const point = ({ x, y }: typeof center) => `${x} ${y}`;
const ease = (progress: number) => 1 - (1 - progress) ** 3;
const mix = (from: number, to: number, progress: number) => from + (to - from) * progress;

export function SidebarDockLiquid({ target }: { target: number | null }) {
  const filter = useId();
  const neck = useRef<SVGPathElement>(null);
  const tip = useRef<SVGCircleElement>(null);
  const current = useRef<Drop>({ angle: 0, bend: 0, reach: 0 });

  useLayoutEffect(() => {
    const previous = current.current;
    const angle = target === null ? previous.angle : ((target - 3) * Math.PI) / 6;
    const reach = target === null ? 0 : radius;
    const from = previous.reach ? previous : { ...previous, angle, bend: angle };
    let frame = 0;

    function draw(drop: Drop) {
      current.current = drop;
      const direction = vector(drop.angle);
      const trail = vector(drop.bend);
      const end = offset(center, direction, drop.reach);
      const middle = offset(center, trail, drop.reach * 0.55);
      const [baseRight, middleRight, tipRight, tipLeft, middleLeft, baseLeft] = [
        side(center, trail, 14),
        side(middle, trail, 7),
        side(end, direction, 12),
        side(end, direction, -12),
        side(middle, trail, -7),
        side(center, trail, -14),
      ];
      const lead = drop.reach * 0.2;
      neck.current?.setAttribute(
        'd',
        drop.reach === 0
          ? ''
          : [
              `M ${point(baseRight)}`,
              `C ${point(offset(baseRight, trail, lead))} ${point(offset(middleRight, trail, -lead))} ${point(middleRight)}`,
              `C ${point(offset(middleRight, trail, lead))} ${point(offset(tipRight, direction, -lead))} ${point(tipRight)}`,
              `L ${point(tipLeft)}`,
              `C ${point(offset(tipLeft, direction, -lead))} ${point(offset(middleLeft, trail, lead))} ${point(middleLeft)}`,
              `C ${point(offset(middleLeft, trail, -lead))} ${point(offset(baseLeft, trail, lead))} ${point(baseLeft)} Z`,
            ].join(' '),
      );
      tip.current?.setAttribute('cx', String(end.x));
      tip.current?.setAttribute('cy', String(end.y));
    }

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (reduced?.matches || (from.angle === angle && from.bend === angle && from.reach === reach)) {
      draw({ angle, bend: angle, reach });
      return;
    }
    const start = performance.now();
    const duration = target === null ? 340 : 320;
    function animate(now: number) {
      const elapsed = reduced?.matches ? 1 : Math.max(0, Math.min(1, (now - start) / duration));
      draw({
        angle: mix(from.angle, angle, ease(elapsed)),
        bend: mix(from.bend, angle, ease(elapsed ** 1.6)),
        reach: mix(from.reach, reach, ease(elapsed)),
      });
      if (elapsed < 1) frame = requestAnimationFrame(animate);
    }
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [target]);

  return (
    <svg className="binder-footer-liquid" width="118" height="118" aria-hidden="true">
      <defs>
        <filter id={filter} filterUnits="userSpaceOnUse" x="0" y="0" width="118" height="118">
          <feGaussianBlur stdDeviation="3" />
          <feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -10" />
        </filter>
      </defs>
      <g filter={`url(#${filter})`}>
        <circle cx={center.x} cy={center.y} r="18" />
        <path ref={neck} />
        <circle className="binder-footer-liquid-tip" ref={tip} cx={center.x} cy={center.y} r="18" />
      </g>
    </svg>
  );
}
