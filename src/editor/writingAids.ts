import {
  Annotation,
  StateEffect,
  StateField,
  Transaction,
  type ChangeDesc,
  EditorState,
} from '@codemirror/state';
import { invertedEffects, isolateHistory } from '@codemirror/commands';
import { Decoration, EditorView, ViewPlugin, WidgetType } from '@codemirror/view';
import type { Section } from '../contracts/project';
import type { WritingAid } from '../contracts/writingAids';
import { blankMarker, formulationColors, writingAidLimit } from '../project/writingAids';
import type { Span } from './composite';
import { animateFormulation, formulationRoll } from './formulationRoll';
import { immersiveWriting } from './focus';

export interface EditorAid extends WritingAid {
  section: string;
  /** Absolute position in the current composition. */
  from: number | null;
}

export const movedPassages =
  Annotation.define<{ from: number; to: number; destination: number }[]>();
const blank = Decoration.mark({ class: 'cm-writing-blank' });
const trial = Decoration.mark({ class: 'cm-writing-trial' });

function mapPosition(changes: ChangeDesc, from: number, size: number) {
  const start = changes.mapPos(from, 1);
  const end = changes.mapPos(from + size, -1);
  return end - start === size ? start : null;
}

const setAid = StateEffect.define<{
  section: string;
  id: string;
  aid: EditorAid | null;
  position?: number;
}>({
  map(value, changes) {
    const { aid } = value;
    return aid?.from == null
      ? value
      : { ...value, aid: { ...aid, from: mapPosition(changes, aid.from, aid.quote.length) } };
  },
});
const setAnchor = StateEffect.define<{ section: string; id: string; from: number | null }>({
  map(value, changes) {
    return value.from === null ? value : { ...value, from: changes.mapPos(value.from, 1) };
  },
});
const showTrial = StateEffect.define<{
  section: string;
  id: string;
  alternative: boolean;
} | null>();

const field = StateField.define<EditorAid[]>({
  create: () => [],
  update(value, tr) {
    for (const effect of tr.effects) {
      if (!effect.is(setAid) && !effect.is(setAnchor)) continue;
      const { section, id } = effect.value;
      const index = value.findIndex((aid) => aid.section === section && aid.id === id);
      if (effect.is(setAnchor)) {
        if (index < 0 || value[index].from === effect.value.from) continue;
        const next = { ...value[index], from: effect.value.from };
        value = value.map((aid, at) => (at === index ? next : aid));
      } else if (effect.value.aid) {
        const next = effect.value.aid;
        if (effect.value.position !== undefined) {
          value = value.filter((_, at) => at !== index);
          value.splice(effect.value.position, 0, next);
        } else {
          value =
            index < 0 ? [...value, next] : value.map((aid, at) => (at === index ? next : aid));
        }
      } else if (index >= 0) {
        value = value.filter((_, at) => at !== index);
      }
    }
    return value;
  },
});

interface FocusRewrite {
  section: string;
  from: number;
  to: number;
  original: string;
  id: string;
  alternatives: EditorAid[];
}

const trackRewrite = StateEffect.define<FocusRewrite>();
const focusRewrite = StateField.define<FocusRewrite | null>({
  create: () => null,
  update(value, tr) {
    for (const effect of tr.effects) if (effect.is(trackRewrite)) return effect.value;
    return tr.docChanged || tr.selection || !tr.state.facet(immersiveWriting) ? null : value;
  },
});

