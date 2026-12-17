import { useCallback, useEffect, useState } from 'react';
import type { GoalUnit, Section } from '../contracts/project';
import { localeTag } from '../i18n';
import { countSceneGoal } from './sceneGoal';
import type { ProjectController } from './useProject';

export function useSceneGoal(
  doc: Pick<ProjectController, 'project' | 'settings' | 'ref' | 'subscribeEdits'>,
  scene?: Section,
  unit: GoalUnit = 'words',
  goal = 0,
) {
  const [count, setCount] = useState(0);
  const id = scene?.id;
  const enabled = goal > 0;
  const chapters = doc.settings.sessionWrittenChapters;
  const locale = localeTag();
  const readCount = useCallback(
    (measure: GoalUnit) => {
      const project = doc.ref.current;
      if (!project) return 0;
      const selected = project.sections.find((section) => section.id === id);
      return countSceneGoal(measure, selected, project.sections, chapters ?? [], locale);
    },
    [doc.ref, id, chapters, locale],
  );
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      timer = undefined;
      setCount(enabled ? readCount(unit) : 0);
    };
    update();
    const stop = doc.subscribeEdits((ids) => {
      if (enabled && unit !== 'chapters' && id && [...ids].includes(id) && timer === undefined)
        timer = setTimeout(update, 150);
    });
    return () => {
      if (timer) clearTimeout(timer);
      stop();
    };
  }, [doc.project, doc.subscribeEdits, id, unit, enabled, readCount]);
  return { count, readCount };
}
