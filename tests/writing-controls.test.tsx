// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { WritingModes } from '../src/components/WritingModes';
import { DepthControl } from '../src/components/DepthControl';
import { Settings } from '../src/app/Settings';
import { WritingGoals } from '../src/components/WritingGoals';
import { defaultSettings, type Settings as Values } from '../src/contracts/settings';
import { Dialog } from '../src/components/Dialog';
import { ControlHints } from '../src/components/ControlHints';
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  (
    globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});
it('previews on pointer and keyboard focus without applying the setting', async () => {
  const change = vi.fn();
  const preview = vi.fn();
  await act(async () =>
    root.render(
      <>
        <ControlHints />
        <WritingModes value={defaultSettings} onChange={change} onFocusPreview={preview} />
      </>,
    ),
  );
  const phrase = host.querySelector<HTMLButtonElement>('button[aria-label="Phrase"]')!;
  expect(phrase).not.toBeNull();
  expect(phrase.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
  expect(phrase.textContent).toBe('');
  await act(async () => phrase.dispatchEvent(new MouseEvent('pointerover', { bubbles: true })));
  expect(preview).toHaveBeenLastCalledWith('sentence');
  await act(async () => new Promise((resolve) => setTimeout(resolve, 400)));
  expect(document.querySelector('[role="tooltip"]')?.textContent).toBe('Phrase');
  expect(change).not.toHaveBeenCalled();
  await act(async () =>
    phrase.dispatchEvent(
      new MouseEvent('pointerout', { bubbles: true, relatedTarget: document.body }),
    ),
  );
  expect(preview).toHaveBeenLastCalledWith(null);
  expect(document.querySelector('[role="tooltip"]')).toBeNull();
  await act(async () => phrase.focus());
  expect(preview).toHaveBeenLastCalledWith('sentence');
  expect(change).not.toHaveBeenCalled();
  await act(async () => {
    phrase.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        isComposing: true,
      }),
    );
  });
  expect(preview).toHaveBeenLastCalledWith('sentence');
  await act(async () =>
    phrase.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })),
  );
  expect(preview).toHaveBeenLastCalledWith(null);
  expect(document.activeElement).toBe(phrase);
  await act(async () => phrase.click());
  expect(change).toHaveBeenCalledWith({ focus: 'sentence' });
});
it('returns focus to depth control before hiding its slider', async () => {
  await act(async () => root.render(<DepthControl value={3} onChange={() => {}} />));
  const trigger = host.querySelector('button')!;
  const slider = host.querySelector('input')!;
  expect(trigger.textContent).toBe('Sources proches');
  expect(slider.getAttribute('aria-valuetext')).toBe('Niveau 3 : Sources proches');
  await act(async () => slider.focus());
  expect(host.textContent).toBe('Sources proches3');
  await act(async () =>
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })),
  );
  expect(document.activeElement).toBe(trigger);
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
});
it('lets the depth button hand over to the range without changing the level or interrupting composition', async () => {
  const change = vi.fn();
  const render = (disabled = false) =>
    root.render(<DepthControl value={3} disabled={disabled} onChange={change} />);
  await act(async () => render());
  const button = host.querySelector('button')!;
  const range = host.querySelector('input')!;
  const key = async (target: HTMLElement, key: string, isComposing = false) => {
    const event = new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      key,
      isComposing,
    });
    await act(async () => {
      target.dispatchEvent(event);
    });
    return event.defaultPrevented;
  };
  await act(async () => button.focus());
  expect(await key(button, 'ArrowUp')).toBe(true);
  expect(document.activeElement).toBe(range);
  expect(await key(range, 'ArrowLeft')).toBe(false);
  expect(await key(range, 'Escape', true)).toBe(false);
  expect(document.activeElement).toBe(range);
  expect(await key(range, 'Escape')).toBe(true);
  expect(document.activeElement).toBe(button);
  expect(await key(button, 'Escape')).toBe(false);
  await act(async () => button.click());
  expect(document.activeElement).toBe(range);
  await act(async () => render(true));
  await act(async () => render());
  expect(button.getAttribute('aria-expanded')).toBe('false');
  expect(change).not.toHaveBeenCalled();
});

it('ignores a drag across depth and retracts a hover if the pointer leaves with a button held', async () => {
  vi.useFakeTimers();
  try {
    await act(async () => root.render(<DepthControl value={3} onChange={() => {}} />));
    const button = host.querySelector('button')!;
    const pointer = (type: string, buttons: number) =>
      act(async () => {
        button.dispatchEvent(new MouseEvent(type, { buttons, bubbles: true }));
      });
    await pointer('pointerover', 1);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    await pointer('pointerover', 0);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    await pointer('pointerout', 1);
    await act(async () => vi.advanceTimersByTime(180));
    expect(button.getAttribute('aria-expanded')).toBe('false');
  } finally {
    vi.useRealTimers();
  }
});

