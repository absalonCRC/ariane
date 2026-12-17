// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { EditorView } from '@codemirror/view';
import { expect, it, vi } from 'vitest';
import { CaptureApp } from '../src/capture/CaptureApp';
import type { InboxCapture } from '../src/contracts/inbox';

const request = vi.hoisted(() => vi.fn());
const restored = vi.hoisted(() => new Set<() => void>());
vi.mock('../src/platform/client', () => ({ native: true, request }));
vi.mock('@tauri-apps/api/event', () => ({
  listen: async (name: string, handler: () => void) => {
    if (name === 'inbox-restored') restored.add(handler);
    return () => restored.delete(handler);
  },
}));
vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({
    label: 'capture',
    isVisible: async () => true,
    onCloseRequested: async () => () => {},
  }),
}));

it('retente la lecture du brouillon indisponible sans écrire ni perdre sa sélection', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  let reads = 0;
  let release!: () => void;
  const late = new Promise<void>((resolve) => {
    release = resolve;
  });
  request.mockReset().mockImplementation(async (command) => {
    switch (command) {
      case 'inboxDraft':
        if (++reads < 3 || reads === 5) throw Error('Lecture indisponible.');
        if (reads === 4) {
          await late;
          throw Error('Réponse périmée.');
        }
        return {
          id: 'brouillon-' + reads,
          text: reads === 3 ? 'Été 🌿 sur la rive' : 'Été 🌿 sur la jetée',
          selection: { anchor: 4, head: 6 },
          revision: 3,
          status: 'draft',
        };
      case 'inboxPreferences':
        return { value: { shortcut: null, sound: false, volume: 1, typewriter: false } };
      case 'predictionPreferences':
        return { enabled: false, distinct: false, forgotten: false, epoch: 0 };
      case 'appReady':
        return true;
      default:
        throw Error('Commande inattendue ' + command);
    }
  });
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const retry = () => host.querySelector<HTMLButtonElement>('[role="alert"] button')!;
  try {
    await act(async () => root.render(<CaptureApp />));
    expect(host.querySelector('.cm-editor')).toBeNull();
    expect(host.textContent).toContain('Lecture indisponible.');
    await act(async () => retry().click());
    expect(reads).toBe(2);
    expect(document.activeElement).toBe(retry());
    await act(async () => retry().click());
    expect(reads).toBe(3);
    expect(retry()).toBeNull();
    const view = EditorView.findFromDOM(host.querySelector<HTMLElement>('.cm-editor')!)!;
    expect(view.state.doc.toString()).toBe('Été 🌿 sur la rive');
    expect(view.state.selection.main).toMatchObject({ anchor: 4, head: 6 });
    expect(document.activeElement).toBe(view.contentDOM);
    expect(restored.size).toBe(1);
    const restore = () => act(async () => restored.forEach((handler) => handler()));
    await restore();
    expect(view.state.readOnly).toBe(true);
    await restore();
    expect(host.textContent).toContain('Lecture indisponible.');
    expect(host.querySelector<HTMLButtonElement>('.primary')?.disabled).toBe(true);
    await act(async () => retry().click());
    await act(async () => release());
    expect(reads).toBe(6);
    expect(retry()).toBeNull();
    expect(host.querySelector('.cm-content')?.textContent).toBe('Été 🌿 sur la jetée');
    expect(document.activeElement).toBe(host.querySelector('.cm-content'));
    expect(request.mock.calls.some(([cmd]) => ['inboxSave', 'inboxFinish'].includes(cmd))).toBe(
      false,
    );
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it.each([0, 1])(
  'confirme une rafale une seule fois sans retarder les écritures ni masquer une erreur (révision %i)',
  async (revision) => {
    vi.useFakeTimers();
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    vi.stubGlobal('requestAnimationFrame', () => 0);
    const draft: InboxCapture = {
      id: 'brouillon-synthetique',
      revision,
      text: '',
      status: 'draft',
      selection: { anchor: 0, head: 0 },
      createdAt: '',
      updatedAt: '',
      destination: null,
    };
    const saved: string[] = [];
    let retrySave!: () => void;
    const retrying = new Promise<void>((resolve) => {
      retrySave = resolve;
    });
    let refused = false;
    let locked = false;
    request.mockReset().mockImplementation(async (command, payload) => {
      switch (command) {
        case 'inboxDraft':
          return draft;
        case 'inboxPreferences':
          return { value: { shortcut: null, sound: false, volume: 1, typewriter: false } };
        case 'predictionPreferences':
          return { enabled: false, distinct: false, forgotten: false, epoch: 0 };
        case 'appReady':
          return true;
        case 'inboxSave':
          if (locked) throw Error('database is locked');
          if (saved.length === 2) {
            if (refused) await retrying;
            else {
              refused = true;
              throw Error('Disque indisponible.');
            }
          }
          saved.push(payload.text);
          return { ...draft, text: payload.text, revision: payload.expectedRevision + 1 };
        default:
          throw Error('Commande inattendue ' + command);
      }
    });
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    try {
      await act(async () => root.render(<CaptureApp />));
      const view = EditorView.findFromDOM(host.querySelector<HTMLElement>('.cm-editor')!)!;
      const status = () => host.querySelector('.capture-capsule')?.textContent;
      const add = (insert: string) =>
        act(async () =>
          view.dispatch({ changes: { from: view.state.doc.length, insert }, userEvent: 'input' }),
        );
      const advance = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms));
      expect(status()).toBe(revision ? 'Enregistré' : 'Capture rapide');
      expect(Boolean(host.querySelector('.capture-saved'))).toBe(revision > 0);
      await add('La rive');
      await advance(210);
      expect(saved).toEqual(['La rive']);
      expect(status()).toBe('Enregistrement…');
      await add(' gauche');
      await advance(210);
      expect(saved).toEqual(['La rive', 'La rive gauche']);
      expect(status()).toBe('Enregistrement…');
      await advance(500);
      expect(status()).toBe('Enregistré');
      expect(host.querySelector('.capture-saved')).not.toBeNull();
      await add('…');
      await advance(210);
      expect(host.querySelector('[role="alert"]')?.textContent).toContain('Disque indisponible.');
      expect(view.state.doc.toString()).toBe('La rive gauche…');
      expect(document.activeElement).toBe(view.contentDOM);
      const retry = host.querySelector<HTMLButtonElement>('[role="alert"] button')!;
      await act(async () => {
        retry.focus();
        retry.click();
      });
      expect(view.state.readOnly).toBe(true);
      await act(async () => retrySave());
      expect(view.state.readOnly).toBe(false);
      expect(document.activeElement).toBe(view.contentDOM);
      expect(saved).toEqual(['La rive', 'La rive gauche', 'La rive gauche…']);
      const calls = request.mock.calls.filter(([cmd]) => cmd === 'inboxSave');
      expect(calls[3][1]).toEqual(calls[2][1]);
      expect(host.querySelector('.cm-content')).toBe(view.contentDOM);
      locked = true;
      await add(' Et');
      await advance(210);
      expect(status()).toContain('La boîte de réception est occupée.');
      expect(document.activeElement).toBe(view.contentDOM);
      locked = false;
      await add(' la rive droite.');
      expect(host.querySelector('[role="alert"]')).not.toBeNull();
      await advance(750);
      expect(status()).toBe('Enregistré');
      expect(host.querySelector('[role="alert"]')).toBeNull();
      expect(saved.slice(-2)).toEqual(['La rive gauche… Et', 'La rive gauche… Et la rive droite.']);
      expect(document.activeElement).toBe(view.contentDOM);
    } finally {
      await act(async () => root.unmount());
      host.remove();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  },
);

function setupCapture() {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const draft = {
    id: 'ouverture-synthetique',
    revision: 0,
    selection: { anchor: 0, head: 0 },
    text: '',
    status: 'draft',
  };
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const retry = () => host.querySelector<HTMLButtonElement>('[role="alert"] button')!;
  const unmount = async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  };
  return { draft, host, root, retry, unmount };
}

