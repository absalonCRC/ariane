// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { WritingCounter } from '../src/components/WritingCounter';
import { EXIT_DURATION } from '../src/components/Presence';
import { durations } from '../src/timer/pomodoro';
import { ControlHints } from '../src/components/ControlHints';

it('keeps the target in the expanded counter and bounds its left-to-right gradient fill', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const render = async (words: number, showSceneGoal = true) => {
    await act(async () => root.render(
      <WritingCounter
        words={words}
        characters={0}
        lines={0}
        notes={2}
        notesStatus="ready"
        mode="words"
        sceneGoal={450}
        onSceneGoalChange={async () => {}}
        showSceneGoal={showSceneGoal}
        onChange={() => {}}
      />,
    ));
  };
  try {
    await render(225);
    const counter = host.querySelector<HTMLButtonElement>('.counter-value')!;
    expect(counter.textContent).toContain('2 notes');
    expect(counter.textContent).not.toContain('450');
    expect(host.querySelector('.counter-choices')?.hasAttribute('inert')).toBe(true);
    expect(counter.getAttribute('aria-label')).toContain('Objectif : 450 mots');
    await act(async () => counter.click());
    expect(host.querySelector('.counter-goal-button')?.textContent).toBe('450 mots');
    expect(host.querySelector('.counter-goal-button')?.getAttribute('aria-description')).toContain(
      'Encore 225 mots',
    );
    expect(host.querySelector<SVGRectElement>('.counter-scene-progress')?.style.width).toBe('50%');
    await render(449);
    expect(host.querySelector('.counter-goal-button')?.getAttribute('data-tooltip')).toContain(
      'Encore 1 mot',
    );
    await render(900);
    expect(counter.getAttribute('aria-label')).toContain('Objectif atteint');
    expect(host.querySelector<SVGRectElement>('.counter-scene-progress')?.style.width).toBe('100%');
    await render(0, false);
    expect(host.querySelector<SVGRectElement>('.counter-scene-progress')?.style.width).toBe('0%');
    expect(counter.getAttribute('aria-label')).toContain('Objectif : 450 mots');
    expect(host.querySelector('.writing-counter')?.getAttribute('data-show-scene-goal')).toBe('false');
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it('edits and saves a scene goal through the counter', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const save = vi.fn().mockResolvedValue(undefined);
  try {
    await act(async () => root.render(
      <WritingCounter words={100} characters={0} lines={0} notes={0} notesStatus="ready"
        mode="words" sceneGoal={450} sceneKey="project:scene"
        onSceneGoalChange={save} onChange={() => {}} />,
    ));
    await act(async () => host.querySelector<HTMLButtonElement>('.counter-value')!.click());
    await act(async () => host.querySelector<HTMLButtonElement>('.counter-goal-button')!.click());
    const input = host.querySelector<HTMLInputElement>('.counter-goal-editor input')!;
    expect(document.activeElement).toBe(input);
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '600');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    vi.useFakeTimers();
    await act(async () => host.querySelector('form')!.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    ));
    expect(save).toHaveBeenCalledWith(600, 'words');
    const closingForm = input.closest('form')!;
    expect(closingForm.closest('[inert][aria-hidden="true"]')).not.toBeNull();
    expect(document.activeElement).toBe(host.querySelector('.counter-goal-button'));
    await act(async () => vi.advanceTimersByTime(EXIT_DURATION));
    expect(host.querySelector('.counter-goal-editor')).toBeNull();
  } finally {
    vi.useRealTimers();
    await act(async () => root.unmount());
    host.remove();
  }
});

