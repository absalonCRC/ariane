// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { CaptureApp } from '../src/capture/CaptureApp';
import type { InboxCapture } from '../src/contracts/inbox';

const request = vi.hoisted(() => vi.fn());
vi.mock('../src/platform/client', () => ({ native: true, request }));
vi.mock('@tauri-apps/api/event', () => ({ listen: async () => () => {} }));
vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({
    label: 'capture',
    isVisible: async () => true,
    onCloseRequested: async () => () => {},
  }),
}));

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
    const close = vi.fn().mockRejectedValueOnce(Error('Masquage indisponible.')).mockResolvedValue('flush-id');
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
      expect(host.querySelector('[role="alert"]')?.textContent).toContain('Confirmation indisponible.');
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
