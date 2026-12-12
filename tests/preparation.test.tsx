// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { request } from '../src/platform/client';
import { Preparation } from '../src/project/Preparation';

it('retries the failed private note without losing the draft or repeating earlier saves', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  HTMLDialogElement.prototype.show = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  const p = await request('create', { path: 'browser:notes', name: 'Carnet', vaultPath: null });
  const section = p.sections[0];
  const target = { projectPath: p.path, section: section.id };
  for (const name of ['Toulouse', 'Albi', 'Auch']) {
    await request('createVaultEntity', { kind: 'lieu', name, description: name });
    const [payload] = await request('search', { query: name });
    await request('associate', { ...target, id: payload.id, payload, ifAbsent: true });
  }
  const host = document.createElement('div'),
    root = createRoot(host);
  const close = vi.fn(),
    activity = vi.fn(),
    save = vi.fn();
  const write = Storage.prototype.setItem;
  const writes = vi.spyOn(Storage.prototype, 'setItem');
  try {
    await act(async () =>
      root.render(
        <Preparation
          projectPath={p.path}
          section={section}
          onClose={close}
          onSave={save}
          onNoteActivity={activity}
        />,
      ),
    );
    const fields = host.querySelectorAll('textarea');
    const change = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
    for (const [index, text] of ['Synopsis', 'Registre', 'Plan'].entries()) {
      await act(async () => {
        change.call(fields[index], text);
        fields[index].dispatchEvent(new Event('input', { bubbles: true }));
      });
    }
    const submit = () =>
      act(async () => {
        host
          .querySelector('form')!
          .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      });
    writes.mockImplementationOnce(write).mockImplementationOnce(() => {
      throw Error('Disque plein');
    });
    await submit();
    expect(close).not.toHaveBeenCalled();
    expect(host.querySelector('[role=alert]')?.textContent).toContain('Disque plein');
    expect(fields[2].value).toBe('Plan');
    expect(activity).toHaveBeenCalledTimes(1);
    await submit();
    expect(close).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(writes).toHaveBeenCalledTimes(3);
    expect(activity.mock.calls.map(([e]) => [e.kind, e.title])).toEqual([
      ['updated', 'Toulouse'],
      ['updated', 'Albi'],
    ]);
    expect((await request('links', target)).map((s) => s.text)).toEqual([
      'Registre',
      'Plan',
      'Auch',
    ]);
  } finally {
    writes.mockRestore();
    await act(async () => root.unmount());
    localStorage.clear();
  }
});
