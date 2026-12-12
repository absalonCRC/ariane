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
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const render = (page: ReactNode) =>
  act(async () => root.render(<RuntimeModelsProvider>{page}</RuntimeModelsProvider>));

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
  await act(async () => host.querySelector<HTMLButtonElement>('.workspace-return')!.click());
  await act(async () => host.querySelector<HTMLButtonElement>('.welcome-actions .primary')!.click());
  expect(name().value).toBe('Le port');
  expect(document.activeElement).toBe(name());
  expect(host.querySelector<HTMLDetailsElement>('.setup-models')!.open).toBe(false);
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