it('disables the depth trigger and slider in a tag view and enables them again on return', async () => {
  const change = vi.fn();
  await act(async () => root.render(<DepthControl value={3} disabled onChange={change} />));
  expect(host.querySelector('button')!.disabled).toBe(true);
  expect(host.querySelector('input')!.disabled).toBe(true);
  expect(host.querySelector('.depth-slider')?.hasAttribute('inert')).toBe(true);
  await act(async () => host.querySelector('button')!.click());
  expect(host.querySelector('button')!.getAttribute('aria-expanded')).toBe('false');
  expect(change).not.toHaveBeenCalled();
  await act(async () => root.render(<DepthControl value={3} onChange={change} />));
  expect(host.querySelector('button')!.disabled).toBe(false);
  expect(host.querySelector('input')!.disabled).toBe(false);
});
it('returns focus to the settings trigger after Escape', async () => {
  function Harness() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button onClick={() => setOpen(true)}>Ouvrir</button>
        <Settings
          open={open}
          value={defaultSettings}
          onChange={() => {}}
          onClose={() => setOpen(false)}
          onFormat={() => {}}
          canFormat={false}
        />
      </>
    );
  }
  await act(async () => root.render(<Harness />));
  const trigger = host.querySelector('button')!;
  await act(async () => {
    trigger.focus();
    trigger.click();
  });
  expect(document.activeElement?.getAttribute('aria-label')).toBe('Fermer les réglages');
  await act(async () =>
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    ),
  );
  expect(document.activeElement).toBe(trigger);
  expect(host.querySelector('section')?.getAttribute('aria-hidden')).toBe('true');
});

it('uses one tab stop in the format grid and navigates its two rows without editing', async () => {
  const format = vi.fn();
  const change = vi.fn();
  const preview = vi.fn();
  await act(async () => root.render(
    <Settings open value={defaultSettings} onChange={change} onClose={vi.fn()} canFormat
      onFontPreview={preview} onFormat={format} />,
  ));
  const step = (key: string) => act(async () => {
    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
  const commands = Array.from(host.querySelectorAll<HTMLButtonElement>('.formatting-actions button'));
  const entry = () => commands.filter((command) => command.tabIndex === 0);
  expect(entry()).toEqual([commands[0]]);
  await act(async () => commands[0].focus());
  await step('ArrowRight');
  await step('ArrowDown');
  expect(document.activeElement).toBe(commands[8]);
  expect(entry()).toEqual([commands[8]]);
  await step('End');
  expect(document.activeElement).toBe(commands.at(-1));
  await step('Home');
  expect(document.activeElement).toBe(commands[0]);
  expect(format).not.toHaveBeenCalled();
  await act(async () => commands[0].click());
  expect(format).toHaveBeenCalledWith('bold');
  const fonts = host.querySelectorAll<HTMLButtonElement>('.font-mode-options button');
  await act(async () => fonts[0].focus());
  await step('ArrowLeft');
  expect(preview).toHaveBeenLastCalledWith('mono');
  expect(document.activeElement).toBe(fonts[2]);
  expect(fonts[0].getAttribute('aria-pressed')).toBe('true');
  await step('Escape');
  expect(preview).toHaveBeenLastCalledWith(null);
  expect(change).not.toHaveBeenCalled();
});

it('announces the line height preview, cancels it with Escape and commits only with Enter', async () => {
  const change = vi.fn();
  const close = vi.fn();
  function Harness() {
    const [preview, setPreview] = useState<number | null>(null);
    return <Settings open value={defaultSettings} onChange={change} onClose={close}
      canFormat onFormat={vi.fn()} lineHeightPreview={preview} onLineHeightPreview={setPreview} />;
  }
  await act(async () => root.render(<Harness />));
  const line = host.querySelector<HTMLInputElement>('[aria-label="Interligne"]')!;
  const setHeight = () => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(line, '1.7');
    line.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => line.focus());
  await setHeight();
  expect(line.getAttribute('aria-valuetext')).toBe('1,7');
  expect(host.querySelector('.comfort-hint')?.textContent).toContain('Entrée');
  await act(async () => {
    line.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 229, bubbles: true }));
  });
  expect(line.value).toBe('1.7');
  expect(change).not.toHaveBeenCalled();
  await act(async () => line.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  expect(line.value).toBe('1.5');
  expect(close).not.toHaveBeenCalled();
  expect(change).not.toHaveBeenCalled();
  await setHeight();
  await act(async () => line.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
  expect(change).toHaveBeenCalledExactlyOnceWith({ lineHeight: 1.7 });
  expect(host.querySelector('.comfort-hint')).toBeNull();
});

