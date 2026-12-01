// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { EditorView } from '@codemirror/view';
import { undo } from '@codemirror/commands';
import { expect, it, vi } from 'vitest';
import { App } from '../src/app/App';
import { ContextMenuProvider } from '../src/components/ContextMenu';
import { request } from '../src/platform/client';

vi.mock('../src/platform/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/platform/client')>();
  const capture = {
    id: 'capture-synthetique', revision: 1, text: 'Capture glissée\nDeuxième ligne',
    createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z',
    status: 'ready', selection: { anchor: 0, head: 0 }, destination: null,
  };
  return {
    ...actual,
    native: true,
    request: async (type: string, args?: unknown) => {
      if (type === 'inboxList') return { items: [capture], more: false };
      if (type === 'inboxPreferences')
        return {
          value: { shortcut: null, sound: false, volume: 1, typewriter: false },
          activeShortcut: null, shortcutError: null,
          sourceAccess: { accessibility: false, screen: false },
        };
      if (type === 'predictionPreferences')
        return { enabled: false, distinct: false, forgotten: false, epoch: 0 };
      if (type === 'appReady') return true;
      return actual.request(type as never, args as never);
    },
  };
});
vi.mock('@tauri-apps/api/event', () => ({ listen: async () => () => {} }));
vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({ label: 'main', onCloseRequested: async () => () => {} }),
}));

it('allows a capture to reach the manuscript through the narrow sidebar and persists the edit', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('__TAURI_INTERNALS__', {
    transformCallback: () => 1,
    unregisterCallback: () => {},
    invoke: async () => 1,
  });
  vi.stubGlobal('__TAURI_EVENT_PLUGIN_INTERNALS__', { unregisterListener: () => {} });
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(max-width: 760px)',
    addEventListener() {},
    removeEventListener() {},
  }));
  const rects = Object.getOwnPropertyDescriptor(Range.prototype, 'getClientRects');
  const rect = Object.getOwnPropertyDescriptor(Range.prototype, 'getBoundingClientRect');
  Object.defineProperty(Range.prototype, 'getClientRects', { configurable: true, value: () => [] });
  Object.defineProperty(Range.prototype, 'getBoundingClientRect', {
    configurable: true, value: () => new DOMRect(),
  });
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const data = new Map<string, string>();
  const transfer = {
    get types() { return [...data.keys()]; },
    setData(type: string, value: string) { data.set(type, value); },
    getData(type: string) { return data.get(type) ?? ''; },
    effectAllowed: 'uninitialized', dropEffect: 'none',
  };
  const drag = (type: string) => {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: 20, clientY: 20 });
    Object.defineProperty(event, 'dataTransfer', { value: transfer });
    return event;
  };
  try {
    const project = await request('create', { path: 'capture-drag-synthetique', name: 'Projet synthétique' });
    await act(async () => root.render(<ContextMenuProvider><App /></ContextMenuProvider>));
    await act(async () => vi.dynamicImportSettled());
    const editor = host.querySelector<HTMLElement>('.cm-editor')!;
    const view = EditorView.findFromDOM(editor)!;
    await act(async () => view.dispatch({ changes: { from: 0, insert: 'Début du texte.' } }));
    await act(async () => host.querySelector<HTMLButtonElement>('.edge-trigger[aria-controls="project-sidebar"]')!.click());
    const tab = [...host.querySelectorAll<HTMLButtonElement>('.binder-toolbar > button')]
      .find((button) => button.textContent?.trim() === 'Capture')!;
    await act(async () => tab.click());
    const row = host.querySelector<HTMLButtonElement>('.inbox-row > button')!;
    const manuscript = host.querySelector<HTMLElement>('.writing-layout')!;
    expect(manuscript.hasAttribute('inert')).toBe(true);
    await act(async () => row.dispatchEvent(drag('dragstart')));
    expect(manuscript.hasAttribute('inert')).toBe(false);
    expect(host.querySelector('.binder-scrim')?.getAttribute('data-capture-drag')).toBe('true');
    vi.spyOn(view, 'posAtCoords').mockReturnValue(3);
    await act(async () => {
      view.contentDOM.dispatchEvent(drag('dragover'));
      view.contentDOM.dispatchEvent(drag('drop'));
    });
    expect(view.state.doc.toString()).toBe('Début du texte.\nCapture glissée\nDeuxième ligne');
    expect(manuscript.hasAttribute('inert')).toBe(false);
    expect(host.querySelector('.binder-scrim')).toBeNull();
    await vi.waitFor(() => {
      const saved = JSON.parse(localStorage.getItem('ariane.preview.projects.v1')!);
      expect(saved[project.path].sections[0].text).toBe(view.state.doc.toString());
    });
    await act(async () => { undo(view); });
    expect(view.state.doc.toString()).toBe('Début du texte.');
  } finally {
    await act(async () => root.unmount());
    host.remove();
    localStorage.clear();
    if (rects) Object.defineProperty(Range.prototype, 'getClientRects', rects);
    else Reflect.deleteProperty(Range.prototype, 'getClientRects');
    if (rect) Object.defineProperty(Range.prototype, 'getBoundingClientRect', rect);
    else Reflect.deleteProperty(Range.prototype, 'getBoundingClientRect');
    vi.unstubAllGlobals();
  }
});
