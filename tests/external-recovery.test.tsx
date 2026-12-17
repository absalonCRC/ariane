// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useProject } from '../src/project/useProject';
import { ExternalConflict } from '../src/project/ExternalConflict';
import type { Project, Section } from '../src/contracts/project';

const request = vi.hoisted(() => vi.fn());
vi.mock('../src/platform/client', () => ({ request }));
const scene = (id: string, text: string, revision = 1): Section => ({
  id,
  title: id,
  text,
  revision,
  kind: 'scene',
  parent: null,
  position: 0,
  goal: 0,
  synopsis: '',
  status: '',
});
const project = (): Project => ({
  path: 'synthetic',
  name: 'Les rives',
  activeBranch: 'main',
  settings: {},
  recovered: false,
  sections: [scene('a', 'Le quai'), scene('b', 'Le pont')],
  conflicts: ['a', 'b'],
});
const fail = vi.fn();
let doc: ReturnType<typeof useProject>;
let root: ReturnType<typeof createRoot>, host: HTMLDivElement;
function Harness({ onResolved, compact }: { onResolved?: () => void; compact?: boolean }) {
  doc = useProject(fail);
  return onResolved ? (
    <ExternalConflict doc={doc} id="a" compact={compact} onResolved={onResolved} />
  ) : null;
}
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  request.mockReset();
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  await act(async () => root.render(<Harness />));
  await act(async () => doc.activate(project()));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

it('refuse la comparaison d’une autre scène, une frappe plus récente et une session rouverte', async () => {
  const file = { text: 'Version externe', fingerprint: 'v1' };
  request.mockResolvedValue(file);
  const old = await doc.previewExternal('a');
  expect(request).toHaveBeenCalledWith('previewExternal', {
    projectPath: 'synthetic',
    id: 'a',
    branch: 'main',
    revision: 1,
  });
  expect(old.local).toBe('Le quai');
  await expect(doc.resolveExternal('b', false, old)).rejects.toThrow('Actualisez');
  const reading = doc.previewExternal('a');
  await act(async () => {
    doc.edit(new Map([['a', 'Le quai de nuit']]));
    await expect(reading).rejects.toThrow('Actualisez');
  });
  await expect(doc.resolveExternal('a', true, old)).rejects.toThrow('Actualisez');
  const next = await doc.previewExternal('a');
  const session = doc.session;
  await act(async () => doc.activate(project()));
  expect(doc.session).not.toBe(session);
  await expect(doc.resolveExternal('a', false, next)).rejects.toThrow('Actualisez');
  expect(request.mock.calls.map(([kind]) => kind)).toEqual(Array(3).fill('previewExternal'));
});

it.each([
  ['le pont', 'la rive', 'le pont', 'la rive'],
  ['un port', 'un pont', 'port', 'pont'],
  ['il lit', 'il relit', 'lit', 'relit'],
  ['la cloche', 'la grande cloche', '', 'grande '],
  ['Élise 👩‍💻', 'Élise 👩‍🎨', '👩‍💻', '👩‍🎨'],
  ['café', 'café', 'café', 'café'],
])(
  'situe l’écart entre « %s » et « %s » sans couper les mots',
  async (local, disk, left, right) => {
    await act(async () => doc.activate({ ...project(), sections: [scene('a', local)] }));
    request.mockResolvedValueOnce({ text: disk, fingerprint: 'v1' });
    await act(async () => root.render(<Harness compact onResolved={vi.fn()} />));
    await act(async () => host.querySelector<HTMLButtonElement>('.mirror-open')!.click());
    const versions = [...document.querySelectorAll('.mirror-text')];
    expect(versions.map((e) => e.textContent)).toEqual([local, disk]);
    expect(versions.map((e) => e.querySelector('mark')?.textContent)).toEqual([left, right]);
  },
);

it('respecte le déplacement vers Annuler pendant la lecture du fichier externe', async () => {
  let finish!: (value: { text: string; fingerprint: string }) => void;
  request.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  await act(async () => root.render(<Harness compact onResolved={vi.fn()} />));
  await act(async () => host.querySelector<HTMLButtonElement>('.mirror-open')!.click());
  const cancel = document.querySelector<HTMLButtonElement>(
    '.mirror-review .dialog-actions button',
  )!;
  cancel.focus();
  await act(async () => finish({ text: 'Le port', fingerprint: 'lecture' }));
  expect(document.querySelectorAll('.mirror-text')).toHaveLength(2);
  expect(document.activeElement).toBe(cancel);
  await act(async () => cancel.click());
  expect(document.activeElement).toBe(host.querySelector('.mirror-open'));
});

