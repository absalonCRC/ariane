// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import type { Project } from '../src/contracts/project';
import { useExport, type ExportJob } from '../src/export/useExport';
import { Export } from '../src/export/Export';

const io = vi.hoisted(() => ({ request: vi.fn(), choosePath: vi.fn() }));
vi.mock('../src/platform/client', () => ({ native: true, request: io.request }));
vi.mock('../src/app/choosePath', () => ({ choosePath: io.choosePath }));

const project: Project = {
  name: 'Les îles',
  path: '/synthetic',
  activeBranch: 'draft',
  settings: {},
  recovered: false,
  sections: [
    {
      id: 's',
      title: 'La traversée',
      kind: 'scene',
      position: 0,
      text: '🌊',
      revision: 1,
      parent: null,
      goal: 0,
      synopsis: '',
      status: '',
    },
  ],
};
function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (error: Error) => void;
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}
let cleanup: (() => Promise<void>) | undefined;
afterEach(async () => {
  await cleanup?.();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});
async function setup() {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const el = document.createElement('div'),
    root = createRoot(el);
  document.body.append(el);
  const ref = { current: project },
    flush = vi.fn().mockResolvedValue(undefined),
    close = vi.fn();
  const { show, close: hide } = HTMLDialogElement.prototype;
  HTMLDialogElement.prototype.show = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  let job!: ExportJob;
  function App({ generation, visible }: { generation: number; visible: boolean }) {
    job = useExport(ref, generation);
    return visible ? (
      <Export project={ref.current} job={job} active="s" flush={flush} onClose={close} />
    ) : null;
  }
  cleanup = async () => {
    await act(async () => root.unmount());
    el.remove();
    HTMLDialogElement.prototype.show = show;
    HTMLDialogElement.prototype.close = hide;
  };
  const render = async (generation = 1, visible = true) =>
    act(async () => root.render(<App generation={generation} visible={visible} />));
  const run = () => job.run(ref.current, 's', flush);
  await render();
  return { ref, run, flush, render, job: () => job, el };
}
it('serializes the flush, picker and writer, preserves scope on picker cancellation and retries failures', async () => {
  const { el, job, flush, run } = await setup();
  const save = deferred<void>(),
    picker = deferred<string | null>();
  flush.mockReturnValueOnce(save.promise);
  io.choosePath.mockReturnValueOnce(picker.promise);
  await act(async () => {
    job().setScope('section');
    job().setFormat('epub');
  });
  expect(el.querySelector('.export-summary')?.textContent).toContain('La traversée.epub');
  let first!: Promise<void>;
  await act(async () => {
    first = run();
    await run();
  });
  expect(flush).toHaveBeenCalledOnce();
  expect(job().phase).toBe('saving');
  expect(io.choosePath).not.toHaveBeenCalled();
  await act(async () => save.resolve());
  expect(job().phase).toBe('destination');
  await act(async () => {
    await run();
    job().reset();
  });
  expect(io.choosePath).toHaveBeenCalledOnce();
  expect(io.choosePath).toHaveBeenCalledWith(
    'export',
    expect.objectContaining({ format: 'epub', name: 'La traversée.epub' }),
  );
  await act(async () => {
    picker.resolve(null);
    await first;
  });
  expect(job().state).toBe('ready');
  expect(io.request).not.toHaveBeenCalled();
  expect(job().scope).toBe('section');
  flush.mockRejectedValueOnce(new Error('EXTERNAL:s'));
  await act(async () => run());
  expect(job().state).toBe('error');
  expect(el.querySelector('[role=alert]')?.textContent).toContain('Résolvez le conflit');
  expect(io.choosePath).toHaveBeenCalledOnce();
  await act(async () => job().reset());
  io.choosePath.mockResolvedValueOnce('/folder/My book.epub');
  io.request.mockResolvedValueOnce('/folder/My book.epub');
  await act(async () => run());
  expect(io.request).toHaveBeenCalledWith('export', {
    projectPath: '/synthetic',
    branch: 'draft',
    scope: 's',
    job: expect.any(String),
    path: '/folder/My book.epub',
    format: 'epub',
  });
  expect(el.querySelector('.export-result strong')?.textContent).toBe('My book.epub');
});
it('follows a background export and waits for its actual outcome when cancelling', async () => {
  const { el, job, run, render } = await setup();
  const writing = deferred<string>(),
    cancel = deferred<boolean>();
  io.choosePath.mockResolvedValue('/file.pdf');
  io.request
    .mockReturnValueOnce(writing.promise)
    .mockRejectedValueOnce(new Error('Échec'))
    .mockReturnValueOnce(cancel.promise);
  let work!: Promise<void>;
  await act(async () => {
    work = run();
  });
  const id = io.request.mock.calls[0][1].job;
  await render(1, false);
  expect(job().phase).toBe('writing');
  await render();
  await act(async () => job().cancel());
  expect(io.request).toHaveBeenLastCalledWith('cancelExport', { job: id });
  expect(el.querySelector('[role=alert]')?.textContent).toContain('Échec');
  await act(async () => {
    void job().cancel();
    await job().cancel();
  });
  expect(job().phase).toBe('cancelling');
  expect(io.request).toHaveBeenCalledTimes(3);
  await act(async () => cancel.resolve(true));
  expect(job().state).toBe('working');
  await act(async () => {
    writing.reject(new Error('Export annulé.'));
    await work;
  });
  expect(job().state).toBe('ready');
  expect(el.textContent).toContain('Export annulé.');
  expect(el.querySelector('[role=alert]')).toBeNull();
});
it('discards late destinations and completion after project or branch changes', async () => {
  const { ref, render, job, run } = await setup();
  const picker = deferred<string>();
  io.choosePath.mockReturnValueOnce(picker.promise);
  let work!: Promise<void>;
  await act(async () => {
    work = run();
  });
  ref.current = { ...project, path: '/other' };
  await render(2);
  await act(async () => {
    picker.resolve('/old.pdf');
    await work;
  });
  expect(job().state).toBe('ready');
  expect(io.request).not.toHaveBeenCalled();
  const writing = deferred<string>();
  io.choosePath.mockResolvedValueOnce('/new.pdf');
  io.request.mockReturnValueOnce(writing.promise);
  await act(async () => {
    work = run();
  });
  ref.current = { ...ref.current, activeBranch: 'alternative' };
  await render(3);
  await act(async () => {
    writing.resolve('/new.pdf');
    await work;
  });
  expect(job().state).toBe('ready');
  expect(job().result).toBe('');
});
it('keeps the successful destination when a cancellation response arrives after the write', async () => {
  const { job, run } = await setup();
  const writing = deferred<string>(),
    cancel = deferred<boolean>();
  io.choosePath.mockResolvedValueOnce('/done.pdf');
  io.request.mockReturnValueOnce(writing.promise).mockReturnValueOnce(cancel.promise);
  let work!: Promise<void>, pending!: Promise<void>;
  await act(async () => {
    work = run();
  });
  await act(async () => {
    pending = job().cancel();
  });
  await act(async () => {
    writing.resolve('/done.pdf');
    await work;
  });
  await act(async () => {
    cancel.reject(new Error('Trop tard'));
    await pending;
  });
  expect(job().state).toBe('done');
  expect(job().result).toBe('/done.pdf');
  expect(job().cancelError).toBeUndefined();
});
