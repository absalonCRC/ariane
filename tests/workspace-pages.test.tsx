// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { EditorView } from '@codemirror/view';
import { undo } from '@codemirror/commands';
import { expect, it, vi } from 'vitest';
import { App } from '../src/app/App';
import { ContextMenuProvider } from '../src/components/ContextMenu';
import { request } from '../src/platform/client';

async function withManuscript(check: (workspace: {
  host: HTMLDivElement;
  click: (label: string) => Promise<void>;
  narrow: EventTarget & { matches: boolean };
  view: EditorView;
  manuscript: HTMLElement;
  column: HTMLElement;
}) => Promise<void>) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const narrow = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal('matchMedia', (query: string) =>
    query === '(max-width: 760px)' ? narrow : { matches: false, addEventListener() {}, removeEventListener() {} },
  );
  const rects = Object.getOwnPropertyDescriptor(Range.prototype, 'getClientRects');
  const rect = Object.getOwnPropertyDescriptor(Range.prototype, 'getBoundingClientRect');
  Object.defineProperty(Range.prototype, 'getClientRects', { configurable: true, value: () => [] });
  Object.defineProperty(Range.prototype, 'getBoundingClientRect', {
    configurable: true,
    value: () => new DOMRect(),
  });
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const click = async (label: string) => {
    const button =
      host.querySelector<HTMLButtonElement>(`.binder-footer [aria-label="${label}"]`) ??
      [...host.querySelectorAll<HTMLButtonElement>('button')].find(
        (b) => b.getAttribute('aria-label') === label || b.textContent?.trim() === label,
      );
    expect(button, label).toBeTruthy();
    await act(async () => button!.click());
  };
  try {
    await request('create', {
      path: 'workspace-pages-synthetic',
      name: 'Continuité — synthétique',
    });
    await act(async () =>
      root.render(
        <ContextMenuProvider>
          <App />
        </ContextMenuProvider>,
      ),
    );
    const manuscript = host.querySelector<HTMLElement>('.cm-editor')!;
    expect(manuscript).toBeTruthy();
    const view = EditorView.findFromDOM(manuscript)!;
    await act(async () =>
      view.dispatch({
        changes: { from: 0, insert: 'Une phrase conservée.' },
        selection: { anchor: 7 },
      }),
    );
    const column = host.querySelector<HTMLElement>('.manuscript-column')!;
    column.scrollTop = 180;
    await click('Déplier le classeur');
    await check({ host, click, narrow, view, manuscript, column });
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
}

it('dismisses only the current tool when WebKit leaves focus on the document', async () => {
  await withManuscript(async ({ host, click, view, column }) => {
    for (const versions of [false, true]) {
      if (versions) {
        await click('Versions');
        await act(async () => {
          await import('../src/history/History');
        });
      }
      const trigger = host.querySelector<HTMLButtonElement>('.settings-trigger')!;
      await act(async () => trigger.click());
      const panel = document.getElementById(trigger.getAttribute('aria-controls')!)!;
      const close = panel.querySelector<HTMLButtonElement>('.panel-top button')!;
      expect(document.activeElement).toBe(close);
      await act(async () => {
        close.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'Escape',
            bubbles: true,
            cancelable: true,
            isComposing: true,
          }),
        );
      });
      expect(trigger.getAttribute('aria-expanded')).toBe('true');
      await act(async () => {
        close.blur();
        document.body.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'Escape',
            bubbles: true,
            cancelable: true,
          }),
        );
      });
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
      expect(document.activeElement).toBe(trigger);
      expect(host.querySelector('#project-sidebar')?.closest('[inert]')).toBeNull();
      expect(host.querySelector('.binder-edge-trigger')).not.toBeNull();
      expect(view.state.selection.main.head).toBe(7);
    }
    await click('Revenir au texte');
    expect(column.scrollTop).toBe(180);
    expect(view.state.doc.toString()).toBe('Une phrase conservée.');
  });
});

