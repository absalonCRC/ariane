// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { useWorkspaceCommands } from '../src/app/commands/useWorkspaceCommands';

const events = vi.hoisted(() => ({ callback: (_event: { payload: string }) => {}, stop: vi.fn() }));
vi.mock('../src/platform/client', () => ({ native: true }));
vi.mock('@tauri-apps/api/event', () => ({
  listen: async (_event: string, callback: typeof events.callback) => {
    events.callback = callback;
    return events.stop;
  },
}));

it('garde la navigation native et sa sauvegarde distinctes des actions de palette', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const openSurface = vi.fn(),
    setSurface = vi.fn(),
    flush = vi.fn(async () => {}),
    checkpoint = vi.fn(async () => {}),
    setNewProject = vi.fn();
  const context = {
    p: { path: 'fixture' },
    doc: { settings: {}, ref: { current: { path: 'fixture' } }, flush, checkpoint },
    libraryLock: { current: false },
    libraryBusy: false,
    projectSwitch: { current: null },
    newProject: false,
    openSurface,
    setSurface,
    setNewProject,
    fail: vi.fn(),
    editor: { current: null },
  } as unknown as Parameters<typeof useWorkspaceCommands>[0];
  let commands: ReturnType<typeof useWorkspaceCommands> = [];
  function Harness() {
    commands = useWorkspaceCommands(context);
    return null;
  }
  const root = createRoot(document.createElement('div'));
  try {
    await act(async () => {
      root.render(<Harness />);
    });
    for (const id of ['import', 'export', 'history', 'preferences', 'sources']) {
      await act(async () => events.callback({ payload: id }));
      expect(openSurface).toHaveBeenLastCalledWith(id);
    }
    expect(setSurface).not.toHaveBeenCalled();
    await act(async () => events.callback({ payload: 'new-project' }));
    expect(flush).toHaveBeenCalledOnce();
    expect(checkpoint).not.toHaveBeenCalled();
    expect(setNewProject).toHaveBeenCalledWith(true);
    await act(async () => {
      commands.find((command) => command.id === 'new-project')!.action();
    });
    expect(checkpoint).toHaveBeenCalledOnce();
    expect(setNewProject).toHaveBeenCalledTimes(2);
    let finish!: () => void;
    flush.mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve; }));
    await act(async () => events.callback({ payload: 'new-project' }));
    context.doc.ref.current = null;
    await act(async () => finish());
    expect(setNewProject).toHaveBeenCalledTimes(2);
    context.libraryLock.current = true;
    openSurface.mockClear();
    await act(async () => events.callback({ payload: 'history' }));
    expect(openSurface).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
  }
  expect(events.stop).toHaveBeenCalledOnce();
});

it('captures native search before CodeMirror and ignores its duplicate menu event', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const search = vi.fn();
  const context = {
    p: { path: 'synthetic' },
    doc: { settings: {}, flush: vi.fn(async () => {}), checkpoint: vi.fn(async () => {}) },
    toggleFocus: vi.fn(),
    setSearch: search,
    setPalette: vi.fn(),
    libraryLock: { current: false },
    libraryBusy: false,
    projectSwitch: { current: null },
    newProject: false,
    fail: vi.fn(),
    editor: { current: { selection: () => '' } },
  } as unknown as Parameters<typeof useWorkspaceCommands>[0];
  function Harness() {
    useWorkspaceCommands(context);
    return null;
  }
  const root = createRoot(document.createElement('div'));
  await act(async () => root.render(<Harness />));
  const key = new KeyboardEvent('keydown', {
    key: 'f',
    metaKey: true,
    bubbles: true,
    cancelable: true,
  });
  await act(async () => window.dispatchEvent(key));
  expect(key.defaultPrevented).toBe(true);
  expect(search).toHaveBeenCalledTimes(1);
  await act(async () => events.callback({ payload: 'search' }));
  expect(search).toHaveBeenCalledTimes(1);
  await act(async () => root.unmount());
});

