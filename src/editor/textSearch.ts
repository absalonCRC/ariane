import { StateEffect, StateField, type EditorState, type Transaction } from '@codemirror/state';
import {
  normalizedMatches,
  normalizedTerm,
  normalizeText,
  visitNormalizedMatches,
  type NormalizedText,
  type TextMatch as Match,
} from './normalizedSearch';
import {
  Decoration,
  EditorView,
  ViewPlugin,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view';
import { contourMark } from './matchContours';
import { changedLines } from './changedLines';

type SearchHighlight = {
  current: Match | null;
  matches: Match[];
  text?: string;
  normalized?: NormalizedText;
};
export interface SearchPosition {
  query: string;
  index: number;
  total: number;
  singleScene: boolean;
}
export type SearchDirection = 'first' | 'current' | 'next' | 'previous';

function firstAtOrAfter(matches: Match[], position: number) {
  let low = 0,
    high = matches.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (matches[mid].from < position) low = mid + 1;
    else high = mid;
  }
  return low;
}

type SearchState = SearchHighlight & { index: number };
const setMatch = StateEffect.define<SearchHighlight | null>();

function searchDecoration(match: Match, current: boolean) {
  return current
    ? contourMark('cm-text-search-match current', match.from, match.to)
    : Decoration.mark({ class: 'cm-text-search-match' }).range(match.from, match.to);
}

function changeMark(set: DecorationSet, match: Match, current: boolean) {
  return set.update({
    filterFrom: match.from,
    filterTo: match.to,
    filter: (from, to) => from !== match.from || to !== match.to,
    add: [searchDecoration(match, current)],
  });
}

function visibleMarks(view: EditorView, highlight: SearchState | null) {
  if (!highlight?.current) return Decoration.none;
  const { current, matches } = highlight;
  const marks = [];
  let drawn = 0;
  for (const range of view.visibleRanges) {
    // A multi-line match can start before this visible range.
    let i = Math.max(drawn, firstAtOrAfter(matches, range.from) - 1);
    while (i < matches.length && matches[i].from < range.to) {
      const match = matches[i++];
      if (match.to <= range.from) continue;
      marks.push(
        highlight.text === undefined
          ? contourMark('cm-source-occurrence', match.from, match.to)
          : searchDecoration(match, match === current),
      );
    }
    drawn = i;
  }
  return Decoration.set(marks);
}

function searchMarks(field: StateField<SearchState | null>) {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = visibleMarks(view, view.state.field(field));
      }
      update(update: ViewUpdate) {
        const before = update.startState.field(field),
          after = update.state.field(field);
        if (update.viewportChanged || before?.matches !== after?.matches) {
          this.decorations = visibleMarks(update.view, after);
        } else if (before?.current !== after?.current) {
          for (const match of [before?.current, after?.current]) {
            if (
              match &&
              update.view.visibleRanges.some((r) => match.from < r.to && match.to > r.from)
            )
              this.decorations = changeMark(this.decorations, match, match === after?.current);
          }
        }
      }
    },
    { decorations: (plugin) => plugin.decorations },
  );
}

function updateMatches(previous: Match[], query: string, tr: Transaction) {
  const term = normalizedTerm(query);
  if (!term) return [];
  // A phrase containing a newline may span arbitrarily many edited lines.
  if (term.includes('\n')) return normalizedMatches(tr.newDoc.toString(), query);
  const matches: Match[] = [];
  let i = 0,
    shift = 0;
  function keepUntil(position: number) {
    while (i < previous.length && previous[i].from < position) {
      const m = previous[i++];
      matches.push(shift ? { from: m.from + shift, to: m.to + shift } : m);
    }
  }
  for (const { fromA, toA, fromB, toB } of changedLines(tr.startState.doc, tr.newDoc, tr.changes)) {
    keepUntil(fromA);
    i = firstAtOrAfter(previous, toA);
    const line = normalizeText(tr.newDoc.sliceString(fromB, toB));
    visitNormalizedMatches(line, term, (from, to) =>
      matches.push({ from: fromB + from, to: fromB + to }),
    );
    shift = toB - toA;
  }
  keepUntil(Infinity);
  return matches;
}

