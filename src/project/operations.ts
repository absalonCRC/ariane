import type { RefObject, Dispatch, SetStateAction } from 'react';
import { t } from '../i18n';
import { libraryOperationMessage } from './library';
import { type LibraryOperation, type DocumentRole } from '../contracts/library';
import { request } from '../platform/client';
import type { ManuscriptOperation } from '../contracts/library';
import type { Project, Section } from '../contracts/project';
import type { ProjectSwitch, Surface } from '../app/workspace/types';
import { ordered } from './tree';
import type { ProjectController } from './useProject';
interface OperationContext {
  onSceneCreated?: (section: string) => void;
  beforeSwitch?: () => Promise<void>;
  projectSwitch: RefObject<ProjectSwitch | null>;
  libraryLock: RefObject<boolean>;
  setLibraryBusy: Dispatch<SetStateAction<boolean>>;
  doc: ProjectController;
  metadataQueue: RefObject<Promise<void>>;
  memorySessionSaver: RefObject<() => Promise<unknown>>;
  cursor: RefObject<number>;
  activate: (p: Project) => void;
  setSurface: Dispatch<SetStateAction<Surface>>;
  setBinder: Dispatch<SetStateAction<boolean>>;
  fail: (e: unknown) => void;
  setLibraryNotice: Dispatch<SetStateAction<{ message: string; undo: boolean } | null>>;
  setNewSection: Dispatch<
    SetStateAction<{
      parent: string | null;
      kind: Section['kind'];
      role?: DocumentRole;
      after?: string;
    } | null>
  >;
  setNewTitle: Dispatch<SetStateAction<string>>;
  setSearch: (query: string | null) => void;
  newSection: {
    parent: string | null;
    kind: Section['kind'];
    role?: DocumentRole;
    after?: string;
  } | null;
  newTitle: string;
  p: Project | null;
}
export function createProjectOperations({
  onSceneCreated,
  beforeSwitch,
  projectSwitch,
  libraryLock,
  setLibraryBusy,
  doc,
  metadataQueue,
  memorySessionSaver,
  cursor,
  activate,
  setSurface,
  setBinder,
  fail,
  setLibraryNotice,
  setNewSection,
  setNewTitle,
  setSearch,
  newSection,
  newTitle,
  p,
}: OperationContext) {
  async function prepareProjectChange() {
    await doc.checkpoint();
    await metadataQueue.current;
    await memorySessionSaver.current();
    if (doc.ref.current) await doc.persistSettings({ cursor: cursor.current }, true);
    await beforeSwitch?.();
  }
  async function openProject(
    path: string,
    section?: string,
    origin: 'workspace' | 'home' | 'binder' = 'workspace',
  ) {
    if (libraryLock.current) return;
    const opening: ProjectSwitch = { path, navigation: null, fromBinder: origin === 'binder' };
    projectSwitch.current = opening;
    libraryLock.current = true;
    setLibraryBusy(true);
    try {
      await prepareProjectChange();
      const project = await request('open', { path });
      if (section)
        project.settings = {
          ...project.settings,
          active: section,
          continuous: false,
          cursor: 0,
          libraryView: 'texts',
          writingPosition: null,
          manuscriptScroll: undefined,
          filterPosition: null,
          searchText: '',
          documentPosition: null,
        };
      opening.path = project.path;
      activate(project);
      setSurface('none');
      if (origin !== 'home')
        setBinder(
          !project.settings.immersiveFocus && (!!section || (project.settings.binderOpen ?? true)),
        );
    } catch (e) {
      projectSwitch.current = null;
      fail(e);
    } finally {
      libraryLock.current = false;
      setLibraryBusy(false);
    }
  }
  async function manuscriptOperation(operation: ManuscriptOperation, isCurrent?: () => boolean) {
    if (libraryLock.current) return;
    libraryLock.current = true;
    setLibraryBusy(true);
    try {
      await doc.checkpoint();
      await metadataQueue.current;
      if (isCurrent && !isCurrent())
        throw new Error(t('Le texte a changé. Replacez le curseur puis réessayez.'));
      const next = await request('manuscriptOperation', {
        projectPath: doc.ref.current!.path,
        operation,
      });
      next.settings = {
        ...doc.settingsRef.current,
        active: operation.sourceId,
        continuous: false,
        cursor: 0,
        writingPosition: null,
        manuscriptScroll: undefined,
      };
      doc.activate(next);
      setSurface('none');
      setBinder(true);
      setLibraryNotice({ message: t('Texte réorganisé.'), undo: false });
    } catch (e) {
      fail(e);
    } finally {
      libraryLock.current = false;
      setLibraryBusy(false);
    }
  }
  async function operate(operation: LibraryOperation) {
    if (libraryLock.current) return;
    libraryLock.current = true;
    setLibraryBusy(true);
    try {
      await doc.checkpoint();
      await metadataQueue.current;
      await doc.persistSettings({ cursor: cursor.current }, true);
      const message = libraryOperationMessage(doc.ref.current!, operation);
      const next = await request('libraryOperation', { operation });
      doc.activate(next);
      setLibraryNotice({ message, undo: operation.action !== 'undo' });
      setBinder(true);
    } catch (e) {
      fail(e);
    } finally {
      libraryLock.current = false;
      setLibraryBusy(false);
    }
  }
  function startCreation(
    parent: string | null,
    kind: Section['kind'],
    role?: DocumentRole,
    after?: string,
  ) {
    if (!doc.ref.current || libraryLock.current) return;
    setNewSection({ parent, kind, role: role || 'manuscript', after });
    setNewTitle('');
    setSearch(null);
    doc.configure({ libraryView: 'texts' });
    setSurface('none');
    setBinder(true);
  }
  async function createPage(parent: string | null, role?: DocumentRole) {
    startCreation(parent, 'scene', role);
  }
  async function add() {
    if (!newSection || !newTitle.trim() || libraryLock.current) return;
    libraryLock.current = true;
    setLibraryBusy(true);
    try {
      await doc.checkpoint();
      await metadataQueue.current;
      const sections = newSection.after
        ? (
            await request('libraryOperation', {
              operation: {
                action: 'add',
                target: newSection.after,
                placement: 'after',
                kind: newSection.kind,
                role: newSection.role,
                title: newTitle.trim(),
              },
            })
          ).sections
        : await request('add', { ...newSection, title: newTitle.trim() });
      setLibraryNotice(null);
      doc.replaceSections(sections, true, true);
      const added = sections.find((s) => !p!.sections.some((old) => old.id === s.id));
      if (added)
        doc.configure({
          active: added.id,
          continuous: false,
          cursor: 0,
          writingPosition: null,
          manuscriptScroll: undefined,
        });
      setNewSection(null);
      setNewTitle('');
      setBinder(true);
      if (added?.kind === 'scene') onSceneCreated?.(added.id);
    } catch (e) {
      fail(e);
    } finally {
      libraryLock.current = false;
      setLibraryBusy(false);
    }
  }
  async function move(id: string, target: string, inside: boolean) {
    try {
      await doc.flush();
      const all = ordered(p!.sections);
      const ids = all.map((s) => s.id).filter((x) => x !== id);
      ids.splice(ids.indexOf(target) + (inside ? 1 : 0), 0, id);
      doc.replaceSections(
        await request('reorder', {
          ids,
          id,
          parent: inside ? target : all.find((s) => s.id === target)!.parent,
        }),
      );
    } catch (e) {
      fail(e);
    }
  }
  function update(section: Section, goalOnly = false) {
    const path = doc.ref.current?.path;
    const task = metadataQueue.current
      .catch(() => {})
      .then(async () => {
        if (doc.ref.current?.path !== path) {
          if (goalOnly) throw new Error(t('Le projet actif a changé.'));
          return;
        }
        await doc.flush();
        const current = doc.ref.current;
        const latest =
          goalOnly && current && current.path === path
            ? current.sections.find((entry) => entry.id === section.id)
            : undefined;
        if (goalOnly && !latest) throw new Error(t('Le projet actif a changé.'));
        const sections = await request('update', {
          section: latest ? { ...latest, goal: section.goal, goalUnit: section.goalUnit } : section,
        });
        if (doc.ref.current?.path === path) {
          doc.replaceSections(sections, false);
          doc.markChanged([section.id]);
        }
      });
    metadataQueue.current = task.catch(() => {});
    return task;
  }
  async function apply(id: string, text: string, revision: number) {
    await doc.flush();
    const current = doc.ref.current!.sections.find((s) => s.id === id)!;
    if (current.revision !== revision)
      throw new Error(t('Le texte a changé. Relancez la comparaison.'));
    await request('save', { patches: [{ id, text, revision }] });
    activate(await request('open', { path: p!.path }));
  }
  return {
    openProject,
    prepareProjectChange,
    manuscriptOperation,
    operate,
    startCreation,
    createPage,
    add,
    move,
    update,
    apply,
  };
}
