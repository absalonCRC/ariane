import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { FilterPosition } from '../../contracts/writingSession';
import type { PassageFilter } from '../../tags/TagFilterView';
import type { Project } from '../../contracts/project';
import type { EntityBatch } from '../../contracts/entities';
import type { Source } from '../../contracts/sources';
import type { EntityManagerController } from '../../entities/useEntityManager';
import type { MemoryView } from '../../enrichment/useMemory';
import type { EditorHandle } from '../../editor/types';
import type { ProjectController } from '../../project/useProject';
import { measureText } from '../../editor/countMetrics';
import { localizeMessage, t } from '../../i18n';
import { evaluateQuery } from '../../search/evaluateQuery';
import { queryLabel } from '../../search/resolveQuery';
import { taggedPassages, type TagPassage } from '../../tags/passages';
import type { EffectiveTag } from '../../tags/model';

const emptyPassages: TagPassage[] = [];

interface FilterInput {
  project: Project | null;
  active: string | null;
  historyMode: boolean;
  palette: string | null;
  editor: RefObject<EditorHandle | null>;
  reader: Source | null;
  memoryView: MemoryView | null;
  entityAnalysisEnabled: boolean;
  annotationsOpen: boolean;
  manager: Pick<EntityManagerController, 'catalog' | 'batches' | 'sources'>;
  batches: EntityBatch[];
  stageSettings: ProjectController['stageSettings'];
  removeAssignment: ProjectController['removeTagAssignment'];
  enterTagFilter: () => void;
  prepareProperties: (automatic: boolean) => void;
}
export function useManuscriptFilters({
  project,
  active,
  historyMode,
  palette,
  editor,
  reader,
  memoryView,
  entityAnalysisEnabled,
  annotationsOpen,
  manager,
  batches,
  stageSettings,
  removeAssignment,
  enterTagFilter,
  prepareProperties,
}: FilterInput) {
  const [, rerender] = useState(0);
  const position = project?.settings.filterPosition;
  const tagViewMode = position?.mode ?? 'text';
  function setFilter(next: FilterPosition | null) {
    if (!project || (!next && !project.settings.filterPosition)) return;
    stageSettings({ filterPosition: next });
    rerender((n) => n + 1);
  }
  function toggleFilterMode() {
    if (position) setFilter({ ...position, mode: position.mode === 'text' ? 'table' : 'text' });
  }
  const [lineDetail, setLineDetail] = useState<{
    project: string;
    section: string;
    node: string | null;
    tag?: string;
  } | null>(null);
  const openProperties = (section: string, node: string | null, tag?: string) => {
    if (!project) return;
    prepareProperties(!!tag);
    setLineDetail({ project: project.path, section, node, tag });
  };
  const lineDetailVisible =
    lineDetail !== null &&
    project !== null &&
    lineDetail.project === project.path &&
    project.sections.some(
      (s) =>
        !s.trashed &&
        s.id === lineDetail.section &&
        (lineDetail.node === null
          ? !lineDetail.tag || s.tagIds?.includes(lineDetail.tag)
          : s.outline?.nodes.some(
              (n) =>
                n.id === lineDetail.node && (!lineDetail.tag || n.tagIds?.includes(lineDetail.tag)),
            )),
    ) &&
    (!lineDetail.tag ||
      project.smartTags?.some((tag) => tag.id === lineDetail.tag && tag.properties?.length)) &&
    !historyMode;
  useEffect(() => {
    setLineDetail(null);
  }, [project?.path, active]);
  useEffect(() => {
    if (historyMode) setLineDetail(null);
  }, [historyMode]);
  const tagId = position && 'tag' in position ? position.tag : null;
  const singleTag = tagId ? project?.smartTags?.find((tag) => tag.id === tagId) : undefined;
  let activeFilter: PassageFilter | null = null;
  if (project && singleTag) {
    activeFilter = { kind: 'tag', tag: singleTag, passages: taggedPassages(project, singleTag.id) };
  } else if (project && position && 'query' in position) {
    const { query, name } = position;
    let label = t('Recherche structurée');
    try {
      label = queryLabel(query, project.smartTags ?? [], manager.catalog, {and: t('et'), or: t('ou')}) || label;
      const { passages, ambiguous, pending } = evaluateQuery(
        project,
        query,
        manager.catalog,
        [...batches, ...manager.batches],
        manager.sources,
      );
      const notice = ambiguous
        ? t('Des mentions homonymes restent à résoudre : {0}', { 0: ambiguous })
        : pending && entityAnalysisEnabled
          ? pending === 1
            ? t('Les mentions d’un texte restent à analyser.')
            : t('Il reste à analyser les mentions de {0} textes.', { 0: pending })
          : undefined;
      activeFilter = { kind: 'query', name, label, passages, notice };
    } catch (e) {
      activeFilter = {
        kind: 'query',
        name,
        label,
        passages: emptyPassages,
        notice: localizeMessage(e),
      };
    }
  }
  const filterPassages = activeFilter?.passages ?? emptyPassages;
  const filterCounts = useMemo(() => {
    const text = filterPassages.map((passage) => passage.text).join('\n');
    return {
      ...measureText({ id: 'filter', version: 0, text }),
      lines: filterPassages.length ? text.split('\n').length : 0,
    };
  }, [filterPassages]);
  useEffect(() => {
    if (tagId && !singleTag) setFilter(null);
  }, [tagId, singleTag]);
  const location = useRef({ path: project?.path, active });
  useEffect(() => {
    if (location.current.path === project?.path && location.current.active !== active && position)
      setFilter(null);
    location.current = { path: project?.path, active };
  }, [project?.path, active]);
  useEffect(() => {
    if (palette || historyMode) setFilter(null);
  }, [palette, historyMode]);
  const openTagFilter = (id: string) => {
    if (!project) return;
    setLineDetail(null);
    enterTagFilter();
    setFilter({ tag: id, mode: 'text' });
  };
  const closeFilter = () => {
    setFilter(null);
    requestAnimationFrame(() => editor.current?.focus());
  };
  useEffect(() => {
    if (reader || memoryView || annotationsOpen || palette) setLineDetail(null);
  }, [reader, memoryView, annotationsOpen, palette]);
  const removeTagAssignment = async (assignment: EffectiveTag) => {
    if (
      assignment.node &&
      editor.current?.removeSmartTag(assignment.section, assignment.node, assignment.tag.id)
    ) {
      setLineDetail((current) => (current ? { ...current } : current));
      return;
    }
    await removeAssignment(assignment.section, assignment.node, assignment.tag.id);
  };
  const tagRemovalLabel = (assignment: EffectiveTag) => {
    const owner = project?.sections.find((s) => s.id === assignment.section),
      node = owner?.outline?.nodes.find((n) => n.id === assignment.node);
    const origin = node
      ? owner!.title + ' · ' + owner!.text.slice(node.start).split('\n')[0].slice(0, 60)
      : (owner?.title ?? '');
    return t('Retirer le tag {0} de {1}', { 0: assignment.tag.name, 1: origin });
  };
  return {
    lineDetail,
    setLineDetail,
    openProperties,
    lineDetailVisible,
    activeFilter,
    setFilter,
    tagViewMode,
    toggleFilterMode,
    filterCounts,
    openTagFilter,
    closeFilter,
    removeTagAssignment,
    tagRemovalLabel,
  };
}
export type ManuscriptFilters = ReturnType<typeof useManuscriptFilters>;