it('affiche les deux textes sans interpréter le Markdown et demande une nouvelle lecture après échec', async () => {
  const onResolved = vi.fn();
  await act(async () => root.render(<Harness onResolved={onResolved} />));
  const local = 'La rive 🌊 <b>de nuit</b>';
  const disk = 'La rive 🌙 <b>de nuit</b>';
  await act(async () => doc.activate({ ...project(), sections: [scene('a', local)] }));
  const session = doc.session;
  const generation = doc.generation;
  const read = host.querySelector<HTMLButtonElement>('.mirror-conflict button')!;
  const click = async (selector: string) =>
    act(async () => {
      document.querySelector<HTMLButtonElement>(selector)!.click();
    });
  const action = '.mirror-review .primary';
  request.mockResolvedValueOnce({ text: disk, fingerprint: 'v1' });
  await act(async () => read.click());
  expect([...document.querySelectorAll('.mirror-text')].map((e) => e.textContent)).toEqual([
    local,
    disk,
  ]);
  expect(document.querySelector('.mirror-text b')).toBeNull();
  expect([...document.querySelectorAll('.mirror-text mark')].map((e) => e.textContent)).toEqual([
    '🌊',
    '🌙',
  ]);
  expect(document.activeElement).toBe(document.querySelector('.mirror-versions input:checked'));
  await click('.mirror-versions input');
  expect(document.querySelector(action)?.textContent).toBe('Conserver mon texte');
  await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
  expect(document.querySelector('dialog')).toBeNull();
  expect(request).toHaveBeenCalledOnce();
  request.mockResolvedValueOnce({ text: disk, fingerprint: 'v2' });
  await act(async () => read.click());
  request.mockRejectedValueOnce('Fichier modifié');
  await click(action);
  expect(document.querySelector('.mirror-review [role="alert"]')?.textContent).toBe(
    'Fichier modifié',
  );
  expect(onResolved).not.toHaveBeenCalled();
  expect(document.querySelector(action)?.textContent).toBe('Actualiser');
  expect(document.activeElement).toBe(document.querySelector(action));
  request.mockResolvedValueOnce({ text: 'Le port', fingerprint: 'v3' });
  await click(action);
  expect(document.querySelectorAll('.mirror-text')[1]?.textContent).toBe('Le port');
  expect(document.activeElement).toBe(document.querySelector('.mirror-versions input:checked'));
  request.mockResolvedValueOnce({
    ...project(),
    conflicts: ['b'],
    sections: [scene('a', 'Le port', 2)],
  });
  await click(action);
  expect(request).toHaveBeenLastCalledWith(
    'resolveExternal',
    expect.objectContaining({
      pending: local,
      keepLocal: false,
      fingerprint: 'v3',
    }),
  );
  expect(onResolved).toHaveBeenCalledExactlyOnceWith('b');
  expect(doc.project?.sections[0].text).toBe('Le port');
  expect(doc.generation).toBeGreaterThan(generation);
  expect(doc.session).toBe(session);
});

it('applique une seule scène externe et conserve les autres brouillons pour le prochain conflit', async () => {
  await act(async () =>
    doc.edit(
      new Map([
        ['a', 'Le quai en été'],
        ['b', 'Le pont de nuit'],
      ]),
    ),
  );
  request.mockResolvedValueOnce({
    ...project(),
    conflicts: ['b'],
    sections: [scene('a', 'Autre quai', 2), scene('b', 'Le pont')],
  });
  await act(async () => {
    expect(await doc.resolveExternal('a', false)).toEqual({ nextConflict: 'b' });
  });
  expect(request).toHaveBeenCalledWith(
    'resolveExternal',
    expect.objectContaining({ id: 'a', keepLocal: false, pending: 'Le quai en été' }),
  );
  expect(doc.project?.sections.map((s) => s.text)).toEqual(['Autre quai', 'Le pont de nuit']);
  expect(doc.status).toBe('editing');
  request.mockResolvedValueOnce({
    ...project(),
    conflicts: [],
    sections: [scene('a', 'Autre quai', 2), scene('b', 'Le pont de nuit', 2)],
  });
  await act(async () => {
    await doc.resolveExternal('b', true);
  });
  expect(request).toHaveBeenLastCalledWith(
    'resolveExternal',
    expect.objectContaining({ id: 'b', keepLocal: true, pending: 'Le pont de nuit' }),
  );
  expect(doc.status).toBe('saved');
  expect(doc.project?.conflicts).toEqual([]);
  expect(doc.project?.sections.map((s) => s.revision)).toEqual([2, 2]);
});