it('keeps the active footer task clear of adjacent hovers and allows an explicit switch', async () => {
  await withManuscript(async ({ host, click, view }) => {
    const depth = host.querySelector<HTMLButtonElement>('.depth-label')!;
    const count = host.querySelector<HTMLButtonElement>('.counter-value')!;
    const settings = host.querySelector<HTMLButtonElement>('.settings-trigger')!;
    const hover = async (target: HTMLElement) => {
      await act(async () => {
        target.dispatchEvent(new MouseEvent('pointerover', { bubbles: true }));
      });
    };
    const expectClosed = (button: HTMLElement) =>
      expect(button.getAttribute('aria-expanded')).toBe('false');
    await click('Réglages d’écriture');
    await hover(depth);
    await hover(count);
    expectClosed(depth);
    expectClosed(count);
    expect(settings.getAttribute('aria-expanded')).toBe('true');
    await act(async () => count.click());
    expectClosed(settings);
    await act(async () => host.querySelector<HTMLButtonElement>('.counter-goal-button')!.click());
    const input = host.querySelector<HTMLInputElement>('.counter-goal-editor input')!;
    await hover(depth);
    expectClosed(depth);
    expect(document.activeElement).toBe(input);
    await click('Annuler');
    await click('Réglages d’écriture');
    await act(async () => depth.click());
    expectClosed(settings);
    expect(document.activeElement).toBe(host.querySelector('.depth-slider input'));
    await hover(count);
    expectClosed(count);
    await click('Rechercher dans les textes et les vaults');
    await hover(depth);
    await hover(count);
    expectClosed(depth);
    expectClosed(count);
    expect(document.activeElement).toBe(host.querySelector('.palette-field input'));
    expect(view.state.selection.main.head).toBe(7);
  });
});

it('moves between binder choices without opening a different view or stealing the next focus', async () => {
  await withManuscript(async ({ host, narrow, view }) => {
    const [texts, sources, capture] =
      host.querySelectorAll<HTMLButtonElement>('.binder-toolbar button');
    const press = async (target: HTMLElement, key: string, isComposing = false) => {
      await act(async () => {
        target.dispatchEvent(
          new KeyboardEvent('keydown', {
            key,
            isComposing,
            bubbles: true,
            cancelable: true,
          }),
        );
      });
    };
    await act(async () => texts.focus());
    await press(texts, 'ArrowRight', true);
    expect(document.activeElement).toBe(texts);
    await press(texts, 'ArrowRight');
    expect(document.activeElement).toBe(sources);
    await press(sources, 'End');
    expect(document.activeElement).toBe(capture);
    expect(texts.getAttribute('aria-pressed')).toBe('true');
    await press(capture, 'Home');
    expect(document.activeElement).toBe(texts);
    await act(async () => {
      narrow.matches = true;
      narrow.dispatchEvent(new Event('change'));
    });
    const close = host.querySelector<HTMLButtonElement>('.binder-edge-trigger')!;
    await act(async () => {
      close.focus();
      close.click();
    });
    const menu = host.querySelector<HTMLButtonElement>('.menu-trigger')!;
    await act(async () => {
      menu.focus();
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    });
    expect(document.activeElement).toBe(menu);
    expect(view.state.selection.main.head).toBe(7);
  });
});