it('réessaie l’ouverture de la boîte après la sauvegarde, sans rejouer une écriture confirmée', async () => {
  const { draft, host, root, retry, unmount } = setupCapture();
  const open = vi
    .fn()
    .mockRejectedValueOnce(Error('Classeur indisponible.'))
    .mockResolvedValue(true);
  const save = vi
    .fn()
    .mockRejectedValueOnce(Error('Écriture indisponible.'))
    .mockImplementation(async (payload) => ({
      ...draft,
      ...payload,
      revision: payload.expectedRevision + 1,
    }));
  request.mockReset().mockImplementation(async (command, payload) => {
    switch (command) {
      case 'inboxDraft':
        return draft;
      case 'inboxPreferences':
        return { value: { shortcut: null, sound: false, volume: 1, typewriter: false } };
      case 'predictionPreferences':
        return { enabled: false, distinct: false, forgotten: false, epoch: 0 };
      case 'appReady':
        return true;
      case 'inboxSave':
        return save(payload);
      case 'captureWindow':
        return open(payload);
      default:
        throw Error('Commande inattendue ' + command);
    }
  });
  try {
    await act(async () => root.render(<CaptureApp />));
    const view = EditorView.findFromDOM(host.querySelector<HTMLElement>('.cm-editor')!)!;
    const note = 'Un passage 🌿';
    await act(async () => {
      view.dispatch({ changes: { from: 0, insert: note }, selection: { anchor: note.length } });
      host.querySelector<HTMLButtonElement>('[aria-label="Boîte de réception"]')!.click();
    });
    expect(host.textContent).toContain('Écriture indisponible.');
    expect(open).not.toHaveBeenCalled();
    await act(async () => retry().click());
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1][0]).toEqual(save.mock.calls[0][0]);
    expect(open).toHaveBeenCalledTimes(1);
    expect(host.textContent).toContain('Classeur indisponible.');
    expect(retry().getAttribute('aria-description')).toBe('Boîte de réception');
    expect(view.state.doc.toString()).toBe(note);
    expect(view.state.selection.main.head).toBe(note.length);
    await act(async () => retry().click());
    expect(open).toHaveBeenCalledTimes(2);
    expect(open).toHaveBeenLastCalledWith({ action: 'inbox' });
    expect(save).toHaveBeenCalledTimes(2);
    expect(retry()).toBeNull();
    expect(host.querySelector('.capture-app')?.getAttribute('data-visible')).toBe('false');
    expect(request.mock.calls.some(([cmd]) => ['inboxFinish', 'appClose'].includes(cmd))).toBe(
      false,
    );
  } finally {
    await unmount();
  }
});

