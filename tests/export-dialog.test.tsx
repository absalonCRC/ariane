// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import type { Project, Section } from '../src/contracts/project';
import { Export } from '../src/export/Export';
import { useExport } from '../src/export/useExport';

it('previews included scenes or the whole selected branch and guards empty exports', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const { show, close } = HTMLDialogElement.prototype;
  HTMLDialogElement.prototype.show = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const chapter: Section = {
    id: 'one',
    title: 'Sur la digue',
    kind: 'chapter',
    parent: null,
    text: '',
    position: 0,
    revision: 0,
    synopsis: '',
    status: '',
    goal: 0,
  };
  const scene: Section = { ...chapter, id: 'a', title: 'Le port', parent: 'one', kind: 'scene' };
  const project: Project = {
    path: 'test',
    name: 'Les îles',
    settings: {},
    recovered: false,
    sections: [
      chapter,
      scene,
      { ...scene, id: 'b', included: false },
      { ...scene, id: 'c', trashed: true },
      { ...chapter, id: 'empty', title: 'Épilogue' },
    ],
  };
  function Preview({ active }: { active: string | null }) {
    const job = useExport();
    return <Export project={project} active={active} job={job} flush={vi.fn()} onClose={vi.fn()} />;
  }
  try {
    await act(async () => root.render(<Preview active="one" />));
    const summary = host.querySelector('[role="status"]')!;
    const scope = host.querySelector('select')!;
    const submit = host.querySelector<HTMLButtonElement>('.primary')!;
    expect(summary.textContent).toContain('Les îles');
    expect(summary.textContent).toContain('1 scène');
    expect(submit.disabled).toBe(false);
    await act(async () => {
      scope.value = 'section';
      scope.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(summary.textContent).toContain('Sur la digue');
    expect(summary.textContent).toContain('2 scènes');
    await act(async () => root.render(<Preview active="empty" />));
    expect(submit.disabled).toBe(true);
    expect(host.textContent).toContain('Aucun texte inclus');
    await act(async () => root.render(<Preview active={null} />));
    expect(scope.value).toBe('project');
    expect(summary.textContent).toContain('Les îles');
    expect(submit.disabled).toBe(false);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    HTMLDialogElement.prototype.show = show;
    HTMLDialogElement.prototype.close = close;
    vi.unstubAllGlobals();
  }
});