it('uses the same app chrome across pages and preserves the mounted manuscript, selection and undo', async () => {
  await withManuscript(async ({ host, click, narrow, view, manuscript, column }) => {
    const header = host.querySelector('.app-header'),
      sidebar = host.querySelector('#project-sidebar'),
      dock = host.querySelector('.binder-footer');
    const tabs = Array.from(sidebar!.querySelectorAll<HTMLButtonElement>('.library-tabs > button'));
    expect(tabs.map((button) => button.textContent?.trim())).toEqual([
      'Textes', 'Sources', 'Capture',
    ]);
    await act(async () => tabs[2].click());
    expect(tabs.map((button) => button.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'true']);
    expect(host.querySelector('.workspace-page-layout .inbox-screen')).toBeNull();
    expect(host.querySelector<HTMLElement>('.writing-layout')?.hidden).toBe(false);
    expect(sidebar?.querySelector('.inbox-unavailable')).not.toBeNull();
    expect(host.querySelector('dialog[open]')).toBeNull();
    expect(sidebar?.querySelector('.tree')?.hasAttribute('hidden')).toBe(true);
    await act(async () => tabs[1].click());
    expect(host.querySelector('.inbox-screen')).toBeNull();
    expect(tabs[1].getAttribute('aria-pressed')).toBe('true');
    await act(async () => tabs[0].click());
    expect(tabs[0].getAttribute('aria-pressed')).toBe('true');
    expect(host.querySelector('.cm-editor')).toBe(manuscript);
    expect(view.state.selection.main.head).toBe(7);
    for (const [control, title] of [
      ['Profil', 'Profil'],
      ['Paramètres', 'Paramètres'],
      ['Smart-tags', 'Smart-tags'],
      ['Paramètres', 'Paramètres'],
    ] as const) {
      await click(control);
      expect(host.querySelector('.workspace-page-layout .workspace-page h1')?.textContent).toBe(
        title,
      );
      expect(host.querySelector('dialog[open]')).toBeNull();
      expect(host.querySelectorAll('.window-title')).toHaveLength(1);
      expect(host.querySelector('.app-header')).toBe(header);
      expect(host.querySelector('#project-sidebar')).toBe(sidebar);
      expect(host.querySelector('.binder-footer')).toBe(dock);
      expect(host.querySelector('.cm-editor')).toBe(manuscript);
      expect(host.querySelector<HTMLElement>('.writing-layout')?.hidden).toBe(true);
      expect(host.querySelector('.writing-layout')?.hasAttribute('inert')).toBe(true);
      expect(
        host.querySelector('.binder-footer [aria-current="page"]')?.getAttribute('aria-label'),
      ).toBe(control);
    }
    await click('Revenir au texte');
    expect(host.querySelector<HTMLElement>('.writing-layout')?.hidden).toBe(false);
    expect(view.state.selection.main.head).toBe(7);
    expect(column.scrollTop).toBe(180);
    expect(view.state.doc.toString()).toBe('Une phrase conservée.');
    await click('Versions');
    // Wait for the same lazy module the workspace is rendering.
    await act(async () => {
      await import('../src/history/History');
    });
    expect(host.querySelector('.history-editor h1')?.textContent).toBe('Versions');
    expect(host.querySelector('.cm-editor')).toBe(manuscript);
    await click('Revenir au texte');
    expect(host.querySelector('.history-editor')).toBeNull();
    expect(document.activeElement).toBe(view.contentDOM);
    expect(view.state.selection.main.head).toBe(7);
    await click('Versions');
    await click('Profil');
    await act(async () =>
      host.querySelector('.profile-screen')!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      ),
    );
    expect(host.querySelector('.profile-screen')).toBeNull();
    expect(host.querySelector('.history-editor')).not.toBeNull();
    await click('Profil');
    await act(async () => host.querySelector<HTMLButtonElement>('.profile-resume button')!.click());
    await act(async () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
    expect(host.querySelector('.profile-screen')).toBeNull();
    expect(host.querySelector('.history-editor')).toBeNull();
    expect(document.activeElement).toBe(view.contentDOM);
    expect(view.state.selection.main.head).toBe(7);
    expect(column.scrollTop).toBe(180);
    await act(async () => {
      undo(view);
    });
    expect(view.state.doc.toString()).toBe('');
    await click('Replier le classeur');
    await click('Menu du projet');
    await click('Créer une variante / Voir les versions');
    expect(host.querySelector('.history-editor')).not.toBeNull();
    await click('Revenir au texte');
    expect(host.querySelector('.writing-layout.sidebar-open')).toBeNull();
    expect(document.activeElement).toBe(view.contentDOM);
    await act(async () => {
      narrow.matches = true;
      narrow.dispatchEvent(new Event('change'));
      host.querySelector<HTMLButtonElement>('.edge-trigger[aria-controls="project-sidebar"]')!.focus();
    });
    await click('Déplier le classeur');
    expect(host.querySelector('.writing-layout')?.hasAttribute('inert')).toBe(true);
    expect(document.activeElement?.classList.contains('binder-edge-trigger')).toBe(true);
    await act(async () =>
      document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Escape', bubbles: true, cancelable: true,
      })),
    );
    await act(async () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
    expect(document.activeElement?.classList.contains('edge-trigger')).toBe(true);
    expect(host.querySelector('.writing-layout')?.hasAttribute('inert')).toBe(false);
    expect(host.querySelector('.cm-editor')).toBe(manuscript);
    await act(async () => window.dispatchEvent(new Event('ariane-inbox-open')));
    const inboxTab = host.querySelector<HTMLButtonElement>('.library-tabs > button:last-child');
    expect(inboxTab?.textContent?.trim()).toBe('Capture');
    expect(inboxTab?.getAttribute('aria-pressed')).toBe('true');
    expect(host.querySelector('.binder-scrim')).not.toBeNull();
    expect(host.querySelector('.inbox-screen')).toBeNull();
  });
});

