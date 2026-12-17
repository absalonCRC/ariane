// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { Annotations, type AnnotationInput } from '../src/project/AnnotationMargin';
import { captureAnchor } from '../src/project/annotations';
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
    if (command === 'updateAnnotation' && saved) {
      saved = { ...saved, note: args.note, revision: saved.revision + 1 };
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
      activity: { record: noop },
      bounds: viewport.bounds,
      groups: [],
      sourceCatalog: [],
      memory,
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
    const edit = () =>
      host.querySelector<HTMLButtonElement>('.margin-annotation-content p button')!;
    await act(async () => edit().click());
    const change = async (value: string) => {
      const field = host.querySelector('textarea')!;
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(
          field,
          value,
        );
        field.dispatchEvent(new Event('input', { bubbles: true }));
      });
      return field;
    };
    const cancelled = await change('Ignorer');
    await act(async () =>
      cancelled.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })),
    );
    expect(edit().textContent).toBe('Préciser sa couleur.');
    expect(request.mock.calls.filter(([cmd]) => cmd === 'updateAnnotation')).toHaveLength(0);
    await act(async () => edit().click());
    const revised = await change('Une lumière verte.');
    request.mockRejectedValueOnce(new Error('Disque indisponible'));
    await act(async () => revised.blur());
    expect(fail).toHaveBeenCalledTimes(1);
    expect(host.querySelector('textarea')?.value).toBe('Une lumière verte.');
    fail.mockClear();
    revised.focus();
    // Returning focus to CodeMirror fires blur before React removes the textarea.
    vi.mocked(editor.current.focus).mockImplementation(() => revised.blur());
    await act(async () =>
      revised.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })),
    );
    expect(edit().textContent).toBe('Une lumière verte.');
    expect(request).toHaveBeenCalledWith('updateAnnotation', {
      id: 'note',
      projectPath: '/demo',
      branch: 'main',
      note: 'Une lumière verte.',
      revision: 0,
      done: false,
    });
    expect(request.mock.calls.filter(([cmd]) => cmd === 'updateAnnotation')).toHaveLength(2);
    expect(fail).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it('revalide le passage avant de rattacher une note après une récupération', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const scene: Section = {
    id: 's',
    kind: 'scene',
    title: 'Le pont',
    position: 0,
    parent: null,
    synopsis: '',
    status: '',
    goal: 0,
    text: 'Élise revint.',
    revision: 3,
  };
  const entry: Annotation = {
    ...captureAnchor(scene, 0, scene.text.length),
    id: 'a',
    created: '',
    revision: 1,
    done: false,
    margin: true,
    note: 'Relire',
  };
  const restored = { ...scene, text: scene.text + ' La cloche sonna.', revision: 4 };
  const project: Project = {
    name: 'Recette',
    path: '/demo',
    settings: {},
    activeBranch: 'main',
    sections: [restored],
    recovered: false,
  };
  const ref = { current: project };
  const workspace: AnnotationInput = {
    p: project,
    editor: { current: null },
    beginReaderRequest: () => () => true,
    annotationTarget: null,
    doc: {
      ref,
      flush: vi.fn(async () => {}),
      subscribeEdits: () => () => {},
    } as unknown as AnnotationInput['doc'],
    setAnnotationTarget: vi.fn(),
    setAnnotationsOpen: vi.fn(),
    locateSourceMatch: vi.fn(),
  };
  request.mockReset().mockResolvedValueOnce([entry]);
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const retry = () => host.querySelector<HTMLButtonElement>('.annotation-recovery button');
  try {
    await act(async () =>
      root.render(
        <Annotations
          workspace={workspace}
          recorder={{ current: null }}
          branch="main"
          left={10}
          width={330}
          onDocument={vi.fn()}
          onManage={vi.fn()}
        />,
      ),
    );
    expect(retry()?.textContent).toBe('Rattacher à cet extrait');
    expect(request).toHaveBeenCalledTimes(1);
    ref.current = { ...project, sections: [{ ...restored, text: 'Nouveau texte.' }] };
    await act(async () => retry()!.click());
    expect(host.querySelector('[role=alert]')?.textContent).toContain('Le passage a changé');
    expect(request).toHaveBeenCalledTimes(1);
    ref.current = project;
    const selection = captureAnchor(restored, 0, scene.text.length);
    request.mockResolvedValueOnce({ ...entry, ...selection, revision: 2 });
    await act(async () => retry()!.click());
    expect(request).toHaveBeenLastCalledWith('passageAnnotation', {
      projectPath: '/demo',
      branch: 'main',
      id: 'a',
      action: { kind: 'reattach', revision: 1, selection, destination: false },
    });
    expect(retry()).toBeNull();
    expect(host.querySelector('.annotation-quote:enabled')).toBeTruthy();
    expect(host.querySelector('[role=alert]')).toBeNull();
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it('resumes a panel draft only for its passage and protects a newer note revision', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const scene: Section = {
    id: 's',
    title: 'La berge',
    text: 'Sur le pont.',
    kind: 'scene',
    position: 0,
    revision: 1,
    parent: null,
    goal: 0,
    synopsis: '',
    status: '',
  };
  const item: Annotation = {
    ...captureAnchor(scene, 0, 3),
    id: 'note',
    created: '',
    revision: 2,
    done: false,
    note: 'Relire',
  };
  const project: Project = {
    path: '/test',
    name: 'SYNTHÉTIQUE',
    activeBranch: 'draft',
    settings: {},
    sections: [scene],
    recovered: false,
  };
  const target = {
    section: 's',
    from: 0,
    to: 3,
    text: 'Sur',
    original: scene.text,
    requestId: 'synthetic',
  };
  const focus = vi.fn();
  const workspace: AnnotationInput = {
    p: project,
    doc: {
      ref: { current: project },
      subscribeEdits: () => () => {},
      flush: vi.fn(),
    } as unknown as AnnotationInput['doc'],
    editor: { current: { focus } as unknown as EditorHandle },
    beginReaderRequest: () => () => true,
    annotationTarget: target,
    annotationDrafts: new Map(),
    setAnnotationTarget: vi.fn(),
    setAnnotationsOpen: vi.fn(),
    locateSourceMatch: vi.fn(),
  };
  const host = document.body.appendChild(document.createElement('div')),
    root = createRoot(host);
  const show = () =>
    act(async () =>
      root.render(
        <Annotations
          workspace={workspace}
          recorder={{ current: null }}
          branch="draft"
          left={10}
          width={330}
          onDocument={vi.fn()}
          onManage={vi.fn()}
        />,
      ),
    );
  const hide = () => act(async () => root.render(null));
  const el = (sel: string) => host.querySelector<HTMLButtonElement>(sel)!;
  const note = () => host.querySelector<HTMLTextAreaElement>('textarea')!;
  const type = (value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(
        note(),
        value,
      );
      note().dispatchEvent(new Event('input', { bubbles: true }));
    });
  const click = (sel: string) => act(async () => el(sel).click());
  const escape = () =>
    act(async () => {
      note().dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
      );
    });
  request.mockReset().mockResolvedValue([item]);
  try {
    await show();
    await type('Préciser le lieu');
    await escape();
    expect(workspace.setAnnotationsOpen).toHaveBeenCalledWith(false);
    expect(focus).toHaveBeenCalledOnce();
    await hide();
    workspace.annotationTarget = { ...target, from: 7, to: 11, text: 'pont' };
    await show();
    expect(note().value).toBe('');
    expect(el('.annotation-draft').textContent).toContain('Préciser le lieu');
    await click('.annotation-draft');
    expect(workspace.setAnnotationTarget).toHaveBeenCalledWith(target);
    workspace.annotationTarget = target;
    await show();
    expect(note().value).toBe('Préciser le lieu');
    request.mockRejectedValueOnce(new Error('Échec'));
    await click('form .primary');
    expect(note().value).toBe('Préciser le lieu');
    request.mockResolvedValueOnce({ ...item, id: 'created', note: note().value });
    const before = request.mock.calls.length;
    await act(async () => {
      note().form!.requestSubmit();
      note().form!.requestSubmit();
    });
    expect(request).toHaveBeenCalledTimes(before + 1);
    expect(request).toHaveBeenLastCalledWith(
      'addAnnotation',
      expect.objectContaining({
        requestId: 'synthetic',
        branch: 'draft',
        section: 's',
        from: 0,
        to: 3,
      }),
    );
    expect(workspace.annotationDrafts?.size).toBe(0);
    await hide();
    workspace.annotationTarget = null;
    await show();
    await click('.annotation-edit');
    await type('Un doute');
    await escape();
    expect(el('.annotation-edit').textContent).toContain('Reprendre');
    await hide();
    request.mockResolvedValueOnce([{ ...item, note: 'Plus récent', revision: 3 }]);
    await show();
    await click('.annotation-edit');
    expect(note().value).toBe('Un doute');
    expect(note().readOnly).toBe(true);
    expect(el('.annotation-margin article .primary').disabled).toBe(true);
    expect(el('[role=alert]').textContent).toContain('a changé');
    await click('article button[type=button]');
    expect(workspace.annotationDrafts?.size).toBe(0);
    expect(host.textContent).toContain('Plus récent');
    expect(request.mock.calls.filter(([cmd]) => cmd === 'updateAnnotation')).toHaveLength(0);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
