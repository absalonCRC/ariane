import type { ChangeSet, Text } from '@codemirror/state';

interface ChangedLines {
  fromA: number;
  toA: number;
  fromB: number;
  toB: number;
}

/** Whole logical lines on both sides of an edit, with overlapping edits merged. */
export function changedLines(before: Text, after: Text, changes: ChangeSet): ChangedLines[] {
  const ranges: ChangedLines[] = [];
  changes.iterChangedRanges((oldStart, oldEnd, newStart, newEnd) => {
    const fromA = before.lineAt(oldStart).from,
      toA = before.lineAt(oldEnd).to;
    const fromB = after.lineAt(newStart).from,
      toB = after.lineAt(newEnd).to;
    const previous = ranges.at(-1);
    if (previous && (fromA <= previous.toA || fromB <= previous.toB)) {
      previous.toA = Math.max(previous.toA, toA);
      previous.toB = Math.max(previous.toB, toB);
    } else {
      ranges.push({ fromA, toA, fromB, toB });
    }
  });
  return ranges;
}