function position(highlight: SearchHighlight | null) {
  if (!highlight) return null;
  const { matches, current } = highlight;
  return { ...highlight, index: current ? firstAtOrAfter(matches, current.from) + 1 : 0 };
}

export const textSearchHighlight = StateField.define<SearchState | null>({
  create: () => null,
  update(value, transaction) {
    for (let i = transaction.effects.length - 1; i >= 0; i--) {
      const effect = transaction.effects[i];
      if (effect.is(setMatch)) {
        const next = effect.value;
        if (value?.matches === next?.matches && value?.current === next?.current) return value;
        return position(next);
      }
    }
    if (!transaction.docChanged || !value) return value;
    if (value.text === undefined) return null;
    const matches = updateMatches(value.matches, value.text, transaction);
    const start = value.current ? transaction.changes.mapPos(value.current.from, 1) : 0;
    const current = matches[firstAtOrAfter(matches, start)] ?? matches[0] ?? null;
    return position({ text: value.text, matches, current });
  },
  provide: (field) => [
    // Keep the selection for keyboard navigation, but let the circle mark this exact match.
    EditorView.editorAttributes.compute([field, 'selection'], (state): Record<string, string> => {
      const highlight = state.field(field);
      const selection = state.selection.main;
      return highlight?.text !== undefined &&
        highlight.current !== null &&
        state.selection.ranges.length === 1 &&
        selection.from === highlight.current.from &&
        selection.to === highlight.current.to
        ? { class: 'cm-text-search-selection' }
        : {};
    }),
    searchMarks(field),
  ],
});

export function markSourceOccurrence(view: EditorView, match: Match | null) {
  view.dispatch({ effects: setMatch.of(match && { current: match, matches: [match] }) });
}

function searchResults(state: EditorState, text: string) {
  const cached = state.field(textSearchHighlight, false);
  if (cached?.text === text) return cached;
  if (!text.trim()) return { text, matches: [] };
  // The field drops this copy on edits, on close, and when marking a source.
  const normalized = cached?.normalized ?? normalizeText(state.doc.toString());
  return { text, normalized, matches: normalizedMatches(normalized, text) };
}

export function findTextMatch(
  state: EditorState,
  text: string,
  direction: SearchDirection = 'current',
  matches = searchResults(state, text).matches,
): Match | null {
  if (!text) return null;
  if (direction === 'first') return matches[0] ?? null;
  const selection = state.selection.main;
  if (direction === 'previous')
    return matches[firstAtOrAfter(matches, selection.from) - 1] ?? matches.at(-1) ?? null;
  const start = direction === 'next' ? selection.to : selection.from;
  return matches[firstAtOrAfter(matches, start)] ?? matches[0] ?? null;
}

export function highlightTextMatch(
  view: EditorView,
  text: string,
  direction: SearchDirection = 'current',
  preserveSelection = false,
  reveal?: (match: Match) => void,
) {
  const results = searchResults(view.state, text);
  const { matches } = results;
  const match = findTextMatch(view.state, text, direction, matches);
  if (match) reveal?.(match);
  const previous = view.state.field(textSearchHighlight);
  const selection = view.state.selection.main;
  const clearSelection =
    !preserveSelection &&
    !match &&
    previous?.current &&
    selection.from === previous.current.from &&
    selection.to === previous.current.to;
  view.dispatch({
    effects: match
      ? [
          setMatch.of({ ...results, current: match }),
          EditorView.scrollIntoView(match.from, { y: 'center' }),
        ]
      : [setMatch.of(text ? { ...results, current: null } : null)],
    ...(match
      ? { selection: { anchor: match.from, head: match.to } }
      : clearSelection
        ? { selection: { anchor: selection.from } }
        : {}),
  });
}