it('applies only the last navigation to the opened project, including interleaved macOS menu events', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const projectSwitch: Parameters<typeof useWorkspaceCommands>[0]['projectSwitch'] = {
    current: { path: 'destination', navigation: null },
  };
  const setPalette = vi.fn(), setSurface = vi.fn(), flush = vi.fn();
  const context = {
    p: { path: 'origin' }, doc: { settings: {}, flush }, setPalette, setSurface,
    projectSwitch, libraryBusy: true, libraryLock: { current: true }, newProject: false,
    editor: { current: null }, fail: vi.fn(),
  } as unknown as Parameters<typeof useWorkspaceCommands>[0];
  const root = createRoot(document.createElement('div'));
  const dialog = document.createElement('dialog');
  document.body.append(dialog);
  dialog.open = true;
  const press = (key: string) => window.dispatchEvent(new KeyboardEvent('keydown', {
    key, metaKey: true, bubbles: true, cancelable: true,
  }));
  function Harness() {
    useWorkspaceCommands(context);
    return null;
  }
  try {
    await act(async () => root.render(<Harness />));
    await act(async () => {
      press('o');
      press('k');
      events.callback({ payload: 'open-project' });
      press('s');
    });
    expect(projectSwitch.current?.navigation).toBe('commands');
    expect(setPalette).not.toHaveBeenCalled();
    expect(flush).not.toHaveBeenCalled();
    context.p = { ...context.p!, path: 'destination' };
    context.libraryBusy = context.libraryLock.current = false;
    dialog.setAttribute('inert', '');
    await act(async () => root.render(<Harness />));
    await act(async () => events.callback({ payload: 'commands' }));
    await act(async () => events.callback({ payload: 'save' }));
    expect(flush).not.toHaveBeenCalled();
    expect(setPalette).toHaveBeenCalledExactlyOnceWith('commands');
    expect(projectSwitch.current).toBeNull();
    await act(async () => { press('o'); });
    expect(setSurface).toHaveBeenCalledExactlyOnceWith('projects');
    dialog.removeAttribute('inert');
    await act(async () => { press('k'); });
    expect(setPalette).toHaveBeenCalledTimes(1);
  } finally {
    dialog.remove();
    await act(async () => root.unmount());
  }
});

it('returns a completed binder switch to its visible control without taking focus from a later action', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const context = {
    p: { path: 'old' }, doc: { settings: {} },
    projectSwitch: { current: null }, libraryBusy: true, libraryLock: { current: true },
    editor: { current: null }, newProject: false, setPalette: vi.fn(),
  } as unknown as Parameters<typeof useWorkspaceCommands>[0];
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  function Harness({ collapsed = false }: { collapsed?: boolean }) {
    useWorkspaceCommands(context);
    return (
      <>
        <input aria-label="Recherche" />
        {collapsed && <button className="edge-trigger" aria-controls="project-sidebar" />}
        <aside id="project-sidebar" inert={collapsed}>
          <button className="library-project-title" />
        </aside>
      </>
    );
  }
  async function change(path: string, collapsed: boolean, navigation: 'commands' | null = null) {
    context.projectSwitch.current = { path, navigation, fromBinder: true };
    context.libraryBusy = context.libraryLock.current = true;
    await act(async () => root.render(<Harness collapsed={collapsed} />));
    expect(context.projectSwitch.current?.path).toBe(path);
    context.p = { ...context.p!, path };
    context.libraryBusy = context.libraryLock.current = false;
    await act(async () => root.render(<Harness collapsed={collapsed} />));
    expect(context.projectSwitch.current).toBeNull();
  }
  try {
    await change('new', false);
    expect(document.activeElement).toBe(host.querySelector('.library-project-title'));
    (document.activeElement as HTMLElement).blur();
    await change('narrow', true);
    expect(document.activeElement).toBe(host.querySelector('.edge-trigger'));
    const field = host.querySelector('input')!;
    field.focus();
    await change('search', false);
    expect(document.activeElement).toBe(field);
    field.blur();
    await change('with-command', false, 'commands');
    expect(context.setPalette).toHaveBeenCalledWith('commands');
    expect(document.activeElement).toBe(document.body);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