it('shows negative net words without negative progress and keeps the total until a new session', async () => {
  function Harness() {
    const [settings, configure] = useState<Values>({
      ...defaultSettings, sessionWords: -3, sessionWrittenChapters: ['a'], sessionGoal: 100,
    });
    return <WritingGoals value={settings} onChange={(patch) => configure({ ...settings, ...patch })} />;
  }
  await act(async () => root.render(<Harness />));
  const label = () => host.querySelector('.session-summary')?.textContent;
  expect(label()).toContain('-3 / 100 mots nets');
  expect(host.querySelector('progress')?.value).toBe(0);
  const buttons = host.querySelectorAll<HTMLButtonElement>('.settings-actions button');
  await act(async () => buttons[1].click());
  expect(label()).toContain('Séance terminée');
  expect(document.activeElement).toBe(host.querySelector('.session-summary h3'));
  expect(label()).toContain('-3 / 100 mots nets');
  await act(async () => buttons[0].click());
  expect(label()).toContain('Séance en cours');
  expect(label()).toContain('0 / 100 mots nets');
});

it('accepte la virgule, refuse les valeurs hors échelle et annule la saisie avec Échap', async () => {
  const change = vi.fn();
  await act(async () => root.render(
    <Settings open value={defaultSettings} onChange={change} canFormat onFormat={vi.fn()} onClose={vi.fn()} />,
  ));
  const line = host.querySelectorAll<HTMLInputElement>('.reading-value')[3];
  const edit = async (value: string, key: string) => {
    await act(async () => line.focus());
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(line, value);
      line.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => line.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })));
  };
  await edit('2,4', 'Enter');
  expect(line.getAttribute('aria-invalid')).toBe('true');
  await edit('1,65', 'Enter');
  expect(line.getAttribute('aria-invalid')).toBe('true');
  await act(async () => {
    line.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', keyCode: 229, bubbles: true }),
    );
  });
  expect(line.value).toBe('1,65');
  await edit('1,8', 'Escape');
  await act(async () => line.blur());
  expect(change).not.toHaveBeenCalled();
  await edit('1,7', 'Enter');
  expect(change).toHaveBeenCalledExactlyOnceWith({ lineHeight: 1.7 });
  const slider = host.querySelector<HTMLInputElement>('input[type=range]')!;
  await act(async () => slider.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
  expect(change).toHaveBeenLastCalledWith({ fontSize: defaultSettings.fontSize });
});

it('ouvre le premier champ disponible et ne ferme pas la boîte pendant une composition', async () => {
  const close = vi.fn();
  const original = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'show');
  const dismiss = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'close');
  Object.defineProperties(HTMLDialogElement.prototype, {
    show: { configurable: true, value() { this.open = true; } },
    close: { configurable: true, value() { this.open = false; } },
  });
  const trigger = document.createElement('button');
  document.body.append(trigger);
  trigger.focus();
  try {
    await act(async () => root.render(
      <Dialog title="Essai" onClose={close}>
        <input disabled /><input type="hidden" /><details><summary>Détails</summary><input /></details>
        <textarea />
      </Dialog>,
    ));
    expect(document.activeElement).toBe(host.querySelector('textarea'));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true }));
    expect(close).not.toHaveBeenCalled();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(close).toHaveBeenCalledOnce();
    await act(async () => root.render(null));
    expect(document.activeElement).toBe(trigger);
  } finally {
    trigger.remove();
    for (const [name, descriptor] of [['show', original], ['close', dismiss]] as const) {
      if (descriptor) Object.defineProperty(HTMLDialogElement.prototype, name, descriptor);
      else Reflect.deleteProperty(HTMLDialogElement.prototype, name);
    }
  }
});

it('commits only a complete goal, cancels invalid input and resumes a session without resetting it', async () => {
  const change = vi.fn();
  await act(async () => root.render(
    <WritingGoals value={{...defaultSettings, sessionClosed: true, sessionGoal: 42, sessionWords: 56,
      sessionWrittenChapters: ['scene']}} onChange={change} />,
  ));
  const input = host.querySelectorAll<HTMLInputElement>('.goal-field input')[1];
  const edit = (value: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const press = (key: string) => act(async () => {
    input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  });
  expect(host.querySelector('progress')?.value).toBe(42);
  expect(host.querySelector('.session-reached')?.textContent).toBe('Objectif atteint');
  input.focus();
  await edit('1.5');
  await press('Enter');
  expect(input.getAttribute('aria-invalid')).toBe('true');
  await press('Escape');
  expect(input.value).toBe('42');
  await edit('');
  await edit('150');
  expect(change).not.toHaveBeenCalled();
  await press('Enter');
  await act(async () => input.blur());
  expect(change).toHaveBeenCalledExactlyOnceWith({sessionGoal: 150});
  input.focus();
  await edit('');
  await act(async () => input.blur());
  expect(change).toHaveBeenLastCalledWith({sessionGoal: undefined});
  const resume = [...host.querySelectorAll('button')].find(b => b.textContent === 'Reprendre la séance')!;
  await act(async () => resume.click());
  expect(change).toHaveBeenLastCalledWith({sessionClosed: false});
});
