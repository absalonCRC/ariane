// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { WorkspaceMargin } from '../src/app/writing/WorkspaceMargin';
import type { Annotation } from '../src/contracts/annotations';
import type { Project, Section } from '../src/contracts/project';
import { defaultSettings } from '../src/contracts/settings';
import type { EditorHandle, VisibleText } from '../src/editor/types';
import type { MemoryController } from '../src/enrichment/useMemory';
import { useInlineAnnotations } from '../src/project/useInlineAnnotations';
import { useDocumentaryRail } from '../src/sources/margin/useDocumentaryRail';

const request = vi.hoisted(() => vi.fn());
vi.mock('../src/platform/client', () => ({ request, native: true }));

it('saves direct margin input against the hovered line and restores it when reopened', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const scene = {
    id: 'scene',
    kind: 'scene',
    title: 'Scène',
    parent: null,
    position: 0,
    revision: 4,
    text: 'Le vent.\n\nLe phare.',
    synopsis: '',
    status: '',
    goal: 0,
  } satisfies Section;
  const project: Project = {
    path: '/demo',
    activeBranch: 'main',
    name: 'Démo',
    sections: [scene],
    settings: {},
    recovered: false,
  };
  const viewport: VisibleText = {
    text: scene.text,
    from: 0,
    allowEnd: true,
    bounds: { top: 100, bottom: 450, right: 700 },
    paragraphs: [
      { line: 1, text: 'Le vent.', top: 150, marginAnchor: { section: 'scene', from: 0, to: 8 } },
      {
        line: 3,
        text: 'Le phare.',
        top: 230,
        marginAnchor: { section: 'scene', from: 10, to: 19 },
      },
    ],
  };
  const captureMarginLine = vi.fn<NonNullable<EditorHandle['captureMarginLine']>>(
    (anchor, text) => ({ ...anchor, text, margin: true, original: scene.text, requestId: 'note' }),
  );
  const editor = {
    current: {
      captureMarginLine,
      focus: vi.fn(),
      highlightMarginMatch: vi.fn(),
    } as unknown as EditorHandle,
  };
  const flush = vi.fn(async () => {});
  const doc = {
    ref: { current: project },
    flush,
    generation: 1,
    status: 'saved' as const,
    registerTagFlusher: () => () => {},
  };
  const fail = vi.fn();
  const noop = vi.fn();
  const memory = { top: null } as MemoryController;
  let saved: Annotation | null = null;
  request.mockImplementation(async (command, args) => {
    if (command === 'addAnnotation') {
      saved = {
        margin: args.margin,
        id: args.requestId,
        note: args.note,
        offset: args.from,
        sceneRevision: args.revision,
        section: args.section,
        quote: scene.text.slice(args.from, args.to),
        before: '',
        after: '',
        done: false,
        created: '',
        revision: 0,
      };
      return saved;
    }
    return command === 'annotations' && saved ? [saved] : [];
  });
  function Harness({ hidden = false }: { hidden?: boolean }) {
    const { tools } = useInlineAnnotations(project, doc, fail);
    const rail = useDocumentaryRail({
      project,
      active: 'scene',
      continuous: false,
      pinSection: undefined,
      sourceVersion: 0,
      card: null,
      activity: { record: noop },
      bounds: viewport.bounds,
      groups: [],
      sourceCatalog: [],
      memory,
      groupOpen: null,
      setGroupOpen: noop,
    });
    return (
      <WorkspaceMargin
        rail={rail}
        annotationTools={tools}
        viewport={viewport}
        settings={defaultSettings}
        hidden={hidden}
        words={4}
        annotationsOpen={false}
        reader={null}
        memory={memory}
        editor={editor}
        fail={fail}
        read={noop}
        cite={noop}
        card={null}
        setCard={noop}
        setSurface={noop}
      />
    );
  }
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<Harness />));
    const buttons = [...host.querySelectorAll<HTMLButtonElement>('.margin-annotation-add')];
    expect(buttons).toHaveLength(2);
    const margin = host.querySelector('.source-margin')!;
    await act(async () =>
      margin.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientY: 233 })),
    );
    expect(buttons.map((button) => button.dataset.hovered)).toEqual(['false', 'true']);
    await act(async () => buttons[1].click());
    expect(captureMarginLine).toHaveBeenCalledWith(
      viewport.paragraphs[1].marginAnchor,
      'Le phare.',
    );
    const field = host.querySelector('textarea')!;
    expect(document.activeElement).toBe(field);
    expect(host.querySelector('form, dialog, .annotation-margin')).toBeNull();
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(
        field,
        'Préciser sa couleur.',
      );
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => field.blur());
    expect(flush).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith('addAnnotation', {
      projectPath: '/demo',
      branch: 'main',
      requestId: 'note',
      margin: true,
      section: 'scene',
      revision: 4,
      from: 10,
      to: 19,
      note: 'Préciser sa couleur.',
    });
    expect(host.querySelector('textarea')).toBeNull();
    expect(host.querySelector('.margin-annotation-content p')?.textContent).toBe(
      'Préciser sa couleur.',
    );
    await act(async () => root.render(<Harness hidden />));
    expect(host.querySelector('.source-margin')).toBeNull();
    await act(async () => root.render(<Harness key="reopened" />));
    expect(host.querySelector('.margin-annotation-content p')?.textContent).toBe(
      'Préciser sa couleur.',
    );
    expect(fail).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