it('keeps adjacent buttons stationary until a pointer click is delivered', async () => {
  (
    globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  const search = vi.fn();
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
    setTimeout(callback, 0),
  );
  vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
  try {
    await act(async () => {
      root.render(
        <div className="bottom-controls">
          <WritingCounter
            words={4}
            characters={20}
            lines={2}
            notes={0}
            notesStatus="ready"
            mode="words"
            onChange={() => {}}
          />
          <button onClick={search}>Recherche</button>
        </div>,
      );
    });
    const counter = host.querySelector<HTMLButtonElement>('.counter-value')!;
    const searchButton = host.querySelector<HTMLButtonElement>('.bottom-controls > button')!;
    await act(async () => counter.focus());
    expect(counter.getAttribute('aria-expanded')).toBe('true');
    await act(async () => {
      searchButton.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
      searchButton.focus();
    });
    expect(counter.getAttribute('aria-expanded')).toBe('true');
    await act(async () => {
      searchButton.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }));
      searchButton.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(search).toHaveBeenCalledOnce();
    expect(counter.getAttribute('aria-expanded')).toBe('false');
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it('offers icon-only count modes with accessible labels and tooltips', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.useFakeTimers();
  localStorage.removeItem('ariane.pomodoro.v1');
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  function Harness() {
    const [mode, setMode] = useState<'characters' | 'words' | 'lines'>('words');
    return (
      <>
        <ControlHints />
        <WritingCounter
          words={4}
          characters={20}
          lines={2}
          notes={0}
          notesStatus="ready"
          mode={mode}
          onChange={setMode}
        />
      </>
    );
  }
  try {
    await act(async () => root.render(<Harness />));
    const trigger = host.querySelector<HTMLButtonElement>('.counter-value')!;
    await act(async () => trigger.click());
    const modes = [...host.querySelectorAll<HTMLButtonElement>('.counter-mode')];
    expect(modes.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Caractères', 'Mots', 'Lignes',
    ]);
    expect(modes.every((button) => !button.textContent && button.querySelector('svg'))).toBe(true);
    expect(modes[1].getAttribute('aria-pressed')).toBe('true');
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
      modes[0].focus();
      vi.advanceTimersByTime(0);
    });
    expect(document.querySelector('.control-hint')?.textContent).toBe('Caractères');
    await act(async () => modes[0].click());
    expect(modes[0].getAttribute('aria-pressed')).toBe('true');
    expect(trigger.textContent).toContain('20 caractères');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    localStorage.removeItem('ariane.pomodoro.v1');
    vi.useRealTimers();
  }
});

it('offers only count modes in focus and restores the timer and goal on exit', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  localStorage.removeItem('ariane.pomodoro.v1');
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  function Harness({ modeOnly }: { modeOnly: boolean }) {
    const [mode, setMode] = useState<'characters' | 'words' | 'lines'>('words');
    return (
      <WritingCounter
        words={4}
        characters={20}
        lines={2}
        notes={2}
        notesStatus="ready"
        mode={mode}
        modeOnly={modeOnly}
        onChange={setMode}
        sceneGoal={450}
        onSceneGoalChange={async () => {}}
      />
    );
  }
  try {
    await act(async () => root.render(<Harness modeOnly={false} />));
    const value = host.querySelector<HTMLButtonElement>('.counter-value')!;
    await act(async () => {
      value.click();
      host.querySelector<HTMLButtonElement>('[aria-label="Démarrer le minuteur"]')!.click();
    });
    await act(async () => root.render(<Harness modeOnly />));
    expect(value.textContent).toBe('4 mots');
    expect(value.getAttribute('aria-label')).toBe('4 mots · Ouvrir la barre');
    expect(host.querySelector('.counter-scene-progress')).toBeNull();
    const choices = host.querySelector('.counter-choices')!;
    expect(choices.getAttribute('aria-label')).toBe('Compteur');
    const modes = Array.from(choices.querySelectorAll('button'));
    expect(modes.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Caractères', 'Mots', 'Lignes',
    ]);
    await act(async () => modes[2].click());
    expect(value.textContent).toBe('2 lignes');
    expect(value.getAttribute('aria-expanded')).toBe('false');

    await act(async () => root.render(<Harness modeOnly={false} />));
    expect(value.textContent).toContain('2 lignes · 2 notes');
    expect(host.querySelector('.counter-scene-progress')).not.toBeNull();
    expect(choices.querySelector('[aria-label="Mettre le minuteur en pause"]')).not.toBeNull();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    localStorage.removeItem('ariane.pomodoro.v1');
  }
});

