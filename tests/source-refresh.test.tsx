// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import type { Source } from '../src/contracts/sources';
import { useWorkspace } from '../src/app/useWorkspace';
const request = vi.hoisted(() => vi.fn());
vi.mock('../src/platform/client', () => ({ request, native: false }));

it('keeps suggestions when only paragraph coordinates change and refreshes changed inputs', async () => {
  (
    globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  request.mockImplementation(async (command: string) =>
    command === 'bootstrap'
      ? null
      : command === 'suggest'
        ? [{ id: 'toulouse', title: 'Toulouse', matched: 'toulouse', score: 100 }]
        : [],
  );
  let workspace!: ReturnType<typeof useWorkspace>;
  function Harness() {
    workspace = useWorkspace();
    return null;
  }
  const root = createRoot(document.createElement('div'));
  try {
    await act(async () => root.render(<Harness />));
    await act(async () =>
      workspace.activate({
        path: 'fixture',
        name: 'Test',
        settings: {},
        sections: [
          {
            id: 's',
            parent: null,
            kind: 'scene',
            title: 'Texte',
            text: 'Toulouse',
            revision: 0,
            position: 0,
            synopsis: '',
            status: '',
            goal: 0,
          },
        ],
        recovered: false,
      }),
    );
    const visible = {
      text: 'Toulouse',
      from: 0,
      allowEnd: false,
      paragraphs: [{ line: 1, text: 'Toulouse', top: 100, from: 0 }],
    };
    await act(async () => workspace.onVisible(visible));
    await act(async () => vi.advanceTimersByTimeAsync(100));
    const suggestions = () => request.mock.calls.filter(([command]) => command === 'suggest');
    expect(suggestions()).toHaveLength(1);
    await act(async () =>
      workspace.setSources([
        { id: 'toulouse', title: 'Toulouse', matched: 'toulouse', score: 100 } as Source,
      ]),
    );
    expect(workspace.groups[0].top).toBe(100);
    await act(async () =>
      workspace.onVisible({ ...visible, paragraphs: [{ ...visible.paragraphs[0], top: 90 }] }),
    );
    await act(async () => vi.advanceTimersByTimeAsync(100));
    expect(suggestions()).toHaveLength(1);
    expect(workspace.groups[0].top).toBe(90);
    await act(async () =>
      workspace.onVisible({ ...visible, paragraphs: [{ ...visible.paragraphs[0], top: -50 }] }),
    );
    expect(workspace.groups[0].top).toBe(-50); // No viewport clamping: the label leaves with its passage.
    await act(async () =>
      workspace.onVisible({
        ...visible,
        paragraphs: [{ line: 2, text: 'Autre passage', top: 100, from: 0 }],
      }),
    );
    expect(workspace.groups).toHaveLength(0); // Never reattach Toulouse to unrelated text.
    await act(async () => workspace.onVisible({ ...visible, allowEnd: true }));
    await act(async () => vi.advanceTimersByTimeAsync(100));
    expect(suggestions()).toHaveLength(1);
    workspace.p!.sections[0].text = 'Lyon';
    await act(async () => workspace.onVisible({ ...visible, text: 'Lyon' }));
    await act(async () => vi.advanceTimersByTimeAsync(100));
    expect(suggestions()).toHaveLength(2);
    await act(async () => workspace.setSourceVersion((v) => v + 1));
    await act(async () => vi.advanceTimersByTimeAsync(100));
    expect(suggestions()).toHaveLength(3);
  } finally {
    await act(async () => root.unmount());
    vi.useRealTimers();
  }
});

it('shows the same detected source beside every matching line', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.useFakeTimers();
  request.mockImplementation(async (command: string) => command === 'bootstrap' ? null : command === 'suggest'
    ? [{ id: 'elise', title: 'Élise Martin', aliases: [], matched: 'elise martin', score: 100 }]
    : []);
  let workspace!: ReturnType<typeof useWorkspace>;
  function Harness() { workspace = useWorkspace(); return null; }
  const root = createRoot(document.createElement('div'));
  const text = 'Élise Martin arrive.\nÉlise Martin repart.';
  try {
    await act(async () => root.render(<Harness />));
    await act(async () => workspace.activate({ path: 'fixture', name: 'Test', settings: {}, recovered: false,
      sections: [{ id: 's', parent: null, kind: 'scene', title: 'Texte', text, revision: 0,
        position: 0, synopsis: '', status: '', goal: 0 }] }));
    await act(async () => workspace.onVisible({ text, from: 0, allowEnd: true, paragraphs: [
      { line: 1, text: 'Élise Martin arrive.', from: 0, top: 100 },
      { line: 2, text: 'Élise Martin repart.', from: 21, top: 300 },
    ] }));
    await act(async () => vi.advanceTimersByTimeAsync(100));
    expect(workspace.groups.map(group => ({ top: group.top, ids: group.sources.map(source => source.id) })))
      .toEqual([{ top: 100, ids: ['elise'] }, { top: 300, ids: ['elise'] }]);
    const secondId = workspace.groups[1].id;
    const updated = `Avant ${text}`;
    workspace.p!.sections[0].text = updated;
    await act(async () => workspace.onVisible({ text: updated, from: 0, allowEnd: true, paragraphs: [
      { line: 1, text: 'Avant Élise Martin arrive.', from: 0, top: 100 },
      { line: 2, text: 'Élise Martin repart.', from: 27, top: 300 },
    ] }));
    await act(async () => vi.advanceTimersByTimeAsync(100));
    expect(workspace.groups[1].id).toBe(secondId);
    expect(workspace.groups[1].anchor?.from).toBe(27);
  } finally {
    await act(async () => root.unmount());
    vi.useRealTimers();
  }
});
