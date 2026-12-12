import type { ChangeSet, Text } from '@codemirror/state';
import { changedLines } from './changedLines';
import { countWords } from './countMetrics';

/** Include boundary words when computing the change in the writing-session total. */
export function writingWordDelta(before: Text, after: Text, changes: ChangeSet): number {
  let delta = 0;
  for (const { fromA, toA, fromB, toB } of changedLines(before, after, changes)) {
    delta += countWords(after.sliceString(fromB, toB)) - countWords(before.sliceString(fromA, toA));
  }
  return delta;
}
