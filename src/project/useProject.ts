import { stageDraft, type SectionDraft } from './draft';
import { useCallback, useEffect, useRef, useState } from 'react';
import { request } from '../platform/client';
import { defaultSettings, type Settings } from '../contracts/settings';
import { type Project, type Section, type Outline } from '../contracts/project';
import { type SaveState } from '../app/workspace/types';
import type { SmartTag, TagOperation } from '../contracts/smartTags';
import type { WritingAid } from '../contracts/writingAids';
import { detachWritingAids } from './writingAids';
import { nextTagColor } from '../tags/model';
const staleComparison = 'Le texte a changé depuis la comparaison. Actualisez les deux versions.';
export interface ExternalComparison {
  local: string;
  text: string;
  fingerprint: string;
  current: (id: string) => boolean;
}
export function useProject(onError: (e: unknown) => void) {
  const [project, setProject] = useState<Project | null>(null);
  const ref = useRef<Project | null>(null);
  const sectionIndex = useRef(new Map<string, Section>());
  const [settings, setSettingsState] = useState<Settings>(defaultSettings);
  const settingsRef = useRef(settings);
  const [status, setStatus] = useState<SaveState>('saved');
  const [versionStatus, setVersionStatus] = useState<'saved' | 'saving' | 'error'>('saved');
  const [versionRevision, setVersionRevision] = useState(0);
  const activation = useRef(0);
  const [generation, setGeneration] = useState(0);
  const editListeners = useRef(new Set<(ids: Iterable<string>) => void>());
  const subscribeEdits = useCallback((listener: (ids: Iterable<string>) => void) => {
    editListeners.current.add(listener);
    return () => {
      editListeners.current.delete(listener);
    };
  }, []);
  const dirty = useRef(new Map<string, SectionDraft>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saving = useRef<Promise<void> | null>(null);
  const settingsSaving = useRef<Promise<void> | null>(null);
  const tagRemovals = useRef<Promise<void>>(Promise.resolve());
  const tagWork = useRef(new Set<Promise<void>>());
  const tagFlushers = useRef(new Set<() => Promise<void>>());
  const registerTagFlusher = useCallback((flush: () => Promise<void>) => {
    tagFlushers.current.add(flush);
    return () => {
      tagFlushers.current.delete(flush);
    };
  }, []);
  const trackTagWork = useCallback((task: Promise<void>) => {
    tagWork.current.add(task);
    void task.finally(() => tagWork.current.delete(task));
  }, []);
  const retrySettings = useRef(false);
  const sessionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const changed = useRef(new Map<string, symbol>());
  const checkpointTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (sessionTimer.current) clearTimeout(sessionTimer.current);
      if (checkpointTimer.current) clearTimeout(checkpointTimer.current);
    },
    [],
  );
  const activate = useCallback((p: Project) => {
    activation.current++;
    retrySettings.current = false;
    if (sessionTimer.current) clearTimeout(sessionTimer.current);
    sessionTimer.current = null;
    setVersionStatus('saved');
    if (timer.current) clearTimeout(timer.current);
    if (checkpointTimer.current) clearTimeout(checkpointTimer.current);
    changed.current.clear();
    ref.current = p;
    sectionIndex.current = new Map(p.sections.map((section) => [section.id, section]));
    setProject(p);
    const s = { ...defaultSettings, ...p.settings };
    // Preserve projects that briefly used the second typography's earlier identifier.
    if ((s.font as string) === 'book') s.font = 'sans';
    settingsRef.current = s;
    setSettingsState(s);
    dirty.current.clear();
    setStatus('saved');
    setGeneration((x) => x + 1);
  }, []);
  const persistSettings = useCallback((patch: Partial<Settings>, sessionOnly = false) => {
    const next = { ...settingsRef.current, ...patch };
    retrySettings.current = false;
    if (sessionTimer.current) clearTimeout(sessionTimer.current);
    sessionTimer.current = null;
    settingsRef.current = next;
    setSettingsState(next);
    const project = ref.current;
    if (!project) return Promise.resolve();
    project.settings = next;
    const revision = activation.current;
    const task = (settingsSaving.current ?? Promise.resolve()).catch(() => {}).then(async () => {
      if (revision !== activation.current) return;
      await request('settings', { value: next, projectPath: project.path, sessionOnly });
    });
    settingsSaving.current = task;
    void task.then(() => {
      if (settingsSaving.current === task) settingsSaving.current = null;
    }, (error: unknown) => {
      if (settingsSaving.current === task) {
        settingsSaving.current = null;
        if (activation.current === revision) retrySettings.current = true;
      }
      onError(error);
    });
    return task;
  }, [onError]);
  const configure = useCallback((patch: Partial<Settings>) => { void persistSettings(patch); }, [persistSettings]);
  // Cursor, scroll and writing transactions share one coalesced write, also flushed on switch/close.
  const stageSettings = useCallback((patch: Partial<Settings>) => {
    const project = ref.current;
    if (!project) return;
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    project.settings = next;
    if (!sessionTimer.current) sessionTimer.current = setTimeout(() => {
      void persistSettings({}, true);
    }, 650);
  }, [persistSettings]);
  const flush = useCallback(async (): Promise<void> => {
    if (sessionTimer.current || retrySettings.current) void persistSettings({}, !retrySettings.current);
    while (tagWork.current.size) await Promise.all(tagWork.current);
    while (settingsSaving.current) await settingsSaving.current;
    if (timer.current) clearTimeout(timer.current);
    if (saving.current) {
      await saving.current;
      if (dirty.current.size) return flush();
      return;
    }
    if (!ref.current || !dirty.current.size) return;
    const session = activation.current;
    const values = new Map(dirty.current);
    const patches = Array.from(values, ([id, value]) => ({
      id,
      ...value(),
      revision: sectionIndex.current.get(id)!.revision,
    }));
    setStatus('saving');
    const task = (async () => {
      try {
        const result = await request('save', { patches });
        if (activation.current !== session) return;
        for (const ack of result.sections) {
          const s = sectionIndex.current.get(ack.id);
          if (s) s.revision = ack.revision;
          if (dirty.current.get(ack.id) === values.get(ack.id)) dirty.current.delete(ack.id);
        }
        const current = ref.current;
        if (current?.conflicts?.length) {
          const written = new Set(result.sections.map(s => s.id));
          for (const error of result.mirrorErrors) written.delete(error.id);
          const conflicts = current.conflicts.filter(id => !written.has(id));
          if (conflicts.length !== current.conflicts.length) {
            ref.current = { ...current, conflicts };
            setProject(ref.current);
          }
        }
        setStatus(dirty.current.size ? 'editing' : 'saved');
        if (result.mirrorErrors.length)
          onError(
            'Texte sauvegardé. Copie Markdown à réparer : ' +
              result.mirrorErrors.map((e) => e.message).join('; '),
          );
      } catch (e) {
        if (activation.current !== session) throw e;
        const message = e instanceof Error ? e.message : String(e);
        const current = ref.current;
        if (current && message.startsWith('EXTERNAL:')) {
          const id = message.slice('EXTERNAL:'.length);
          if (values.has(id) && !current.conflicts?.includes(id)) {
            ref.current = { ...current, conflicts: [...(current.conflicts ?? []), id] };
            setProject(ref.current);
          }
        }
        setStatus('error');
        onError(message.startsWith('EXTERNAL:') ? message : e);
        throw e;
      } finally {
        saving.current = null;
      }
    })();
    saving.current = task;
    await task;
    if (activation.current === session && dirty.current.size) return flush();
  }, [onError, persistSettings]);
  const previewExternal = useCallback(async (id: string): Promise<ExternalComparison> => {
    const owner = ref.current;
    const scene = sectionIndex.current.get(id);
    if (!scene || !owner?.activeBranch) throw new Error('Section introuvable');
    const { path, activeBranch } = owner;
    const { text: local, revision } = scene;
    const session = activation.current;
    const draft = dirty.current.get(id);
    const current = (target: string) => {
      const live = sectionIndex.current.get(id);
      return target === id && session === activation.current && path === ref.current?.path &&
        activeBranch === ref.current.activeBranch && live?.revision === revision &&
        live.text === local && dirty.current.get(id) === draft;
    };
    const preview = await request('previewExternal', { projectPath: path, id, branch: activeBranch, revision });
    if (!current(id)) throw new Error(staleComparison);
    return { ...preview, local, current };
  }, []);
  // A conflict belongs to one mirror. Re-activating the whole response would
  // discard unsaved drafts in other scenes and edits made while awaiting SQLite.
  const resolveExternal = useCallback(async (id: string, keepLocal: boolean, preview?: ExternalComparison) => {
    const owner = ref.current;
    const session = activation.current;
    const scene = sectionIndex.current.get(id);
    if (!owner || !scene) throw new Error('Section introuvable');
    if (preview && !preview.current(id)) throw new Error(staleComparison);
    if (saving.current) throw new Error('Enregistrement en cours.');
    const draft = dirty.current.get(id);
    let nextConflict: string | undefined;
    const task = request('resolveExternal', {
      id, keepLocal, pending: scene.text, pendingWritingAids: scene.writingAids,
      fingerprint: preview?.fingerprint,
    }).then((result) => {
      const current = ref.current;
      if (!current || activation.current !== session || current.path !== result.path ||
          current.activeBranch !== result.activeBranch) return;
      const resolved = result.sections.find((s) => s.id === id);
      const live = sectionIndex.current.get(id);
      if (!resolved || !live) throw new Error('Section introuvable');
      const unchanged = dirty.current.get(id) === draft;
      const replace = unchanged && !keepLocal;
      const updated = replace
        ? { ...live, text: resolved.text, outline: resolved.outline,
            writingAids: resolved.writingAids, revision: resolved.revision }
        : { ...live, revision: resolved.revision };
      // A local draft may still carry an outline that the mirror protocol cannot transport.
      if (replace || (unchanged && !live.outline)) dirty.current.delete(id);
      if (replace) changed.current.delete(id);
      sectionIndex.current.set(id, updated);
      nextConflict = result.conflicts?.[0];
      ref.current = { ...current, conflicts: result.conflicts,
        sections: current.sections.map((s) => s.id === id ? updated : s) };
      setProject(ref.current);
      if (replace) setGeneration((value) => value + 1);
      setStatus(dirty.current.size ? 'editing' : 'saved');
    });
    saving.current = task;
    try {
      await task;
    } finally {
      if (saving.current === task) saving.current = null;
    }
    if (activation.current !== session) return;
    if (!nextConflict && dirty.current.size) await flush();
    return { nextConflict };
  }, [flush]);
  const checkpoint = useCallback(async () => {
    const path = ref.current?.path,
      session = activation.current;
    if (!path) return;
    if (checkpointTimer.current) clearTimeout(checkpointTimer.current);
    for (const flushTags of tagFlushers.current) await flushTags();
    await flush();
    if (ref.current?.path !== path || activation.current !== session) return;
    const pending = new Map(changed.current);
    if (!pending.size) return;
    setVersionStatus('saving');
    try {
      for (const [scope, token] of pending) {
        if (ref.current?.path !== path || activation.current !== session) return;
        if (sectionIndex.current.has(scope)) {
          const version = await request('automaticVersion', {
            projectPath: path,
            scope,
          });
          if (activation.current !== session) return;
          if (version) setVersionRevision((revision) => revision + 1);
        }
        if (activation.current !== session) return;
        if (changed.current.get(scope) === token) changed.current.delete(scope);
      }
      setVersionStatus('saved');
    } catch (e) {
      if (activation.current === session) setVersionStatus('error');
      throw e;
    }
  }, [flush]);
  const scheduleCheckpoint = useCallback(
    (ids: Iterable<string>) => {
      for (const id of ids) changed.current.set(id, Symbol());
      if (checkpointTimer.current) clearTimeout(checkpointTimer.current);
      checkpointTimer.current = setTimeout(() => void checkpoint().catch(onError), 90_000);
    },
    [checkpoint, onError],
  );
  const edit = useCallback(
    (changes: Map<string, string>, outlines?: Map<string, Outline>, aids?: Map<string, WritingAid[]>) => {
      for (const [id, text] of changes) {
        const s = sectionIndex.current.get(id);
        const outline = outlines?.get(id) ?? (s?.text === text ? s.outline : null);
        const writingAids = aids?.get(id) ?? (s && (s.text === text ? s.writingAids : detachWritingAids(s).writingAids));
        if (s) {
          s.writingAids = writingAids;
          s.text = text;
          s.outline = outline;
        }
        dirty.current.set(id, () => ({ text, outline, writingAids }));
      }
      scheduleCheckpoint(changes.keys());
      for (const listener of editListeners.current) listener(changes.keys());
      setStatus('editing');
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush().catch(() => {}), 650);
    },
    [flush, scheduleCheckpoint],
  );
  const editDraft = useCallback(
    (drafts: Map<string, SectionDraft>) => {
      for (const [id, draft] of drafts) {
        const section = sectionIndex.current.get(id);
        if (section) stageDraft(section, draft);
        dirty.current.set(id, draft);
      }
      scheduleCheckpoint(drafts.keys());
      for (const listener of editListeners.current) listener(drafts.keys());
      setStatus('editing');
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush().catch(() => {}), 650);
    },
    [flush, scheduleCheckpoint],
  );
  const replaceSections = useCallback(
    (sections: Section[], reset = true, canUndoStructure?: boolean) => {
      if (ref.current) {
        if (!reset) {
          sections = sections.map((s) => {
            const live = ref.current!.sections.find((v) => v.id === s.id);
            return live
              ? {
                  ...s,
                  text: live.text,
                  outline: live.outline,
                  writingAids: live.writingAids,
                  revision: live.revision,
                  tagIds: live.tagIds,
                  properties: live.properties,
                }
              : s;
          });
        }
        ref.current = {
          ...ref.current,
          sections,
          canUndoStructure: canUndoStructure ?? ref.current.canUndoStructure,
        };
        sectionIndex.current = new Map(sections.map((section) => [section.id, section]));
        setProject(ref.current);
        if (reset) setGeneration((x) => x + 1);
      }
    },
    [],
  );
  const tagOperation = useCallback(
    async (operation: TagOperation) => {
      const path = ref.current?.path,
        session = activation.current;
      if (!path) throw new Error('Ouvrez un projet pour continuer.');
      const sectionOnly =
        operation.action === 'sectionProperty' || (operation.action === 'assign' && !operation.node);
      // New definitions may be created while typing. Remapping existing references
      // requires the modal administration flow and a completed manuscript save.
      const existing =
        operation.action !== 'save' ||
        ref.current!.smartTags?.some((t) => t.id === operation.tag.id);
      if (existing && !sectionOnly) await flush();
      const task = (settingsSaving.current ?? Promise.resolve())
        .catch(() => {})
        .then(async () => {
          if (ref.current?.path !== path || activation.current !== session)
            throw new Error('Le projet actif a changé.');
          const next = await request('smartTagOperation', { projectPath: path, operation });
          if (ref.current?.path !== path || activation.current !== session)
            throw new Error('Le projet actif a changé.');
          const sectionMetadata = (s: Section) => {
            if (operation.action === 'assign' && s.id === operation.section)
              return { ...s, tagIds: operation.tagIds };
            if (operation.action === 'sectionProperty' && s.id === operation.section)
              return { ...s, properties: next.sections.find((item) => item.id === s.id)?.properties };
            return s;
          };
          ref.current = {
            ...ref.current,
            smartTags: next.smartTags,
            ...(sectionOnly
              ? {
                  sections: ref.current.sections.map(sectionMetadata),
                  trash: ref.current.trash?.map(sectionMetadata),
                }
              : operation.action !== 'save'
                ? { sections: next.sections, trash: next.trash }
                : {}),
          };
          if (operation.action !== 'save') {
            sectionIndex.current = new Map(ref.current.sections.map((s) => [s.id, s]));
            if (!sectionOnly) setGeneration((v) => v + 1);
          }
          setProject(ref.current);
          setVersionRevision((v) => v + 1);
        });
      settingsSaving.current = task;
      try {
        await task;
      } finally {
        if (settingsSaving.current === task) settingsSaving.current = null;
      }
    },
    [flush],
  );
  const createSmartTag = useCallback(
    async (name: string): Promise<SmartTag> => {
      while (settingsSaving.current) await settingsSaving.current;
      const found = ref.current?.smartTags?.find(
        (t) => t.name.toLowerCase() === name.trim().toLowerCase(),
      );
      if (found) return found;
      const tag = {
        id: crypto.randomUUID(),
        name: name.trim(),
        category: '',
        color: nextTagColor(ref.current?.smartTags ?? []),
      };
      await tagOperation({ action: 'save', tag });
      return tag;
    },
    [tagOperation],
  );
  const addSectionTag = useCallback(
    async (section: string, tag: string) => {
      const path = ref.current?.path,
        session = activation.current;
      while (settingsSaving.current) await settingsSaving.current;
      if (ref.current?.path !== path || activation.current !== session)
        throw new Error('Le projet actif a changé.');
      const owner = ref.current?.sections.find((s) => s.id === section);
      if (!owner) throw new Error('Section introuvable.');
      if (owner.tagIds?.includes(tag)) return false;
      await tagOperation({ action: 'assign', section, tagIds: [...(owner.tagIds ?? []), tag] });
      return true;
    },
    [tagOperation],
  );
  const removeTagAssignment = useCallback(
    (section: string, node: string | null, tag: string) => {
      const path = ref.current?.path,
        session = activation.current;
      const task = tagRemovals.current
        .catch(() => {})
        .then(async () => {
          while (settingsSaving.current) await settingsSaving.current;
          if (ref.current?.path !== path || activation.current !== session)
            throw new Error('Le projet actif a changé.');
          const owner = ref.current?.sections.find((s) => s.id === section);
          if (!owner) return;
          const ids = node ? owner.outline?.nodes.find((n) => n.id === node)?.tagIds : owner.tagIds;
          if (ids?.includes(tag))
            await tagOperation({
              action: 'assign',
              section,
              node,
              tagIds: ids.filter((id) => id !== tag),
            });
        });
      tagRemovals.current = task;
      return task;
    },
    [tagOperation],
  );
  return {
    tagOperation,
    createSmartTag,
    addSectionTag,
    removeTagAssignment,
    trackTagWork,
    registerTagFlusher,
    markChanged: scheduleCheckpoint,
    project,
    subscribeEdits,
    ref,
    activate,
    settings,
    settingsRef,
    configure,
    stageSettings,
    persistSettings,
    status,
    versionStatus,
    versionRevision,
    // Text refreshes replace CodeMirror's generation without reopening the project.
    session: activation.current,
    generation,
    edit,
    editDraft,
    previewExternal,
    resolveExternal,
    flush,
    checkpoint,
    replaceSections,
  };
}

export type ProjectController = ReturnType<typeof useProject>;
