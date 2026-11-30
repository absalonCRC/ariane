import { expect, it, vi } from 'vitest';
import type { Project, Section } from '../src/contracts/project';
import { createProjectOperations } from '../src/project/operations';

const request = vi.hoisted(() => vi.fn());
vi.mock('../src/platform/client', () => ({ request }));

const scene: Section = {
  id: 'scene',
  parent: null,
  kind: 'scene',
  title: 'Premier titre',
  position: 0,
  text: 'Un manuscrit.',
  revision: 1,
  synopsis: '',
  status: 'Brouillon',
  goal: 450,
};

function setup(flush: () => Promise<void>, queue = Promise.resolve()) {
  const project: Project = {
    path: 'projet-synthétique',
    name: 'Projet',
    sections: [scene],
    settings: {},
    recovered: false,
  };
  const ref = { current: project as Project | null };
  const doc = { ref, flush, replaceSections: vi.fn(), markChanged: vi.fn() };
  const operations = createProjectOperations({
    doc,
    metadataQueue: { current: queue },
  } as unknown as Parameters<typeof createProjectOperations>[0]);
  return { ref, doc, operations };
}

it('updates only the goal after earlier metadata operations have completed', async () => {
  let release!: () => void;
  const queued = new Promise<void>((resolve) => { release = resolve; });
  const { ref, operations } = setup(async () => {}, queued);
  request.mockReset().mockResolvedValue([]);
  const update = operations.update({ ...scene, goal: 600 }, true);
  ref.current!.sections = [{ ...scene, title: 'Titre actualisé', synopsis: 'Nouvelle idée' }];
  release();
  await update;
  expect(request).toHaveBeenCalledWith('update', {
    section: { ...scene, title: 'Titre actualisé', synopsis: 'Nouvelle idée', goal: 600 },
  });
});

it('rejects a goal change if the project changes while drafts are flushing', async () => {
  let release!: () => void;
  const flushing = new Promise<void>((resolve) => { release = resolve; });
  const { ref, operations } = setup(() => flushing);
  request.mockReset();
  const update = operations.update({ ...scene, goal: 600 }, true);
  await Promise.resolve();
  await Promise.resolve();
  ref.current = { ...ref.current!, path: 'autre-projet' };
  release();
  await expect(update).rejects.toThrow('Le projet actif a changé.');
  expect(request).not.toHaveBeenCalled();
});