it('réessaie les réglages puis le masquage demandé et oublie l’action après restauration', async () => {
  const { draft, host, root, retry, unmount } = setupCapture();
  const preferences = vi
    .fn()
    .mockRejectedValueOnce(Error('Réglages indisponibles.'))
    .mockResolvedValue({ value: { shortcut: null, sound: false, volume: 1, typewriter: false } });
  const close = vi
    .fn()
    .mockRejectedValueOnce(Error('Masquage indisponible.'))
    .mockResolvedValue('id');
  let reading = 0;
  request.mockReset().mockImplementation(async (command, payload) => {
    switch (command) {
      case 'inboxDraft':
        return ++reading === 1 ? draft : { ...draft, id: 'suivant', text: 'Nouvelle idée' };
      case 'inboxPreferences':
        return preferences();
      case 'predictionPreferences':
        return { enabled: false, distinct: false, forgotten: false, epoch: 0 };
      case 'appReady':
        return true;
      case 'appClose':
        return close(payload);
      case 'captureWindow':
        throw Error('Classeur indisponible.');
      default:
        throw Error('Commande inattendue ' + command);
    }
  });
  try {
    await act(async () => root.render(<CaptureApp />));
    expect(host.textContent).toContain('Réglages indisponibles.');
    await act(async () => retry().click());
    expect(preferences).toHaveBeenCalledTimes(2);
    expect(retry()).toBeNull();
    const editor = host.querySelector<HTMLElement>('.cm-content')!;
    await act(async () => {
      editor.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
      );
    });
    expect(host.textContent).toContain('Masquage indisponible.');
    await act(async () => retry().click());
    expect(close).toHaveBeenCalledTimes(2);
    expect(close).toHaveBeenLastCalledWith({ action: 'hide-capture' });
    expect(retry()).toBeNull();
    await act(async () =>
      host.querySelector<HTMLButtonElement>('[aria-label="Boîte de réception"]')!.click(),
    );
    expect(host.textContent).toContain('Classeur indisponible.');
    await act(async () => restored.forEach((handler) => handler()));
    expect(host.querySelector('.cm-content')?.textContent).toBe('Nouvelle idée');
    expect(retry()).toBeNull();
    expect(request.mock.calls.filter(([cmd]) => cmd === 'captureWindow')).toHaveLength(1);
    expect(request.mock.calls.some(([cmd]) => ['inboxSave', 'inboxFinish'].includes(cmd))).toBe(
      false,
    );
  } finally {
    await unmount();
  }
});

