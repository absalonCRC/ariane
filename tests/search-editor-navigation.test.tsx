// @vitest-environment jsdom
import { act, createRef } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { Editor, type EditorHandle } from '../src/editor/Editor';
import { EditorView } from '@codemirror/view';
import { defaultSettings } from '../src/contracts/settings';
import { type Section } from '../src/contracts/project';
vi.mock('../src/platform/client', () => ({ native: false, request: vi.fn(async () => []) }));
it('navigates text matches by keyboard and circles only the chosen source occurrence', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const rects = Object.getOwnPropertyDescriptor(Range.prototype, 'getClientRects');
  const rect = Object.getOwnPropertyDescriptor(Range.prototype, 'getBoundingClientRect');
  Object.defineProperty(Range.prototype, 'getClientRects', { configurable: true, value: () => [] });
  Object.defineProperty(Range.prototype, 'getBoundingClientRect', {
    configurable: true,
    value: () => new DOMRect(),
  });
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host),
    handle = createRef<EditorHandle>();
  const text = 'La lune et encore la lune.';
  const section = {
    id: 's',
    title: 'Texte',
    text,
    parent: null,
    kind: 'scene',
    position: 0,
    revision: 0,
    synopsis: '',
    status: '',
    goal: 0,
  } as Section;
  try {
    await act(async () =>
      root.render(
        <>
          <input aria-label="Recherche de test" />
          <Editor
            ref={handle}
            sections={[section]}
            generation={1}
            settings={defaultSettings}
            searchQuery="lune"
            onChange={vi.fn()}
            onVisible={vi.fn()}
            onWords={vi.fn()}
            onCharacters={vi.fn()}
            onCursor={vi.fn()}
            onTyping={vi.fn()}
          />
        </>,
      ),
    );
    const input = host.querySelector('input')!;
    input.focus();
    await act(async () => handle.current!.findText('lune', 'first'));
    expect(document.activeElement).toBe(input);
    const view = EditorView.findFromDOM(host.querySelector('.cm-editor')!)!;
    expect(view.state.selection.main.from).toBe(3);
    view.focus();
    await act(async () =>
      view.contentDOM.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
      ),
    );
    expect(view.state.selection.main.from).toBe(21);
    await act(async () =>
      view.contentDOM.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }),
      ),
    );
    expect(view.state.selection.main.from).toBe(3);
    expect(document.activeElement).toBe(view.contentDOM);
    await act(async () => handle.current!.revealMatch(section.id, 21, 'lune', 'source'));
    expect(host.querySelector('.cm-text-search-match')).toBeNull();
    expect([...host.querySelectorAll('.cm-source-occurrence')].map((mark) => mark.textContent))
      .toEqual(['lune']);
    expect(view.state.selection.main.from).toBe(21);
    expect(view.state.selection.main.empty).toBe(true);
    await act(async () => handle.current!.revealMatch(section.id, 0, 'lune', 'source'));
    expect(host.querySelector('.cm-source-occurrence')).toBeNull();
    await act(async () => handle.current!.findText('lune', 'first'));
    expect(host.querySelectorAll('.cm-text-search-match')).toHaveLength(2);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    if (rects) Object.defineProperty(Range.prototype, 'getClientRects', rects);
    else Reflect.deleteProperty(Range.prototype, 'getClientRects');
    if (rect) Object.defineProperty(Range.prototype, 'getBoundingClientRect', rect);
    else Reflect.deleteProperty(Range.prototype, 'getBoundingClientRect');
  }
});

it('underlines detected names only in the hovered passage without changing the selection', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const rects = Object.getOwnPropertyDescriptor(Range.prototype, 'getClientRects');
  const rect = Object.getOwnPropertyDescriptor(Range.prototype, 'getBoundingClientRect');
  Object.defineProperty(Range.prototype, 'getClientRects', { configurable: true, value: () => [] });
  Object.defineProperty(Range.prototype, 'getBoundingClientRect', { configurable: true, value: () => new DOMRect() });
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const handle = createRef<EditorHandle>();
  const section = {
    id: 'hover', title: 'Texte', parent: null, kind: 'scene', position: 0,
    revision: 0, synopsis: '', status: '', goal: 0,
    text: 'Élise et Élise.\nÉlise ailleurs.',
    outline: { version: 1, nodes: [
      { id: 'first', parent: null, start: 0 },
      { id: 'second', parent: null, start: 16 },
    ] },
  } as Section;
  try {
    await act(async () => root.render(
      <Editor ref={handle} sections={[section]} generation={1} settings={defaultSettings}
        onChange={vi.fn()} onVisible={vi.fn()} onWords={vi.fn()} onCharacters={vi.fn()}
        onCursor={vi.fn()} onTyping={vi.fn()} />,
    ));
    const view = EditorView.findFromDOM(host.querySelector('.cm-editor')!)!;
    await act(async () => view.dispatch({ selection: { anchor: 2 } }));
    const before = view.state.selection;
    await act(async () => handle.current!.highlightMarginMatch('hover', 'first', ['elise']));
    expect([...host.querySelectorAll('.cm-margin-match')].map((node) => node.textContent))
      .toEqual(['Élise', 'Élise']);
    expect(view.state.selection.eq(before)).toBe(true);
    await act(async () => handle.current!.highlightMarginMatch('hover', 'second', ['Élise']));
    const marks = [...host.querySelectorAll('.cm-margin-match')];
    expect(marks).toHaveLength(1);
    expect(marks[0].closest('.cm-line')?.textContent).toBe('Élise ailleurs.');
    await act(async () => view.dispatch({ changes: { from: 0, insert: 'x' } }));
    expect(host.querySelector('.cm-margin-match')).toBeNull();
    await act(async () => handle.current!.highlightMarginMatch(null, null, []));
  } finally {
    await act(async () => root.unmount());
    host.remove();
    if (rects) Object.defineProperty(Range.prototype, 'getClientRects', rects);
    else Reflect.deleteProperty(Range.prototype, 'getClientRects');
    if (rect) Object.defineProperty(Range.prototype, 'getBoundingClientRect', rect);
    else Reflect.deleteProperty(Range.prototype, 'getBoundingClientRect');
  }
});