function typedRewrite(tr: Transaction, spans: StateField<Span[]>, nextSpans: Span[]) {
  const state = tr.startState;
  if (state.readOnly || !state.facet(immersiveWriting)) return null;
  const typing = tr.isUserEvent('input.type');
  if (!typing && !tr.isUserEvent('delete.backward')) return null;
  if (state.selection.ranges.length !== 1 || tr.newSelection.ranges.length !== 1) return null;
  const selection = state.selection.main;
  const cursor = tr.newSelection.main;
  if (!cursor.empty) return null;
  const edits: { from: number; to: number }[] = [];
  tr.changes.iterChangedRanges((from, to) => edits.push({ from, to }));
  const [edit] = edits;
  if (edits.length !== 1) return null;

  if (selection.empty) {
    const active = state.field(focusRewrite);
    if (
      !active ||
      selection.head !== active.to ||
      edit.from < active.from ||
      edit.to > active.to ||
      cursor.head !== tr.changes.mapPos(active.to, 1)
    )
      return null;
    const span = nextSpans.find((entry) => entry.id === active.section);
    if (!span || cursor.head > span.to) return null;
    return { ...active, to: cursor.head };
  }

  // The DOM diff can leave common characters at either end of the replaced selection.
  if (
    !typing ||
    edit.from < selection.from ||
    edit.to > selection.to ||
    cursor.head !== tr.changes.mapPos(selection.to, 1) ||
    (cursor.head === selection.from && !tr.isUserEvent('input.type.compose')) ||
    selection.to - selection.from > writingAidLimit
  )
    return null;
  const original = state.sliceDoc(selection.from, selection.to);
  const span = state
    .field(spans)
    .find((entry) => entry.from <= selection.from && selection.to <= entry.to);
  if (
    !span ||
    !original.trim() ||
    !nextSpans.some((entry) => entry.id === span.id && cursor.head <= entry.to)
  )
    return null;
  return {
    section: span.id,
    from: selection.from,
    to: cursor.head,
    original,
    id: crypto.randomUUID(),
    alternatives: editorAids(state).filter(
      (aid) =>
        aid.kind === 'trial' &&
        aid.section === span.id &&
        aid.from === selection.from &&
        aid.quote === original,
    ),
  };
}

function rewriteEffects(tr: Transaction, rewrite: FocusRewrite): StateEffect<unknown>[] {
  const { section, from, to, original, id, alternatives } = rewrite;
  const quote = tr.newDoc.sliceString(from, to);
  const fits = quote.length <= writingAidLimit && !!quote.trim();
  const changed = fits && quote !== original;
  const adopted = changed ? alternatives.find((aid) => aid.value === quote) : undefined;
  const effects: StateEffect<unknown>[] = [trackRewrite.of(rewrite)];
  for (const aid of alternatives) {
    const next = fits
      ? { ...aid, from, quote, value: aid === adopted ? original : aid.value }
      : { ...aid, from: null };
    effects.push(setAid.of({ section, id: aid.id, aid: next }));
  }
  if (changed && !adopted && !alternatives.some((aid) => aid.value === original)) {
    effects.push(
      setAid.of({ section, id, aid: { section, id, kind: 'trial', from, quote, value: original } }),
    );
  } else {
    const position = editorAids(tr.startState).findIndex(
      (aid) => aid.section === section && aid.id === id,
    );
    if (position >= 0) effects.push(setAid.of({ section, id, aid: null, position }));
  }
  return effects;
}

class TrialPreview extends WidgetType {
  constructor(
    readonly text: string,
    readonly color: string | undefined,
  ) {
    super();
  }
  override eq(other: TrialPreview) {
    return this.text === other.text && this.color === other.color;
  }
  toDOM() {
    const span = document.createElement('span');
    span.className = 'cm-writing-trial';
    span.textContent = this.text;
    if (this.color) span.style.color = this.color;
    return span;
  }
}

