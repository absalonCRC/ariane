// @vitest-environment jsdom
import { act, createRef } from 'react';
import { createRoot } from 'react-dom/client';
import { EditorView } from '@codemirror/view';
import { redo, undo } from '@codemirror/commands';
import { expect, it, vi } from 'vitest';
import { ContextMenuProvider } from '../src/components/ContextMenu';
import { WorkspaceScreenHost } from '../src/components/WorkspaceScreen';
import { Inbox } from '../src/capture/Inbox';
import { Editor } from '../src/editor/Editor';
import type { EditorHandle } from '../src/editor/types';
import { defaultSettings } from '../src/contracts/settings';
import type { InboxCapture } from '../src/contracts/inbox';
import type { Project, Section } from '../src/contracts/project';

const runtime = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('../src/platform/client', () => ({ native: true, request: runtime.request }));
vi.mock('@tauri-apps/api/event', () => ({ listen: async () => () => {} }));
vi.mock('../src/capture/CapturePreferences', () => ({ CapturePreferences: () => null }));
vi.mock('../src/app/commands/ShortcutSettings', () => ({ ShortcutSettings: () => null }));

it('copies a capture onto a new line in the targeted scene and supports undo and redo', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  const rects = Object.getOwnPropertyDescriptor(Range.prototype, 'getClientRects');
  const rect = Object.getOwnPropertyDescriptor(Range.prototype, 'getBoundingClientRect');
  Object.defineProperty(Range.prototype, 'getClientRects', { configurable: true, value: () => [] });
  Object.defineProperty(Range.prototype, 'getBoundingClientRect', {
    configurable: true, value: () => new DOMRect(),
  });
  const capture: InboxCapture = {
    id: 'capture-synthetique', revision: 1, text: 'Été 🌿\nUne idée',
    createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z',
    status: 'ready', selection: { anchor: 0, head: 0 }, destination: null,
  };
  const section = (id: string, text: string, position: number): Section => ({
    id, text, position, parent: null, kind: 'scene', title: id, revision: 0,
    synopsis: '', status: '', goal: 0,
  });
  const sections = [section('Première', 'Une phrase 💡.\nFin.', 0), section('Deuxième', 'Seconde scène.', 1)];
  const project: Project = { path: '/synthetique', name: 'Synthétique', sections, settings: {}, recovered: false };
  runtime.request.mockImplementation(async (type) => {
    if (type === 'inboxList') return { items: [capture], more: false };
    if (type === 'projects') return [];
    if (type === 'predictionPreferences') return { enabled: false, distinct: false, forgotten: false, epoch: 0 };
    throw Error('Commande inattendue ' + type);
  });
  const host = document.createElement('div');
  const sidebar = document.createElement('aside');
  const page = document.createElement('main');
  const container = document.createElement('div');
  host.append(sidebar, page, container);
  document.body.append(host);
  const root = createRoot(container);
  const editorRef = createRef<EditorHandle>();
  const changes = vi.fn(), selected = vi.fn(), dragState = vi.fn(), dropped = vi.fn();
  const data = new Map<string, string>();
  const transfer = {
    get types() { return [...data.keys()]; },
    setData(type: string, value: string) { data.set(type, value); },
    getData(type: string) { return data.get(type) ?? ''; },
    effectAllowed: 'uninitialized', dropEffect: 'none',
  };
  const event = (type: string) => {
    const value = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: 20, clientY: 20 });
    Object.defineProperty(value, 'dataTransfer', { value: transfer });
    return value;
  };
  const render = (readOnly = false, editorPath = project.path) => (
    <ContextMenuProvider>
      <WorkspaceScreenHost value={{ target: page, returnFocus: { current: null }, onBusy: () => {} }}>
        <Inbox project={project} branches={null} onBranch={async () => {}} selectedId={null}
          onSelection={selected} listTarget={sidebar} onClose={() => {}} onOpenProject={async () => {}}
          onCreate={() => {}} onBeforeTransfer={async () => {}} onImported={async () => {}}
          onTransferred={async () => {}} onError={(error) => { throw error; }} onNotice={() => {}}
          canInsert onCaptureDrag={dragState} onInsertCapture={(text) => editorRef.current?.insertCapture(text)} />
      </WorkspaceScreenHost>
      <Editor ref={editorRef} sections={sections} projectPath={editorPath} generation={0}
        settings={defaultSettings} readOnly={readOnly} onChange={changes}
        onVisible={() => {}} onWords={() => {}} onCharacters={() => {}}
        onCursor={() => {}} onTyping={() => {}} onCaptureDrop={dropped} />
    </ContextMenuProvider>
  );
  try {
    await act(async () => root.render(render()));
    const row = sidebar.querySelector<HTMLButtonElement>('.inbox-list button')!;
    expect(row.draggable).toBe(true);
    const editor = host.querySelector<HTMLElement>('.cm-editor')!;
    const view = EditorView.findFromDOM(editor)!;
    vi.spyOn(view, 'posAtCoords').mockReturnValue(3);
    changes.mockClear();
    await act(async () => row.dispatchEvent(event('dragstart')));
    const over = event('dragover');
    await act(async () => view.contentDOM.dispatchEvent(over));
    expect(over.defaultPrevented).toBe(true);
    expect(transfer.dropEffect).toBe('copy');
    vi.spyOn(view, 'posAtCoords').mockReturnValueOnce(null);
    await act(async () => view.contentDOM.dispatchEvent(event('drop')));
    expect(view.state.doc.toString()).toBe('Une phrase 💡.\nFin.\n\nSeconde scène.');
    await act(async () => view.contentDOM.dispatchEvent(event('drop')));
    expect(view.state.doc.toString()).toBe('Une phrase 💡.\nÉté 🌿\nUne idée\nFin.\n\nSeconde scène.');
    expect(changes.mock.calls.at(-1)?.[0].get('Première')).toContain('Été 🌿\nUne idée');
    expect(changes.mock.calls.at(-1)?.[0].has('Deuxième')).toBe(false);
    expect(selected).not.toHaveBeenCalled();
    expect(dropped).toHaveBeenCalledOnce();
    await act(async () => { undo(view); });
    expect(view.state.doc.toString()).toBe('Une phrase 💡.\nFin.\n\nSeconde scène.');
    await act(async () => { redo(view); });
    expect(view.state.doc.toString()).toContain('Été 🌿\nUne idée');
    await act(async () => row.dispatchEvent(event('dragend')));
    expect(dragState.mock.calls.map(([active]) => active)).toEqual([true, false]);
    await act(async () => view.dispatch({
      selection: { anchor: view.state.doc.toString().indexOf('Seconde') + 3 },
    }));
    const insert = sidebar.querySelector<HTMLButtonElement>('.inbox-insert')!;
    expect(insert.getAttribute('aria-label')).toContain('Été 🌿');
    await act(async () => insert.click());
    expect(view.state.doc.toString()).toContain('Seconde scène.\nÉté 🌿\nUne idée');
    expect(changes.mock.calls.at(-1)?.[0].get('Deuxième')).toContain('Été 🌿\nUne idée');
    await act(async () => { undo(view); });
    expect(view.state.doc.toString()).not.toContain('Seconde scène.\nÉté 🌿');
    await act(async () => root.render(render(true)));
    const previous = view.state.doc.toString();
    await act(async () => view.contentDOM.dispatchEvent(event('drop')));
    expect(view.state.doc.toString()).toBe(previous);
    await act(async () => root.render(render(false, '/autre-projet')));
    const otherView = EditorView.findFromDOM(host.querySelector<HTMLElement>('.cm-editor')!)!;
    vi.spyOn(otherView, 'posAtCoords').mockReturnValue(3);
    const otherText = otherView.state.doc.toString();
    await act(async () => otherView.contentDOM.dispatchEvent(event('drop')));
    expect(otherView.state.doc.toString()).toBe(otherText);
    expect(dropped).toHaveBeenCalledOnce();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    if (rects) Object.defineProperty(Range.prototype, 'getClientRects', rects);
    else Reflect.deleteProperty(Range.prototype, 'getClientRects');
    if (rect) Object.defineProperty(Range.prototype, 'getBoundingClientRect', rect);
    else Reflect.deleteProperty(Range.prototype, 'getBoundingClientRect');
    vi.unstubAllGlobals();
  }
});
