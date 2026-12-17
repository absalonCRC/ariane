// @vitest-environment jsdom
import { EditorView } from '@codemirror/view';
import { expect, it, vi } from 'vitest';
import { marginMatches, setMarginMatch } from '../src/editor/entities';
import { matchContours, mergeMatchRects } from '../src/editor/matchContours';
import { highlightTextMatch, textSearchHighlight } from '../src/editor/textSearch';

it('joins adjacent inline boxes while keeping wrapped or separated text in its own contour', () => {
  const first = { left: 320, right: 349, top: 12, bottom: 32 };
  const styled = { left: 349, right: 398, top: 10, bottom: 33 };
  const wrapped = { left: 18, right: 74, top: 44, bottom: 64 };
  const separated = { left: 101, right: 125, top: 44, bottom: 64 };
  const collapsed = { left: 74, right: 74, top: 44, bottom: 64 };

  expect(mergeMatchRects([wrapped, styled, collapsed, separated, first])).toEqual([
    { left: 320, right: 398, top: 10, bottom: 33 },
    wrapped,
    separated,
  ]);
  expect(first).toEqual({ left: 320, right: 349, top: 12, bottom: 32 });
});

it('reserves the drawn contour for the current text match as the reader moves between results', () => {
  const view = new EditorView({
    doc: 'La digue, la barque et la mer.',
    extensions: [textSearchHighlight],
  });
  try {
    const marked = () => [...view.dom.querySelectorAll('.cm-text-search-match')];
    highlightTextMatch(view, 'la', 'first');
    expect(marked().map((mark) => mark.textContent)).toEqual(['La', 'la', 'la']);
    expect(marked().map((mark) => mark.hasAttribute('data-match-contour'))).toEqual([true, false, false]);
    highlightTextMatch(view, 'la', 'next');
    expect(marked().map((mark) => mark.hasAttribute('data-match-contour'))).toEqual([false, true, false]);
    highlightTextMatch(view, '');
    expect(marked()).toHaveLength(0);
  } finally {
    view.destroy();
  }
});

it('keeps a visible stroke during other updates and redraws the same text on reappearance', async () => {
  const elementRects = HTMLElement.prototype.getClientRects;
  const boxes = [new DOMRect(30, 20, 50, 20), new DOMRect(10, 50, 40, 20)];
  const mockRects = vi.spyOn(HTMLElement.prototype, 'getClientRects').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.hasAttribute('data-match-contour')
      ? Object.assign(boxes, { item: (i: number) => boxes[i] ?? null })
      : elementRects.call(this);
  });
  const rangeRects = Object.getOwnPropertyDescriptor(Range.prototype, 'getClientRects');
  const rangeRect = Object.getOwnPropertyDescriptor(Range.prototype, 'getBoundingClientRect');
  Object.defineProperty(Range.prototype, 'getClientRects', { configurable: true, value: () => [] });
  Object.defineProperty(Range.prototype, 'getBoundingClientRect', {
    configurable: true,
    value: () => new DOMRect(),
  });

  const view = new EditorView({
    doc: 'Léonie Morel et le phare',
    parent: document.body,
    extensions: [marginMatches, textSearchHighlight, matchContours],
  });
  const strokes = () =>
    [...view.dom.querySelectorAll('.cm-match-contour path')].map((path) => path.getAttribute('d'));
  const hover = (active: boolean) =>
    view.dispatch({ effects: setMarginMatch.of(active ? [{ from: 0, to: 12 }] : []) });
  try {
    hover(true);
    await vi.waitFor(() => expect(strokes()).toHaveLength(2));
    const [first, second] = strokes();

    highlightTextMatch(view, 'phare');
    await vi.waitFor(() => expect(strokes()).toHaveLength(4));
    expect(strokes().slice(0, 2)).toEqual([first, second]);
    const searchStrokes = strokes().slice(2);

    hover(false);
    highlightTextMatch(view, '');
    await vi.waitFor(() => expect(strokes()).toHaveLength(0));
    hover(true);
    await vi.waitFor(() => expect(strokes()).toHaveLength(2));
    expect(strokes()[0]).not.toBe(first);
    expect(strokes()[1]).not.toBe(second);

    highlightTextMatch(view, 'phare');
    await vi.waitFor(() => expect(strokes()).toHaveLength(4));
    expect(strokes()[2]).not.toBe(searchStrokes[0]);
    expect(strokes()[3]).not.toBe(searchStrokes[1]);
  } finally {
    view.destroy();
    mockRects.mockRestore();
    if (rangeRects) Object.defineProperty(Range.prototype, 'getClientRects', rangeRects);
    else Reflect.deleteProperty(Range.prototype, 'getClientRects');
    if (rangeRect) Object.defineProperty(Range.prototype, 'getBoundingClientRect', rangeRect);
    else Reflect.deleteProperty(Range.prototype, 'getBoundingClientRect');
  }
});
