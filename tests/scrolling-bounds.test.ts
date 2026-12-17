// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { manuscriptVisibleBounds, standaloneTypewriterCenter } from '../src/editor/scrolling';

it('keeps anchored controls outside the chrome while the manuscript scrolls underneath', () => {
  const column = document.createElement('div');
  column.className = 'manuscript-column';
  vi.spyOn(column, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 700, window.innerHeight),
  );
  expect(manuscriptVisibleBounds(column)).toEqual({ top: 55, bottom: window.innerHeight - 55 });
});

it('does not add chrome insets to a standalone editor', () => {
  const scroller = document.createElement('div');
  const bounds = new DOMRect(0, 12, 700, 600);
  vi.spyOn(scroller, 'getBoundingClientRect').mockReturnValue(bounds);
  expect(manuscriptVisibleBounds(scroller)).toBe(bounds);
});

it('keeps the previous line above the capture caret when an alert takes up the header', () => {
  const line = 33.6;
  for (const header of [92, 110, 142]) {
    const height = 240 - header;
    const center = standaloneTypewriterCenter(height, 120 - header, line);
    expect(center - 1.5 * line).toBeGreaterThanOrEqual(4);
    expect(center + line / 2).toBeLessThanOrEqual(height - 4);
  }
  expect(standaloneTypewriterCenter(294, 119, line)).toBe(119);
  expect(standaloneTypewriterCenter(184, 64, line)).toBe(64);
  expect(standaloneTypewriterCenter(30, -90, line)).toBe(15);
  expect(standaloneTypewriterCenter(0, 0, line)).toBe(0);
});
