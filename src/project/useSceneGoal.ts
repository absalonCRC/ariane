import { useEffect, useState } from 'react';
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
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      timer = undefined;
      const project = doc.ref.current;
      const selected = project?.sections.find((section) => section.id === id);
      setCount(enabled && project && (selected || unit === 'chapters')
        ? countSceneGoal(unit, selected, project.sections, chapters ?? [], locale)
        : 0);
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
  }, [doc.project, doc.subscribeEdits, doc.ref, id, unit, enabled, chapters, locale]);
  return count;
}