export function writingAids(sections: Section[], spans: StateField<Span[]>) {
  const entries = field.init((state) =>
    state.field(spans).flatMap((span) =>
      (sections.find((section) => section.id === span.id)?.writingAids ?? []).map((aid) => ({
        ...aid,
        section: span.id,
        from: aid.from === null ? null : span.from + aid.from,
      })),
    ),
  );
  // The field identity remains module-local. This extender maps anchors in the
  // same transaction as the scene composition and the text.
  const map = EditorState.transactionExtender.of((tr) => {
    const moves = tr.annotation(movedPassages);
    if (!tr.docChanged && !moves) return null;
    const nextSpans = tr.state.field(spans);
    const rewrite = moves ? null : typedRewrite(tr, spans, nextSpans);
    const effects = rewrite ? rewriteEffects(tr, rewrite) : [];
    const explicit = rewrite ? [...tr.effects, ...effects] : tr.effects;
    for (const aid of tr.startState.field(field)) {
      if (
        aid.from === null ||
        explicit.some(
          (effect) =>
            (effect.is(setAid) || effect.is(setAnchor)) &&
            effect.value.section === aid.section &&
            effect.value.id === aid.id,
        )
      )
        continue;
      const old = aid.from;
      const size = aid.quote.length;
      const move = moves?.find((part) => part.from <= old && part.to >= old + size);
      let replaced = false;
      tr.changes.iterChangedRanges((from, to) => {
        if (from < old + size && to > old) replaced = true;
      });
      let from = move
        ? move.destination + old - move.from
        : replaced
          ? null
          : mapPosition(tr.changes, old, size);
      const span = nextSpans.find((span) => span.id === aid.section);
      if (
        !span ||
        from === null ||
        from < span.from ||
        from + size > span.to ||
        tr.newDoc.sliceString(from, from + size) !== aid.quote
      )
        from = null;
      if (old !== from) effects.push(setAnchor.of({ section: aid.section, id: aid.id, from }));
    }
    return effects.length ? { effects } : null;
  });
  const preview = StateField.define<{
    section: string;
    id: string;
    alternative: boolean;
  } | null>({
    create: () => null,
    update(value, tr) {
      for (const effect of tr.effects) if (effect.is(showTrial)) return effect.value;
      return tr.docChanged || tr.state.readOnly || tr.state.facet(immersiveWriting) ? null : value;
    },
    provide: (source) =>
      EditorView.decorations.compute([source, field], (state) => {
        const active = state.field(source);
        const aid =
          active &&
          state.field(field).find((row) => row.section === active.section && row.id === active.id);
        if (!active || !aid || aid.from === null) return Decoration.none;
        const alternatives = state
          .field(field)
          .filter(
            (row) =>
              row.kind === 'trial' &&
              row.section === aid.section &&
              row.from === aid.from &&
              row.quote === aid.quote &&
              row.value.trim(),
          );
        const color = formulationColors([aid.quote, ...alternatives.map((row) => row.value)]).get(
          aid.value,
        );
        const range =
          active.alternative && aid.value
            ? Decoration.replace({ widget: new TrialPreview(aid.value, color) })
            : trial;
        return Decoration.set([range.range(aid.from, aid.from + aid.quote.length)]);
      }),
  });
  return [
    entries,
    focusRewrite,
    map,
    preview,
    formulationRoll,
    invertedEffects.of((tr) => {
      const before = tr.startState.field(field);
      return tr.effects.flatMap<StateEffect<unknown>>((effect) => {
        if (!effect.is(setAid) && !effect.is(setAnchor)) return [];
        const { section, id } = effect.value;
        const index = before.findIndex((aid) => aid.section === section && aid.id === id);
        const previous = before[index];
        if (effect.is(setAid))
          return [
            setAid.of({
              section,
              id,
              aid: previous ?? null,
              position: effect.value.position === undefined ? undefined : index,
            }),
          ];
        if (
          previous &&
          (previous.from === null ||
            effect.value.from !== mapPosition(tr.changes, previous.from, previous.quote.length) ||
            tr.annotation(movedPassages))
        )
          return [setAnchor.of({ section, id, from: previous.from })];
        return [];
      });
    }),
    ViewPlugin.fromClass(
      class {
        decorations = Decoration.none;
        constructor(view: EditorView) {
          this.paint(view);
        }
        update(update: import('@codemirror/view').ViewUpdate) {
          if (update.docChanged || update.viewportChanged) this.paint(update.view);
        }
        paint(view: EditorView) {
          this.decorations = Decoration.set(
            view.visibleRanges.flatMap(({ from, to }) =>
              Array.from(view.state.sliceDoc(from, to).matchAll(/\[…\]/g), (match) =>
                blank.range(from + match.index, from + match.index + blankMarker.length),
              ),
            ),
          );
        }
      },
      { decorations: (plugin) => plugin.decorations },
    ),
  ];
}