it('preserves the mounted editor, undo and the page outlet across project setup and the inbox', async () => {
  await withManuscript(async ({ host, click, view, manuscript, column }) => {
    await click('Menu du projet');
    const createProject = [...host.querySelectorAll<HTMLButtonElement>('.project-menu button')]
      .find((button) => button.textContent?.startsWith('Créer un projet'));
    expect(createProject).toBeTruthy();
    await act(async () => createProject!.click());
    const start = host.querySelector<HTMLButtonElement>('.welcome-actions .primary')!;
    expect(document.activeElement).toBe(start);
    expect(host.querySelector('.project-setup')).toBeNull();
    await act(async () => start.click());
    const projectName = host.querySelector<HTMLInputElement>('.setup-name input');
    expect(projectName).toBeTruthy();
    expect(document.activeElement).toBe(projectName);
    expect(host.querySelector('.welcome-intro')).toBeNull();
    expect(host.querySelector('.cm-editor')).toBe(manuscript);
    expect(manuscript.closest('.app[hidden][inert]')).toBeTruthy();
    await click('Revenir au projet');
    expect(host.querySelector('.welcome')).toBeNull();
    expect(document.activeElement).toBe(view.contentDOM);
    expect(host.querySelector('.cm-editor')).toBe(manuscript);
    expect(view.state.selection.main.head).toBe(7);
    expect(column.scrollTop).toBe(180);
    await act(async () => {
      undo(view);
    });
    expect(view.state.doc.toString()).toBe('');
    await click('Menu du projet');
    await act(async () => createProject!.click());
    await act(async () => window.dispatchEvent(new Event('ariane-inbox-open')));
    const inboxHome = host.querySelector('.inbox-home-sidebar')!;
    expect(inboxHome.querySelector('.inbox-unavailable')).not.toBeNull();
    await act(async () => inboxHome.querySelector('button')!.click());
    await click('Revenir au projet');
    await click('Profil');
    expect(host.querySelector('.app .workspace-page-layout .profile-screen')).not.toBeNull();
    await click('Revenir au texte');
    expect(host.querySelector('.cm-editor')).toBe(manuscript);
  });
});

it('opens the inbox sidebar without replacing welcome before a project exists', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <ContextMenuProvider>
          <App />
        </ContextMenuProvider>,
      ),
    );
    const welcome = host.querySelector<HTMLElement>('.welcome')!;
    const create = welcome.querySelector<HTMLButtonElement>('.primary')!;
    create.focus();
    await act(async () => window.dispatchEvent(new Event('ariane-inbox-open')));
    const inbox = host.querySelector('aside[aria-label="Boîte de réception"]')!;
    expect(inbox.querySelector('.inbox-unavailable')).not.toBeNull();
    expect(welcome.hidden).toBe(false);
    expect(host.querySelector('dialog')).toBeNull();
    expect(host.querySelector('.workspace-page-layout .inbox-screen')).toBeNull();
    await act(async () => inbox.querySelector('button')?.click());
    expect(host.querySelector('aside[aria-label="Boîte de réception"]')).toBeNull();
    expect(welcome.hidden).toBe(false);
    expect(document.activeElement).toBe(create);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it('returns from a keyboard-opened binder and keeps section search usable when the window narrows', async () => {
  await withManuscript(async ({ host, click, view, narrow }) => {
    await click('Replier le classeur');
    const edge = () => host.querySelector<HTMLButtonElement>('.edge-trigger[aria-controls="project-sidebar"]')!;
    edge().focus();
    await click('Déplier le classeur');
    expect(document.activeElement?.classList.contains('tree-title')).toBe(true);
    await act(async () => document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    ));
    expect(document.activeElement).toBe(edge());
    await click('Déplier le classeur');
    await act(async () => window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'p', metaKey: true, cancelable: true }),
    ));
    const field = host.querySelector('.palette-field input')!;
    expect(field).toBeTruthy();
    await act(async () => {
      narrow.matches = true;
      narrow.dispatchEvent(new Event('change'));
    });
    expect(field.closest('[inert]')).toBeNull();
    expect(host.querySelector('.binder-scrim')).toBeNull();
    expect(view.state.selection.main.head).toBe(7);
  });
});
