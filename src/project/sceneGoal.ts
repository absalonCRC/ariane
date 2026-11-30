import { countCharacters } from '../editor/countCharacters';
import type { GoalUnit, Section } from '../contracts/project';

export function countSceneGoal(
  unit: GoalUnit,
  scene: Section | undefined,
  sections: Section[],
  sessionWrittenChapters: string[],
  locale: string,
): number {
  if (unit === 'chapters') {
    const chapters = new Set(
      sections.filter((section) => section.kind === 'chapter' && !section.trashed).map((section) => section.id),
    );
    return new Set(sessionWrittenChapters.filter((id) => chapters.has(id))).size;
  }
  if (!scene) return 0;
  const text = scene.text;
  if (unit === 'characters') return countCharacters(text);
  if (unit === 'words') return text.match(/\S+/gu)?.length ?? 0;
  if (typeof Intl.Segmenter === 'function') {
    const sentences = new Intl.Segmenter(locale, { granularity: 'sentence' });
    return [...sentences.segment(text)].filter(({ segment }) => /[\p{L}\p{N}]/u.test(segment)).length;
  }
  return text.split(/[.!?]+/u).filter((sentence) => /[\p{L}\p{N}]/u.test(sentence)).length;
}