it('tints the active timer through each phase and preserves its progress while paused', async () => {
  (
    globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  const start = new Date('2026-11-02T12:00:00Z').getTime();
  vi.setSystemTime(start);
  localStorage.removeItem('ariane.pomodoro.v1');
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    await act(async () => {
      root.render(
        <WritingCounter
          words={4}
          characters={20}
          lines={2}
          notes={0}
          notesStatus="ready"
          mode="words"
          onChange={() => {}}
        />,
      );
    });
    const capsule = host.querySelector<HTMLDivElement>('.writing-counter')!;
    const hue = () => capsule.style.getPropertyValue('--timer-hue');
    const advanceTo = async (time: number) => {
      await act(async () => {
        vi.setSystemTime(time);
        document.dispatchEvent(new Event('visibilitychange'));
      });
    };
    expect(capsule.dataset.timerActive).toBe('false');
    expect(hue()).toBe('');
    await act(async () => host.querySelector<HTMLButtonElement>('.counter-value')!.focus());
    await act(async () =>
      host.querySelector<HTMLButtonElement>('[aria-label="Démarrer le minuteur"]')!.click(),
    );
    const play = host.querySelector<HTMLButtonElement>('.pomodoro-action')!;
    expect(document.activeElement).toBe(play);
    expect(capsule.dataset.timerActive).toBe('true');
    expect(hue()).toBe('8deg');
    await advanceTo(start + durations.focus / 2);
    expect(hue()).toBe('74deg');
    await act(async () =>
      host.querySelector<HTMLButtonElement>('[aria-label="Mettre le minuteur en pause"]')!.click(),
    );
    const resume = start + durations.focus / 2 + 600_000;
    await advanceTo(resume);
    expect(capsule.dataset.timerActive).toBe('true');
    expect(hue()).toBe('74deg');
    expect(host.querySelector('[role="timer"]')?.getAttribute('aria-label')).toContain(
      '12:30 en pause',
    );
    expect(host.querySelector('[aria-label="Démarrer le minuteur"]')).toBeNull();
    await act(async () =>
      host.querySelector<HTMLButtonElement>('[aria-label="Reprendre le minuteur"]')!.click(),
    );
    expect(host.querySelector('[aria-label="Mettre le minuteur en pause"]')).not.toBeNull();
    await advanceTo(resume + durations.focus / 2 - 1000);
    expect(parseFloat(hue())).toBeGreaterThan(139);
    await advanceTo(resume + durations.focus / 2);
    expect(hue()).toBe('8deg');
    expect(capsule.textContent).toContain('pause 05:00');
    const reset = host.querySelector<HTMLButtonElement>(
      '[aria-label="Recommencer le cycle Pomodoro"]',
    )!;
    // On a WebKit click the previous button blurs without focusing its neighbour.
    await act(async () => {
      reset.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
      play.blur();
      reset.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }));
      reset.click();
      vi.advanceTimersByTime(50);
    });
    expect(capsule.dataset.timerActive).toBe('false');
    expect(document.activeElement).toBe(reset);
    expect(capsule.dataset.open).toBe('true');
    expect(hue()).toBe('');
  } finally {
    await act(async () => root.unmount());
    host.remove();
    localStorage.removeItem('ariane.pomodoro.v1');
    vi.useRealTimers();
  }
});

