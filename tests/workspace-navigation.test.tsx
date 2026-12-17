// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { useWorkspaceNavigation } from '../src/app/workspace/useWorkspaceNavigation';

const bindings = vi.hoisted(() => ({ search: 'Mod+F' }));
vi.mock('../src/app/commands/shortcuts', () => ({ effectiveBindings: () => bindings }));

function Fixture({ host }: { host: HTMLElement }) {
  useWorkspaceNavigation(host);
  return (
    <>
      <aside id="project-sidebar">
        <button className="tree-title">Premier texte</button>
        <button className="tree-title" aria-current="page">
          Texte actif
        </button>
      </aside>
      <main className="manuscript-column">
        <button className="cm-content">Texte</button>
      </main>
      <aside className="source-margin" inert>
        <button>Sortie</button>
      </aside>
      <div className="reader" hidden>
        <button>Lecteur</button>
      </div>
      <footer className="statusbar">
        <button disabled>Dictée</button>
        <button className="counter-value">Compteur</button>
        <aside className="floating-vault-results">
          <button>Résultat</button>
        </aside>
      </footer>
    </>
  );
}

it('cycles visible work areas without escaping dialogs, composition or remapped keys', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const rects = vi
    .spyOn(HTMLElement.prototype, 'getClientRects')
    .mockReturnValue([new DOMRect(10, 10, 30, 30)] as unknown as DOMRectList);
  const key = (options: KeyboardEventInit = {}) => {
    const event = new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      key: 'F6',
      ...options,
    });
    document.activeElement?.dispatchEvent(event);
    return event.defaultPrevented;
  };
  try {
    await act(async () => root.render(<Fixture host={host} />));
    host.querySelector<HTMLElement>('.cm-content')!.focus();
    expect(key({ isComposing: true })).toBe(false);
    expect(key({ key: 'Tab' })).toBe(false);
    expect(key({ shiftKey: true })).toBe(true);
    expect(document.activeElement?.textContent).toBe('Texte actif');
    for (const label of ['Texte', 'Compteur', 'Résultat', 'Texte actif']) {
      expect(key()).toBe(true);
      expect(document.activeElement?.textContent).toBe(label);
    }
    const dialog = document.createElement('dialog');
    dialog.open = true;
    host.append(dialog);
    expect(key()).toBe(false);
    dialog.remove();
    bindings.search = 'F6';
    expect(key()).toBe(false);
    expect(document.activeElement?.textContent).toBe('Texte actif');
  } finally {
    bindings.search = 'Mod+F';
    rects.mockRestore();
    await act(async () => root.unmount());
    host.remove();
  }
});
