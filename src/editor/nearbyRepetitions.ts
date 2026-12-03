import { Prec, StateEffect, StateField, type EditorState } from '@codemirror/state';
import { Decoration, EditorView, keymap } from '@codemirror/view';
import type { Span } from './composite';
import { normalizedTerm } from './normalizedSearch';
import { immersiveWriting } from './focus';

const wordPattern = /[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:['’‘ʼ][\p{L}\p{N}][\p{L}\p{N}\p{M}]*)*/gu;
const clear = StateEffect.define<void>();
const repetition = Decoration.mark({ class: 'cm-nearby-repetition' });

export function nearbyOccurrences(state: EditorState, spans: Span[]) {
  const { from, to } = state.selection.main;
  const selected = state.sliceDoc(from, to);
  const token = selected.matchAll(wordPattern).next().value;
  if (!token || token[0] !== selected) return [];
  const span = spans.find((scene) => scene.from <= from && scene.to >= to);
  if (!span) return [];
  const line = state.doc.lineAt(from);
  // An empty line separates paragraphs. A soft line break stays inside one.
  function paragraphEdge(boundary: number, step: -1 | 1) {
    let number = line.number;
    let crossedGap = false;
    let inGap = false;
    while (number !== boundary) {
      const blank = !state.doc.line(number + step).text.trim();
      if (blank && !inGap) {
        if (crossedGap) break;
        crossedGap = true;
      }
      inGap = blank;
      number += step;
    }
    return number;
  }
  const start = paragraphEdge(state.doc.lineAt(span.from).number, -1);
  const end = paragraphEdge(state.doc.lineAt(span.to).number, 1);
  const offset = Math.max(span.from, state.doc.line(start).from);
  const text = state.sliceDoc(offset, Math.min(span.to, state.doc.line(end).to));
  const term = normalizedTerm(selected);
  const matches = [...text.matchAll(wordPattern)];
  if (!matches.some((match) => match.index + offset === from && match[0].length === to - from))
    return [];
  return matches.flatMap((match) => {
    const position = offset + match.index;
    return position !== from && normalizedTerm(match[0]) === term
      ? [repetition.range(position, position + match[0].length)]
      : [];
  });
}

export function nearbyRepetitions(sectionField: StateField<Span[]>) {
  const field = StateField.define({
    create: () => Decoration.none,
    update(value, transaction) {
      if (
        transaction.docChanged ||
        transaction.state.readOnly ||
        transaction.state.facet(immersiveWriting) ||
        transaction.effects.some((effect) => effect.is(clear))
      )
        return Decoration.none;
      if (
        !transaction.selection ||
        transaction.startState.selection.eq(transaction.state.selection)
      )
        return value;
      return Decoration.set(
        nearbyOccurrences(transaction.state, transaction.state.field(sectionField)),
      );
    },
    provide: (state) => EditorView.decorations.from(state),
  });
  return [
    field,
    Prec.highest(
      keymap.of([
        {
          key: 'Escape',
          run(view) {
            if (!view.state.field(field).size) return false;
            view.dispatch({ effects: clear.of() });
            return true;
          },
        },
      ]),
    ),
  ];
}