it('previews the chosen scope, preserves a failed draft and removes only the saved goal', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const save = vi.fn().mockRejectedValueOnce(new Error('échec')).mockResolvedValue(undefined);
  const onError = vi.fn();
  const read = vi.fn((unit: string) => unit === 'chapters' ? 3 : 125);
  try {
    await act(async () => root.render(
      <WritingCounter words={700} characters={2830} lines={12} notes={0} mode="words"
        notesStatus="ready" onChange={() => {}} sceneGoal={250} sceneGoalCount={125}
        readGoalCount={read} onSceneGoalChange={save} onSceneGoalError={onError} />,
    ));
    const trigger = host.querySelector<HTMLButtonElement>('.counter-value')!;
    const goal = host.querySelector<HTMLButtonElement>('.counter-goal-button')!;
    expect(read).not.toHaveBeenCalled();
    await act(async () => trigger.focus());
    await act(async () => trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })));
    expect(document.activeElement).toBe(goal);
    await act(async () => goal.click());
    const form = host.querySelector('form')!;
    const select = form.querySelector('select')!;
    const input = form.querySelector('input')!;
    const preview = form.querySelector('[role=status]')!;
    expect(preview.textContent).toContain('125 / 250 mots');
    expect(preview.textContent).toMatch(/50\s*%/);
    await act(async () => {
      select.value = 'chapters';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(form.querySelector('h2')?.textContent).toBe('Objectif de séance');
    const fill = (value: string) => act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await fill('-1');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(form.querySelector<HTMLButtonElement>('[type=submit]')!.disabled).toBe(true);
    await fill('2');
    expect(preview.textContent).toContain('3 / 2 chapitres');
    expect(preview.textContent).toContain('Objectif atteint');
    expect(read.mock.calls).toEqual([['words'], ['chapters']]);
    expect(save).not.toHaveBeenCalled();
    await act(async () => form.requestSubmit());
    expect(save).toHaveBeenCalledWith(2, 'chapters');
    expect(onError).toHaveBeenCalledOnce();
    expect(input.value).toBe('2');
    expect(select.value).toBe('chapters');
    expect(document.activeElement).toBe(input);
    await act(async () => form.querySelector<HTMLButtonElement>('.remove-goal')!.click());
    expect(save).toHaveBeenLastCalledWith(0, 'words');
    expect(document.activeElement).toBe(goal);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it('ignores a late goal save after changing scene, including a return to the same scene', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  let finish!: () => void;
  const save = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
  const render = (scene: string) => act(async () => root.render(
    <WritingCounter words={80} characters={350} lines={3} notes={0} mode="words"
      notesStatus="ready" onChange={() => {}} sceneGoal={120} sceneKey={scene}
      onSceneGoalChange={save} />,
  ));
  try {
    await render('a');
    const goal = host.querySelector<HTMLButtonElement>('.counter-goal-button')!;
    await act(async () => host.querySelector<HTMLButtonElement>('.counter-value')!.click());
    await act(async () => goal.click());
    await act(async () => {
      host.querySelector('form')!.requestSubmit();
      host.querySelector('form')!.requestSubmit();
    });
    expect(save).toHaveBeenCalledOnce();
    await render('b');
    await render('a');
    await act(async () => host.querySelector<HTMLButtonElement>('.counter-value')!.click());
    await act(async () => goal.click());
    const input = host.querySelector('input')!;
    await act(async () => input.focus());
    await act(async () => finish());
    expect(goal.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(input);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it('retracts the tools when search opens without losing a pending goal error or moving focus', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const onError = vi.fn();
  let reject!: (error: Error) => void;
  const save = vi.fn(() => new Promise<void>((_, failure) => { reject = failure; }));
  const render = (searching: boolean) => act(async () => root.render(
    <>
      <WritingCounter words={50} characters={260} lines={2} notes={0} mode="words"
        notesStatus="ready" onChange={() => {}} sceneGoal={200} sceneKey="project:page"
        showSceneGoal={!searching} onSceneGoalError={onError} onSceneGoalChange={save} />
      <input type="search" />
    </>,
  ));
  try {
    await render(false);
    const counter = host.querySelector<HTMLButtonElement>('.counter-value')!;
    const path = host.querySelector('.writing-capsule path')!;
    await act(async () => counter.click());
    await act(async () => host.querySelector<HTMLButtonElement>('.counter-goal-button')!.click());
    await act(async () => host.querySelector('form')!.requestSubmit());
    await render(true);
    const search = host.querySelector<HTMLInputElement>('[type=search]')!;
    await act(async () => search.focus());
    expect(counter.getAttribute('aria-expanded')).toBe('false');
    expect(host.querySelector('.counter-choices')?.hasAttribute('inert')).toBe(true);
    const progress = host.querySelector<SVGRectElement>('.counter-scene-progress')!;
    const clip = host.querySelector('clipPath')!;
    expect(clip.querySelector('use')?.getAttribute('href')).toBe('#' + path.id);
    expect(progress.getAttribute('clip-path')).toBe('url(#' + clip.id + ')');
    expect(progress.getAttribute('fill')).toBe('url(#' + host.querySelector('linearGradient')!.id + ')');
    const feather = host.querySelector('.writing-capsule filter')!;
    expect(progress.getAttribute('filter')).toBe('url(#' + feather.id + ')');
    expect(feather.querySelector('feGaussianBlur')?.getAttribute('stdDeviation')).toMatch(/^[1-9]\d* 0$/);
    expect(progress.style.width).toBe('25%');
    const error = new Error('Dossier indisponible');
    await act(async () => reject(error));
    expect(onError).toHaveBeenCalledExactlyOnceWith(error);
    expect(document.activeElement).toBe(search);
    await render(false);
    expect(host.querySelector('.writing-capsule path')).toBe(path);
    expect(host.querySelector('.counter-goal-button')?.getAttribute('aria-disabled')).toBe('false');
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it('laisse le temps de revenir sur la capsule et garde le zéro documentaire accessible', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.useFakeTimers();
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(
      <WritingCounter words={4} characters={20} lines={1} notes={0} notesStatus="ready"
        mode="words" onChange={() => {}} />,
    ));
    const button = host.querySelector<HTMLButtonElement>('.counter-value')!;
    expect(button.textContent).toBe('4 mots');
    expect(button.getAttribute('aria-label')).toContain('0 notes');
    await act(async () => button.dispatchEvent(new MouseEvent('pointerover', { bubbles: true })));
    expect(button.getAttribute('aria-expanded')).toBe('true');
    host.dispatchEvent(new Event('pointerleave'));
    await act(async () => vi.advanceTimersByTime(100));
    host.dispatchEvent(new Event('pointerenter'));
    await act(async () => vi.advanceTimersByTime(150));
    expect(button.getAttribute('aria-expanded')).toBe('true');
    host.dispatchEvent(new Event('pointerleave'));
    await act(async () => vi.advanceTimersByTime(150));
    expect(button.getAttribute('aria-expanded')).toBe('false');
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.useRealTimers();
  }
});
