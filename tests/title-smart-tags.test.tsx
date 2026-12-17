// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { DocumentTitle } from '../src/components/DocumentTitle';
import { ContextMenuProvider } from '../src/components/ContextMenu';
import type { TitleTagInput } from '../src/tags/useTitleTagInput';
const tag = { id: 'h', name: 'histoire', category: '', color: '#54826b' };
const roots: ReturnType<typeof createRoot>[] = [];
afterEach(async () => {
  for (const root of roots.splice(0)) await act(async () => root.unmount());
  document.body.replaceChildren();
});
async function setup(create = vi.fn(async () => tag)) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  const commit = vi.fn(async () => {}),
    assign = vi.fn(async () => {}),
    fail = vi.fn(),
    open = vi.fn();
  let flush: () => Promise<void> = async () => {};
  const options: TitleTagInput = {
    tags: [tag],
    create,
    assign,
    open,
    onError: fail,
    registerFlusher: (fn) => {
      flush = fn;
      return () => {};
    },
  };
  const renderTags = (tags: TitleTagInput['tags']) =>
    act(async () =>
      root.render(
        <ContextMenuProvider>
          <DocumentTitle
            title="Le rendez-vous"
            readOnly={false}
            onCommit={commit}
            tagInput={{ ...options, tags }}
          />
        </ContextMenuProvider>,
      ),
    );
  await renderTags(options.tags);
  const input = host.querySelector<HTMLTextAreaElement>(
    'textarea[aria-label="Titre de la section"]',
  )!;
  const type = async (text: string, caret = text.length) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(
        input,
        text,
      );
      input.setSelectionRange(caret, caret);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  return {
    host,
    input,
    type,
    commit,
    assign,
    fail,
    create,
    open,
    renderTags,
    flush: () => flush(),
  };
}
it('colors the thread in page tag order and restores the theme accent after removal', async () => {
  const { host, renderTags, input } = await setup();
  const row = host.querySelector<HTMLElement>('.document-title-row')!;
  const stroke = row.querySelector('.title-thread path')!;
  expect(stroke.getAttribute('pathLength')).toBe('1');
  expect(row.querySelector('.title-thread')?.getAttribute('aria-hidden')).toBe('true');
  const thread = () => row.style.getPropertyValue('--title-thread');
  expect(thread()).toBe(tag.color);
  input.focus();
  const place = { ...tag, id: 'p', name: 'lieu', color: '#4781b0' };
  const character = { ...tag, id: 'm', name: 'Mara', color: '#cc8364' };
  await renderTags([place, tag, character]);
  expect(thread()).toBe('linear-gradient(to right, #4781b0, #54826b, #cc8364)');
  await renderTags([{ ...tag, color: '#b56540' }]);
  expect(thread()).toBe('#b56540');
  await renderTags([]);
  expect(thread()).toBe('');
  expect(row.querySelector('.title-thread path')).toBe(stroke);
  expect(document.activeElement).toBe(input);
});
it('does not consume an existing title word when typing a tag before it', async () => {
  const h = await setup();
  h.input.focus();
  await h.type('#Le rendez-vous', 1);
  await h.type('#histoireLe rendez-vous', 9);
  expect(h.create).not.toHaveBeenCalled();
  await h.type('#histoire Le rendez-vous', 10);
  expect(h.create).toHaveBeenCalledWith('histoire');
  expect(h.input.value).toBe('Le rendez-vous');
});
it('creates a title tag automatically and keeps newer typing while creation completes', async () => {
  let finish!: (value: typeof tag) => void;
  const h = await setup(
    vi.fn(
      () =>
        new Promise<typeof tag>((resolve) => {
          finish = resolve;
        }),
    ),
  );
  await h.type('Le rendez-vous #histoire ');
  await h.type('Le rendez-vous #histoire demain');
  await act(async () => finish(tag));
  expect(h.create).toHaveBeenCalledWith('histoire');
  expect(h.assign).toHaveBeenCalledWith('h');
  expect(h.input.value).toBe('Le rendez-vous demain');
  expect(h.commit).toHaveBeenLastCalledWith('Le rendez-vous demain');
  await act(async () => h.host.querySelector<HTMLButtonElement>('.smart-tag-label')!.click());
  expect(h.open).toHaveBeenCalledWith('h');
});
it('does not assign a token deleted while its definition is being created', async () => {
  let finish!: (value: typeof tag) => void;
  const h = await setup(
    vi.fn(
      () =>
        new Promise<typeof tag>((resolve) => {
          finish = resolve;
        }),
    ),
  );
  await h.type('Le rendez-vous #histoire ');
  await h.type('Le rendez-vous corrigé');
  await act(async () => finish(tag));
  expect(h.assign).not.toHaveBeenCalled();
  expect(h.input.value).toBe('Le rendez-vous corrigé');
});
it('flushes an unfinished title tag for transitions and keeps literal title text on failure', async () => {
  const h = await setup();
  await h.type('Le rendez-vous demain #histoire');
  expect(h.create).not.toHaveBeenCalled();
  await act(async () => h.flush());
  expect(h.input.value).toBe('Le rendez-vous demain ');
  expect(h.commit).toHaveBeenLastCalledWith('Le rendez-vous demain');
  h.create.mockRejectedValueOnce(new Error('Indisponible'));
  await h.type('Le rendez-vous #autre ');
  expect(h.input.value).toBe('Le rendez-vous #autre ');
  expect(h.fail).toHaveBeenCalled();
});

it('keeps wrapped titles on one logical line and lets the IME handle Enter before committing', async () => {
  const h = await setup();
  const enter = (isComposing: boolean) =>
    h.input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, isComposing }),
    );
  h.input.focus();
  await h.type('À la porte du phare, \nle vent se lève');
  expect(h.input.value).toBe('À la porte du phare, le vent se lève');
  await act(async () => {
    expect(enter(true)).toBe(true);
  });
  expect(document.activeElement).toBe(h.input);
  expect(h.commit).not.toHaveBeenCalled();
  await act(async () => {
    expect(enter(false)).toBe(false);
  });
  expect(document.activeElement).not.toBe(h.input);
  expect(h.commit).toHaveBeenCalledOnce();
  expect(h.commit).toHaveBeenCalledWith('À la porte du phare, le vent se lève');
});