it.each(['Terminer', 'raccourci de l’éditeur'])(
  'attend la confirmation avant de masquer la capture via %s et reprend la même note sur erreur',
  async (trigger) => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    const text = 'Une note de recette.';
    const draft: InboxCapture = {
      id: 'capture-synthetique',
      revision: 1,
      text,
      createdAt: '2026-12-01T10:00:00Z',
      updatedAt: '2026-12-01T10:00:00Z',
      status: 'draft',
      selection: { anchor: text.length, head: text.length },
      destination: null,
    };
    const next = {
      ...draft,
      id: 'nouveau-brouillon',
      revision: 0,
      text: '',
      selection: { anchor: 0, head: 0 },
    };
    let rejectFinish!: (error: Error) => void;
    const firstFinish = new Promise<InboxCapture>((_, reject) => {
      rejectFinish = reject;
    });
    const finish = vi.fn().mockReturnValueOnce(firstFinish).mockResolvedValue(next);
    const close = vi
      .fn()
      .mockRejectedValueOnce(Error('Masquage indisponible.'))
      .mockResolvedValue('flush-id');
    request.mockReset().mockImplementation(async (command, payload) => {
      switch (command) {
        case 'inboxDraft':
          return draft;
        case 'inboxPreferences':
          return {
            value: { shortcut: 'Mod+Shift+Space', sound: false, volume: 1, typewriter: false },
            shortcutError: null,
            activeShortcut: 'Mod+Shift+Space',
          };
        case 'predictionPreferences':
          return { enabled: false, distinct: false, forgotten: false, epoch: 0 };
        case 'inboxFinish':
          return finish(payload);
        case 'appClose':
          return close(payload);
        case 'appReady':
          return true;
        default:
          throw Error('Commande inattendue ' + command);
      }
    });
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    const click = (label: string) => {
      const button = [...host.querySelectorAll('button')].find((b) => b.textContent === label);
      expect(button).toBeDefined();
      button!.click();
    };
    try {
      await act(async () => root.render(<CaptureApp />));
      const editor = host.querySelector<HTMLElement>('.cm-content')!;
      expect(
        host.querySelector('.capture-header .primary')?.getAttribute('aria-keyshortcuts'),
      ).toMatch(/^(Control|Meta)\+Enter$/);
      expect(editor.textContent).toBe(text);
      await act(async () => {
        if (trigger === 'Terminer') click('Terminer');
        else
          editor.dispatchEvent(
            new KeyboardEvent('keydown', {
              key: 'Enter',
              metaKey: navigator.platform.includes('Mac'),
              ctrlKey: !navigator.platform.includes('Mac'),
              bubbles: true,
              cancelable: true,
            }),
          );
      });
      expect(finish).toHaveBeenCalledTimes(1);
      expect(close).not.toHaveBeenCalled();
      await act(async () => rejectFinish(Error('Confirmation indisponible.')));
      expect(host.querySelector('[role="alert"]')?.textContent).toContain(
        'Confirmation indisponible.',
      );
      expect(editor.textContent).toBe(text);
      expect(close).not.toHaveBeenCalled();

      await act(async () => click('Réessayer'));
      expect(finish).toHaveBeenCalledTimes(2);
      expect(finish.mock.calls[1][0]).toEqual(finish.mock.calls[0][0]);
      expect(close).toHaveBeenCalledWith({ action: 'hide-capture' });
      expect(host.querySelector('[role="alert"]')?.textContent).toContain('Masquage indisponible.');

      await act(async () => click('Réessayer'));
      expect(close).toHaveBeenCalledTimes(2);
      expect(finish).toHaveBeenCalledTimes(2);
      expect(request.mock.calls.some(([command]) => command === 'captureWindow')).toBe(false);
    } finally {
      await act(async () => root.unmount());
      host.remove();
      vi.unstubAllGlobals();
    }
  },
);
