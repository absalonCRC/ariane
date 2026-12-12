import { useEffect, useMemo, useRef, useState } from 'react';
import type { Annotation } from '../contracts/annotations';
import type { Project } from '../contracts/project';
import { t } from '../i18n';
import { native, request } from '../platform/client';
import { captureAnchor, inspectAnchor, type AnnotationTarget } from './annotations';
import type { ProjectController } from './useProject';

export type InlineAnnotation = {
  annotation: Annotation;
  section: string;
  from: number;
  to: number;
  text: string;
};
export interface InlineAnnotationTools {
  entries: InlineAnnotation[];
  save: (target: AnnotationTarget, note: string, previous?: Annotation) => Promise<void>;
  openMargin?: () => void;
  selectInMargin?: boolean;
  registerFlusher?: ProjectController['registerTagFlusher'];
  scope?: string;
}

export function useInlineAnnotations(
  project: Project | null,
  doc: Pick<ProjectController, 'flush' | 'ref' | 'generation' | 'status' | 'registerTagFlusher'>,
  fail: (e: unknown) => void,
) {
  const path = project?.path;
  const branch = project?.activeBranch;
  const scope = JSON.stringify([path, branch, doc.generation]);
  const current = useRef(scope);
  current.current = scope;
  const [epoch, setEpoch] = useState(0);
  const [loaded, setLoaded] = useState<{ scope: string; items: Annotation[] }>();
  const invalidate = () => setEpoch((value) => value + 1);
  useEffect(() => {
    if (!native || !path) return;
    let alive = true;
    void request('annotations', { projectPath: path })
      .then((items) => {
        if (alive && current.current === scope) setLoaded({ scope, items });
      })
      .catch((error) => {
        if (alive && current.current === scope) fail(error);
      });
    return () => {
      alive = false;
    };
  }, [path, scope, epoch, fail]);
  const entries = useMemo(() => {
    if (!project || !loaded || loaded.scope !== scope) return [];
    return loaded.items.flatMap((annotation) =>
      [annotation, annotation.peer].flatMap((anchor) => {
        if (!anchor) return [];
        const { match } = inspectAnchor(anchor, project.sections);
        return match
          ? [
              {
                annotation,
                section: match.section,
                from: match.from,
                to: match.from + anchor.quote.length,
                text: anchor.quote,
              },
            ]
          : [];
      }),
    );
  }, [project, project?.sections, loaded, scope, doc.status]);
  const save: InlineAnnotationTools['save'] = async (target, note, previous) => {
    if (!native || !path) return;
    await doc.flush();
    const active = doc.ref.current;
    const section = active?.sections.find((item) => item.id === target.section);
    const changed = () => new Error(t('Le passage a changé. Sélectionnez-le à nouveau pour l’annoter.'));
    if (current.current !== scope || active?.path !== path || active.activeBranch !== branch || !section)
      throw changed();
    let from = target.from;
    if (section.text !== target.original) {
      if (!target.margin) throw changed();
      const anchor = captureAnchor({ ...section, text: target.original }, target.from, target.to);
      const { match } = inspectAnchor({ ...anchor, sceneRevision: undefined }, [section]);
      if (!match) throw changed();
      from = match.from;
    }
    const to = from + target.text.length;
    if (section.text.slice(from, to) !== target.text) throw changed();
    const row = previous
      ? await request('updateAnnotation', {
          projectPath: path,
          branch,
          id: previous.id,
          revision: previous.revision,
          note,
          done: previous.done,
        })
      : await request('addAnnotation', {
          projectPath: path,
          branch,
          requestId: target.requestId,
          margin: target.margin,
          section: target.section,
          revision: section.revision,
          from,
          to,
          note,
        });
    if (current.current !== scope) return;
    setLoaded((old) => ({
      scope,
      items: [
        ...(old?.scope === scope ? old.items.filter((value) => value.id !== row.id) : []),
        row,
      ],
    }));
    invalidate();
  };
  return { tools: native ? { entries, save, registerFlusher: doc.registerTagFlusher, scope } : undefined, invalidate };
}
