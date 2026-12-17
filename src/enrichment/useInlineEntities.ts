import type { NoteActivityController } from '../notes/useNoteActivity';
import type { Project, Section } from '../contracts/project';
import type { VisibleText } from '../editor/types';
import type { Dispatch, SetStateAction } from 'react';
import type { Source } from '../contracts/sources';
import type { PanelOrigin } from '../components/useSharedPanel';
import type { ProjectController } from '../project/useProject';
import { useEffect, useMemo, useRef, useState } from 'react';
import { native, request } from '../platform/client';
import type { EntityBatch } from '../contracts/entities';
import type { SelectedEntity } from './entityTypes';
import { rebaseEntities } from './entityBatches';
export interface EntityInput {
  activity?: Pick<NoteActivityController, 'record'>;
  p: Project | null;
  doc: ProjectController;
  viewport: VisibleText | null;
  scenes: Section[];
  sourceVersion: number;
  setSourceVersion: Dispatch<SetStateAction<number>>;
  setCard: Dispatch<SetStateAction<{ source: Source; top: number; origin?: PanelOrigin } | null>>;
  setReader: Dispatch<SetStateAction<Source | null>>;
}

export function useInlineEntities(
  workspace: EntityInput,
  analysisError = '',
  analysisRevision = 0,
) {
  const { p, doc } = workspace;
  const [batches, setBatches] = useState<EntityBatch[]>([]);
  const [selected, setSelected] = useState<SelectedEntity | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const latest = useRef(workspace);
  latest.current = workspace;
  const inFlight = useRef(false);
  const fetched = useRef(new Map<string, string>());
  // Continuous manuscripts may contain hundreds of scenes. Only request the
  // sections intersecting the editor's bounded visible sample.
  const { scenes: manuscript } = workspace;
  const visibleFrom = workspace.viewport?.from;
  const visibleLength = workspace.viewport?.text.length ?? 0;
  const scenes = useMemo(() => {
    if (visibleFrom === undefined) return manuscript.slice(0, 1);
    const visible: Section[] = [];
    let offset = 0;
    for (const [index, scene] of manuscript.entries()) {
      if (offset > visibleFrom + visibleLength) break;
      offset += scene.text.length;
      if (index < manuscript.length - 1 && !scene.text.endsWith('\n\n')) offset += 2;
      if (offset >= visibleFrom) visible.push(scene);
    }
    return visible;
  }, [manuscript, visibleFrom, visibleLength]);
  const signature = scenes.map((s) => `${s.id}:${s.revision}`).join('|');
  useEffect(() => {
    fetched.current.clear();
    setBatches([]);
    setSelected(null);
    setError('');
  }, [p?.path]);
  useEffect(() => {
    if (doc.status !== 'saved' || !doc.settings.enrichment) {
      setSelected(null);
      if (!doc.settings.enrichment) setBatches([]);
    }
  }, [doc.status, doc.settings.enrichment]);
  useEffect(() => {
    if (!p || doc.status !== 'saved' || !doc.settings.enrichment) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const run = async () => {
      if (inFlight.current) {
        timer = setTimeout(() => void run(), 250);
        return;
      }
      inFlight.current = true;
      try {
        const values: EntityBatch[] = [];
        for (const section of scenes) {
          if (!alive) return;
          const stamp = `${section.revision}:${workspace.sourceVersion}:${refresh}:${analysisRevision}`;
          if (fetched.current.get(section.id) === stamp) continue;
          const value = await request('inlineEntities', {
            projectPath: p.path,
            section: section.id,
            revision: section.revision,
            autoCreate: native,
          });
          if (!alive || latest.current.p?.path !== p.path) return;
          if (value.created) workspace.setSourceVersion((v) => v + 1);
          for (const source of value.createdSources ?? [])
            void workspace.activity?.record({
              kind: 'created',
              title: source.title,
              sourceId: source.id,
              section: section.id,
            });
          if (value.text === section.text) {
            values.push({
              ...value,
              section: section.id,
              revision: section.revision,
              outline: section.outline,
            });
            fetched.current.set(section.id, stamp);
          }
        }
        // Revisiting an unchanged scene must not invalidate all editor decorations.
        if (values.length) setBatches((old) => [
          ...old.filter((batch) => !values.some((v) => v.section === batch.section)),
          ...values.map((value) => {
            // The preview scans the entire scene against its current vault.
            if (!native) return value;
            const previous = old.find((b) => b.section === value.section);
            const section = scenes.find((s) => s.id === value.section);
            const retained = previous && section ? rebaseEntities(previous, section).mentions : [];
            return {
              ...value,
              mentions: [
                ...value.mentions,
                ...retained.filter(
                  (m) => !value.mentions.some((n) => m.from < n.to && m.to > n.from),
                ),
              ],
            };
          }),
        ]);
        setError('');
      } catch (e) {
        if (alive) {
          setError(String(e));
        }
      } finally {
        inFlight.current = false;
      }
    };
    timer = setTimeout(() => void run(), 350);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [
    p?.path,
    signature,
    doc.status,
    doc.generation,
    doc.settings.enrichment,
    workspace.sourceVersion,
    analysisRevision,
    refresh,
  ]);
  async function openSource(mention: SelectedEntity) {
    const path = p?.path;
    if (!mention.sourceId) {
      workspace.setCard(null);
      workspace.setReader(null);
      setSelected(mention);
      return;
    }
    try {
      const source = await request('source', { id: mention.sourceId });
      if (latest.current.p?.path !== path) return;
      workspace.setCard(null);
      workspace.setReader(source);
      setSelected(null);
    } catch (e) {
      if (latest.current.p?.path === path) setError(String(e));
    }
  }
  async function choose(source: string) {
    if (!selected || !p || busy || doc.status !== 'saved') return;
    const path = p.path;
    setBusy(true);
    setError('');
    try {
      const value = await request('resolveDetectedEntity', {
        projectPath: path,
        section: selected.section,
        revision: selected.revision,
        from: selected.from,
        to: selected.to,
        source,
      });
      if (latest.current.p?.path !== path) return;
      setSelected(null);
      setRefresh((v) => v + 1);
      void workspace.activity?.record({
        kind: 'resolved',
        title: value.title,
        sourceId: value.id,
        section: selected.section,
      });
      workspace.setReader(value);
      workspace.setSourceVersion((v) => v + 1);
    } catch (e) {
      if (latest.current.p?.path === path) setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function create() {
    if (!selected || !p || busy || doc.status !== 'saved') return;
    const path = p.path;
    setBusy(true);
    setError('');
    try {
      const source = await request('createDetectedEntity', {
        projectPath: path,
        section: selected.section,
        revision: selected.revision,
        from: selected.from,
        to: selected.to,
        kind: selected.kind,
      });
      if (latest.current.p?.path !== path) return;
      void workspace.activity?.record({
        kind: 'created',
        title: source.title,
        sourceId: source.id,
        section: selected.section,
      });
      setSelected(null);
      workspace.setSourceVersion((v) => v + 1);
      setRefresh((v) => v + 1);
      workspace.setCard(null);
      workspace.setReader(source);
    } catch (e) {
      if (latest.current.p?.path === path) setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  const visibleBatches = useMemo(() => {
    if (!batches.length) return [];
    const scenes = new Map(manuscript.map((section) => [section.id, section]));
    return batches.flatMap((batch) => {
      const section = scenes.get(batch.section);
      return section ? [rebaseEntities(batch, section)] : [];
    });
  }, [batches, manuscript]);
  return {
    batches: visibleBatches,
    selected,
    busy,
    error: error || analysisError,
    create,
    choose,
    open: openSource,
    close: () => setSelected(null),
  };
}
export type InlineEntitiesController = ReturnType<typeof useInlineEntities>;
