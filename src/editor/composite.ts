import type { Section } from '../contracts/project';
import { ChangeDesc } from '@codemirror/state';
import { StateField, StateEffect } from '@codemirror/state';
import { invertedEffects } from '@codemirror/commands';
export interface Span {
  id: string;
  from: number;
  to: number;
  title: string;
}
export function compose(sections: Section[]) {
  const chunks: string[] = [];
  const spans: Span[] = [];
  let length = 0;
  sections.forEach((s, i) => {
    const from = length;
    const text = s.text;
    chunks.push(text);
    length += text.length;
    // At this point any preceding scene already ends with the two-line separator.
    const separated = text.endsWith('\n\n') || (i > 0 && (text === '' || text === '\n'));
    if (i < sections.length - 1 && !separated) {
      chunks.push('\n\n');
      length += 2;
    }
    spans.push({ id: s.id, from, to: length, title: s.title });
  });
  return { text: chunks.join(''), spans };
}

function firstEndingAtOrAfter(spans: Span[], position: number) {
  let low = 0,
    high = spans.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (spans[mid].to < position) low = mid + 1;
    else high = mid;
  }
  return low;
}

export function mapSpans(spans: Span[], changes: ChangeDesc): Span[] {
  let first = changes.length;
  changes.iterChangedRanges((from) => {
    first = Math.min(first, from);
  });
  let mapped: Span[] | undefined;
  for (let i = firstEndingAtOrAfter(spans, first); i < spans.length; i++) {
    const span = spans[i];
    const from = i ? changes.mapPos(span.from, -1) : 0;
    const to = i === spans.length - 1 ? changes.newLength : changes.mapPos(span.to, -1);
    if (from !== span.from || to !== span.to) {
      mapped ??= spans.slice();
      mapped[i] = { ...span, from, to };
    }
  }
  return mapped ?? spans;
}
export function touchedSpans(spans: Span[], changes: ChangeDesc): Set<string> {
  const ids = new Set<string>();
  changes.iterChangedRanges((from, to) => {
    for (let i = firstEndingAtOrAfter(spans, from); i < spans.length && spans[i].from <= to; i++)
      ids.add(spans[i].id);
  });
  return ids;
}

/** Text edits use half-open scene ranges so a boundary insertion belongs to one scene. */
export function editedSpans(spans: Span[], changes: ChangeDesc): Set<string> {
  const ids = new Set<string>();
  changes.iterChangedRanges((from, to) => {
    const first = firstEndingAtOrAfter(spans, from + 1);
    if (from === to) {
      const span = spans[first] ?? spans.at(-1);
      if (span) ids.add(span.id);
      return;
    }
    for (let i = first; i < spans.length && spans[i].from < to; i++) ids.add(spans[i].id);
  });
  return ids;
}

/** Scene ownership is part of undo history, including edits spanning scenes. */
export function sectionMapping(initial: Span[]) {
  const restore = StateEffect.define<Span[]>({ map: (value, changes) => mapSpans(value, changes) });
  const field = StateField.define<Span[]>({
    create: () => initial,
    update(value, tr) {
      for (const e of tr.effects) if (e.is(restore)) return e.value;
      return tr.docChanged ? mapSpans(value, tr.changes) : value;
    },
  });
  const inversion = invertedEffects.of((tr) =>
    tr.docChanged ? [restore.of(tr.startState.field(field))] : [],
  );
  return { field, extensions: [field, inversion] };
}