export function editorAids(state: EditorState) {
  return state.field(field, false) ?? [];
}

export function changeAid(view: EditorView, aid: EditorAid, remove = false, history = false) {
  view.dispatch({
    effects: setAid.of({ section: aid.section, id: aid.id, aid: remove ? null : aid }),
    annotations: history ? isolateHistory.of('full') : Transaction.addToHistory.of(false),
  });
}

export function reattachAid(view: EditorView, previous: EditorAid, next: EditorAid) {
  if (previous.section === next.section) {
    changeAid(view, next, false, true);
    return;
  }
  view.dispatch({
    effects: [
      setAid.of({ section: previous.section, id: previous.id, aid: null }),
      setAid.of({ section: next.section, id: next.id, aid: next }),
    ],
    annotations: isolateHistory.of('full'),
  });
}

export function showWritingTrial(view: EditorView, aid: EditorAid | null, alternative = false) {
  view.dispatch({
    effects: showTrial.of(aid && { section: aid.section, id: aid.id, alternative }),
  });
}

export function adoptWritingTrial(view: EditorView, chosen: EditorAid, cycle = false, backwards = false) {
  const from = chosen.from;
  if (
    from === null ||
    chosen.kind !== 'trial' ||
    !chosen.value.trim() ||
    chosen.value === chosen.quote ||
    view.state.readOnly ||
    view.composing ||
    view.state.sliceDoc(from, from + chosen.quote.length) !== chosen.quote
  )
    return false;
  const entries = editorAids(view.state);
  const attached = entries.filter(
    (aid) =>
      aid.kind === 'trial' &&
      aid.section === chosen.section &&
      aid.from === from &&
      aid.quote === chosen.quote,
  );
  if (!attached.some((aid) => aid.id === chosen.id && aid.value === chosen.value)) return false;
  const before = view.state.doc;
  const effects = attached.map((aid) =>
    setAid.of({
      section: aid.section,
      id: aid.id,
      aid: { ...aid, quote: chosen.value, value: aid.id === chosen.id ? chosen.quote : aid.value },
      position: cycle && aid.id === chosen.id ? (backwards ? entries.indexOf(attached[0]) : entries.length - 1) : undefined,
    }),
  );
  view.dispatch({
    changes: { from, to: from + chosen.quote.length, insert: chosen.value },
    effects,
    selection: { anchor: from + chosen.value.length },
    annotations: isolateHistory.of('full'),
    userEvent: 'input',
  });
  return view.state.doc !== before;
}

export function cycleWritingTrial(
  view: EditorView,
  section: string,
  from: number,
  quote: string,
  onAdopted?: () => void,
  backwards = false,
) {
  if (
    view.state.readOnly ||
    view.composing ||
    view.state.sliceDoc(from, from + quote.length) !== quote
  )
    return false;
  const options = editorAids(view.state).filter(
    (aid) =>
      aid.kind === 'trial' &&
      aid.section === section &&
      aid.from === from &&
      aid.quote === quote &&
      aid.value !== quote &&
      aid.value.trim(),
  );
  const next = backwards ? options.at(-1) : options[0];
  if (!next) return false;
  const colors = formulationColors([quote, ...options.map((option) => option.value)]);
  return animateFormulation(
    view,
    { from, to: from + quote.length },
    next.value,
    colors.get(quote)!,
    colors.get(next.value)!,
    () => {
      const adopted = adoptWritingTrial(view, next, true, backwards);
      if (adopted) onAdopted?.();
      return adopted;
    },
  );
}

export function writeWithAid(
  view: EditorView,
  from: number,
  to: number,
  insert: string,
  aid?: EditorAid,
  remove = false,
) {
  const before = view.state;
  view.dispatch({
    changes: { from, to, insert },
    effects: aid ? [setAid.of({ section: aid.section, id: aid.id, aid: remove ? null : aid })] : [],
    selection: { anchor: from + insert.length },
    annotations: isolateHistory.of('full'),
    userEvent: 'input',
  });
  return view.state.doc !== before.doc || view.state.field(field) !== before.field(field);
}
