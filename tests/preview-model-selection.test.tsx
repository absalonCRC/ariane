// @vitest-environment jsdom
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Preferences } from '../src/app/Preferences';
import { Welcome } from '../src/app/Welcome';
import { RuntimeModelsProvider } from '../src/app/runtimeModels';
import { WorkspaceScreenHost } from '../src/components/WorkspaceScreen';
import { defaultSettings } from '../src/contracts/settings';
import * as platform from '../src/platform/client';

let host: HTMLDivElement;
let pageTarget: HTMLElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  localStorage.clear();
  host = document.createElement('div');
  pageTarget = document.createElement('main');
  document.body.append(host, pageTarget);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  pageTarget.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const render = (page: ReactNode) =>
  act(async () => root.render(<RuntimeModelsProvider>{page}</RuntimeModelsProvider>));

it('draws the welcome mark once and keeps the entry points immediately usable', async () => {
  await render(<Welcome onOpen={vi.fn()} onOpenExisting={vi.fn()} onError={vi.fn()} />);
  const signature = () => host.querySelector('.welcome-signature')!;
  expect(signature().closest('[data-returned]')).toBeNull();
  const strokes = signature().querySelectorAll('path[pathLength="1"]');
  expect(strokes).toHaveLength(4);
  expect(strokes[0].closest('.thread-in')).not.toBeNull();
  expect(strokes[1].classList.contains('ink-stem')).toBe(true);
  expect(strokes[2].classList.contains('ink-bowl')).toBe(true);
  expect(strokes[3].closest('.thread-out')).not.toBeNull();
  expect(signature().querySelectorAll('[role="img"][aria-label="ariane"]')).toHaveLength(1);
  const primary = host.querySelector<HTMLButtonElement>('.welcome-actions .primary')!;
  expect(primary.disabled).toBe(false);
  await act(async () => primary.click());
  expect(host.querySelector('.welcome-signature')).toBeNull();
  await act(async () => host.querySelector<HTMLButtonElement>('.workspace-return')!.click());
  await act(async () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
  expect(signature().closest('[data-returned]')).not.toBeNull();
  expect(document.activeElement).toBe(host.querySelector('.welcome-actions .primary'));
});

it('keeps the name when returning through the home screen and restores focus on re-entry', async () => {
  await render(<Welcome onOpen={vi.fn()} onOpenExisting={vi.fn()} onError={vi.fn()} />);
  expect(host.querySelector('.project-setup')).toBeNull();
  await act(async () => host.querySelector<HTMLButtonElement>('.welcome-actions .primary')!.click());
  const name = () => host.querySelector<HTMLInputElement>('.setup-name input')!;
  expect(name()).toBeInstanceOf(HTMLInputElement);
  expect(document.activeElement).toBe(name());
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(name(), 'Le port');
    name().dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(host.querySelector('.setup-masthead .project-cover')?.getAttribute('data-initial')).toBe('L');
  const summary = host.querySelector<HTMLElement>('.setup-options summary')!;
  await act(async () => summary.click());
  expect(summary.getAttribute('aria-expanded')).toBe('true');
  const title = host.querySelector<HTMLInputElement>('.setup-options input')!;
  await act(async () => {
    title.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(title, 'Le fanal');
    title.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const escape = (el: HTMLElement) => act(async () => {
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  });
  await escape(title);
  expect(summary.getAttribute('aria-expanded')).toBe('false');
  expect(document.activeElement).toBe(summary);
  await escape(summary);
  await act(async () => host.querySelector<HTMLButtonElement>('.welcome-actions .primary')!.click());
  expect(host.querySelector<HTMLInputElement>('.setup-options input')!.value).toBe('Le fanal');
  expect(name().value).toBe('Le port');
  expect(document.activeElement).toBe(name());
  expect(host.querySelector<HTMLDetailsElement>('.setup-models')!.open).toBe(false);
});

it('keeps the form and the current project if saving before creation fails', async () => {
  const request = vi.spyOn(platform, 'request');
  const onOpen = vi.fn(), onError = vi.fn(), onReturn = vi.fn();
  let reject!: (error: Error) => void;
  const beforeOpen = vi.fn(() => new Promise<void>((_, fail) => { reject = fail; }));
  await render(
    <Welcome currentPath="browser:active" onReturn={onReturn} beforeOpen={beforeOpen}
      onOpen={onOpen} onOpenExisting={vi.fn()} onError={onError} />,
  );
  const start = host.querySelector<HTMLButtonElement>('.welcome-actions .primary')!;
  expect(document.activeElement).toBe(start);
  expect(host.querySelector('.project-setup')).toBeNull();
  await act(async () => start.click());
  const name = host.querySelector<HTMLInputElement>('.setup-name input')!;
  const back = host.querySelector<HTMLButtonElement>('.return-project')!;
  expect(document.activeElement).toBe(name);
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(name, 'Le port');
    name.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const submit = () => act(async () => {
    name.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await submit();
  expect(name.readOnly).toBe(true);
  expect(back.disabled).toBe(true);
  await act(async () => back.click());
  expect(onReturn).not.toHaveBeenCalled();
  await submit();
  expect(beforeOpen).toHaveBeenCalledOnce();
  const error = new Error('Sauvegarde interrompue');
  await act(async () => reject(error));
  expect(onError).toHaveBeenCalledWith(error);
  expect(request).not.toHaveBeenCalled();
  expect(onOpen).not.toHaveBeenCalled();
  expect(name.value).toBe('Le port');
  expect(name.readOnly).toBe(false);
  expect(back.disabled).toBe(false);
  expect(document.activeElement).toBe(name);
});

it('returns from the welcome catalogue without opening the active project twice', async () => {
  const onReturn = vi.fn(), open = vi.fn();
  await platform.request('create', { path: 'browser:active', name: 'SYNTHÉTIQUE' });
  await render(
    <Welcome currentPath="browser:active" onReturn={onReturn}
      onOpen={vi.fn()} onOpenExisting={open} onError={vi.fn()} />,
  );
  await act(async () => host.querySelector<HTMLButtonElement>('.welcome-actions button:last-child')!.click());
  const current = host.querySelector<HTMLButtonElement>('.catalog-open[aria-current="page"]')!;
  expect(current.textContent).toContain('SYNTHÉTIQUE');
  await act(async () => current.click());
  expect(onReturn).toHaveBeenCalledOnce();
  expect(open).not.toHaveBeenCalled();
});

it('clears the project filter before leaving the catalogue and restores its trigger', async () => {
  await render(<Welcome onOpen={vi.fn()} onOpenExisting={vi.fn()} onError={vi.fn()} />);
  const open = () => host.querySelector<HTMLButtonElement>('.welcome-actions button:last-child')!;
  await act(async () => open().click());
  const filter = host.querySelector<HTMLInputElement>('.catalog-filter input')!;
  const search = () => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(filter, 'Phare');
    filter.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const escape = (isComposing = false) => act(async () => {
    filter.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Escape', bubbles: true, cancelable: true, isComposing,
    }));
  });
  await search();
  await escape(true);
  expect(filter.value).toBe('Phare');
  await escape();
  expect(filter.value).toBe('');
  expect(document.activeElement).toBe(filter);
  await search();
  await act(async () => host.querySelector<HTMLButtonElement>('.catalog-clear')!.click());
  expect(filter.value).toBe('');
  expect(document.activeElement).toBe(filter);
  await escape();
  await act(async () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
  expect(host.querySelector('.welcome-projects')).toBeNull();
  expect(open()).toBe(document.activeElement);
});

it('shows which optional models are available on Mac when starting a first project in the browser', async () => {
  const request = vi.spyOn(platform, 'request');
  await render(<Welcome onOpen={vi.fn()} onOpenExisting={vi.fn()} onError={vi.fn()} />);
  await act(async () => host.querySelector<HTMLButtonElement>('.welcome-actions .primary')!.click());

  const disclosure = host.querySelector<HTMLDetailsElement>('.setup-models');
  expect(disclosure?.open).toBe(false);
  await act(async () => disclosure!.querySelector('summary')!.click());
  expect(disclosure?.open).toBe(true);
  expect(disclosure?.textContent).toContain('application macOS');
  expect(disclosure?.textContent).toContain('Parakeet');
  expect(disclosure?.textContent).toContain('LanguageTool');
  expect(disclosure?.querySelector('.model-demo')).toBeNull();
  expect(disclosure?.querySelector('.model-action')).toBeNull();
  expect(request).not.toHaveBeenCalled();
});

it('offers the same model catalogue in browser settings without sending an install request', async () => {
  const request = vi.spyOn(platform, 'request');
  await render(
    <WorkspaceScreenHost value={{ target: pageTarget, returnFocus: { current: null }, onBusy: vi.fn() }}>
      <Preferences
        value={defaultSettings}
        onChange={vi.fn()}
        onClose={vi.fn()}
        theme="light"
        onTheme={vi.fn()}
        project={{
          path: 'browser:recette-modeles',
          name: 'Synthétique',
          sections: [],
          settings: {},
          recovered: false,
        }}
        sources={null}
        onExport={vi.fn()}
        onHistory={vi.fn()}
        onError={vi.fn()}
      />
    </WorkspaceScreenHost>,
  );
  const models = [...pageTarget.querySelectorAll<HTMLButtonElement>('.settings-workspace > nav button')]
    .find((button) => button.textContent === 'Modèles locaux');
  expect(models).toBeTruthy();
  await act(async () => models!.click());

  const catalogue = pageTarget.querySelector('.model-library')!;
  const language = catalogue.querySelector('select')!;
  await act(async () => {
    language.value = 'es';
    language.dispatchEvent(new Event('change', { bubbles: true }));
  });
  expect(catalogue.textContent).toContain('application macOS');
  expect(catalogue.textContent).toContain('Lola');
  expect(catalogue.textContent).toContain('257 Mo');
  expect(catalogue.querySelector('.model-action')).toBeNull();
  expect(request).not.toHaveBeenCalled();
});

it('restores a useful destination when WebKit returns to the settings page after a comparison', async () => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
  const update = (conflicts: string[]) =>
    render(
      <WorkspaceScreenHost
        value={{ target: pageTarget, returnFocus: { current: null }, onBusy: vi.fn() }}
      >
        <Preferences
          value={defaultSettings}
          onChange={vi.fn()}
          onClose={vi.fn()}
          theme="light"
          onTheme={vi.fn()}
          project={{
            path: 'browser:recette-conflit',
            name: 'Synthétique',
            sections: [],
            settings: {},
            recovered: false,
            conflicts,
          }}
          externalChanges={conflicts.map((id) => (
            <button key={id} className="mirror-open">
              {id}
            </button>
          ))}
          sources={null}
          onExport={vi.fn()}
          onHistory={vi.fn()}
          onError={vi.fn()}
        />
      </WorkspaceScreenHost>,
    );
  await update(['a', 'b', 'c']);
  const tab = [...pageTarget.querySelectorAll<HTMLButtonElement>('nav button')].find(
    (button) => button.textContent === 'Projet et données',
  )!;
  await act(async () => tab.click());
  const page = pageTarget.querySelector<HTMLElement>('.workspace-screen')!;
  page.focus();
  await update(['b', 'c']);
  expect(document.activeElement).toBe(pageTarget.querySelector('.mirror-open'));
  const other = pageTarget.querySelector<HTMLButtonElement>('.settings-actions button')!;
  other.focus();
  await update(['c']);
  expect(document.activeElement).toBe(other);
  page.focus();
  await update([]);
  expect(document.activeElement).toBe(tab);
  // The pending first frame must not replay a control visited after mount.
  await act(async () => {
    vi.advanceTimersByTime(20);
  });
  expect(document.activeElement).toBe(tab);
  // A genuine return to the page should still restore its last control.
  other.focus();
  await render(null);
  await update([]);
  await act(async () => {
    vi.advanceTimersByTime(20);
  });
  expect(document.activeElement).toBe(pageTarget.querySelector('.settings-actions button'));
});