it('retient le conflit de sauvegarde pour les paramètres après fermeture de la notification', async () => {
  await act(async () => doc.activate({ ...project(), conflicts: [] }));
  request.mockRejectedValueOnce('EXTERNAL:a').mockRejectedValueOnce(new Error('EXTERNAL:a'));
  await act(async () => {
    doc.edit(new Map([['a', 'Le quai du port']]));
    await expect(doc.flush()).rejects.toBe('EXTERNAL:a');
    await expect(doc.flush()).rejects.toThrow('EXTERNAL:a');
  });
  expect(doc.project?.conflicts).toEqual(['a']);
  expect(doc.project?.sections[0].text).toBe('Le quai du port');
  request.mockResolvedValueOnce({ sections: [scene('a', 'Le quai du port', 2)], mirrorErrors: [] });
  await act(async () => doc.flush());
  expect(doc.project?.conflicts).toEqual([]);
});

it('ne publie ni le conflit ni la révision d’une sauvegarde du projet précédent', async () => {
  for (const rejected of [true, false]) {
    fail.mockClear();
    if (rejected) request.mockRejectedValueOnce('EXTERNAL:a');
    else
      request.mockResolvedValueOnce({
        sections: [scene('a', 'Le quai du port', 7)],
        mirrorErrors: [],
      });
    await act(async () => {
      doc.activate(project());
      doc.edit(new Map([['a', 'Le quai du port']]));
      const work = doc.flush();
      doc.activate({ ...project(), path: 'other', conflicts: [] });
      if (rejected) await expect(work).rejects.toBe('EXTERNAL:a');
      else await work;
    });
    expect(doc.project?.conflicts).toEqual([]);
    expect(doc.project?.sections[0]).toMatchObject({ text: 'Le quai', revision: 1 });
    expect(doc.status).toBe('saved');
    expect(fail).not.toHaveBeenCalled();
  }
});

it('garde la dernière frappe quand la résolution arrive après une nouvelle saisie', async () => {
  let finish!: (value: Project) => void;
  request
    .mockImplementationOnce(
      () =>
        new Promise<Project>((done) => {
          finish = done;
        }),
    )
    .mockResolvedValueOnce({ sections: [{ id: 'a', revision: 3 }], mirrorErrors: [] });
  await act(async () => {
    doc.edit(new Map([['a', 'Première saisie']]));
    const work = doc.resolveExternal('a', true);
    doc.edit(new Map([['a', 'Saisie récente']]));
    finish({
      ...project(),
      conflicts: [],
      sections: [scene('a', 'Première saisie', 2), scene('b', 'Le pont')],
    });
    await work;
  });
  expect(request).toHaveBeenLastCalledWith('save', {
    patches: [expect.objectContaining({ text: 'Saisie récente', revision: 2 })],
  });
  expect(doc.project?.sections[0]).toMatchObject({ text: 'Saisie récente', revision: 3 });
});
it('laisse la saisie et la révision intactes en cas d’échec et ignore un retour du projet précédent', async () => {
  request.mockRejectedValueOnce(new Error('Copie impossible'));
  await act(async () => {
    doc.edit(new Map([['a', 'À garder']]));
    await expect(doc.resolveExternal('a', false)).rejects.toThrow('Copie impossible');
  });
  expect(doc.project?.sections[0]).toMatchObject({ text: 'À garder', revision: 1 });
  request.mockResolvedValueOnce({ ...project(), sections: [scene('a', 'Réponse tardive', 2)] });
  await act(async () => {
    const work = doc.resolveExternal('a', false);
    doc.activate({ ...project(), path: 'other' });
    expect(await work).toBeUndefined();
  });
  expect(doc.project?.path).toBe('other');
  expect(doc.project?.sections[0].text).toBe('Le quai');
});
