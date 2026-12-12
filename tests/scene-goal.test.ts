import { ChangeSet } from '@codemirror/state';
import { expect, it } from 'vitest';
import type { Section } from '../src/contracts/project';
import { editedSpans } from '../src/editor/composite';
import { countSceneGoal } from '../src/project/sceneGoal';

const section = (id: string, kind: Section['kind'], text = ''): Section => ({
  id, kind, text, parent: null, position: 0, title: id, revision: 0,
  synopsis: '', status: '', goal: 0,
});

it('counts the chosen unit and only distinct, existing session chapters', () => {
  const scene = section('scene', 'scene', 'Un café. Deux phrases!');
  const chapters = [section('one', 'chapter'), section('two', 'chapter'),
    { ...section('trash', 'chapter'), trashed: true }, scene];
  expect(countSceneGoal('words', scene, chapters, [], 'fr')).toBe(4);
  expect(countSceneGoal('characters', section('s', 'scene', 'e\u0301 👨‍👩‍👧‍👦'), chapters, [], 'fr')).toBe(3);
  expect(countSceneGoal('sentences', scene, chapters, [], 'fr')).toBe(2);
  expect(countSceneGoal('chapters', undefined, chapters, ['one', 'one', 'two', 'trash', 'missing'], 'fr')).toBe(2);
  expect(countSceneGoal('chapters', undefined, chapters, [], 'fr')).toBe(0);
});

it('assigns insertions at a scene boundary once and spanning edits to both scenes', () => {
  const spans = [{ id: 'a', from: 0, to: 3, title: 'a' }, { id: 'b', from: 3, to: 6, title: 'b' }];
  expect([...editedSpans(spans, ChangeSet.of({ from: 3, insert: 'x' }, 6))]).toEqual(['b']);
  expect([...editedSpans(spans, ChangeSet.of({ from: 2, to: 4 }, 6))]).toEqual(['a', 'b']);
  expect([...editedSpans(spans, ChangeSet.of({ from: 6, insert: 'x' }, 6))]).toEqual(['b']);
});
