// @vitest-environment jsdom
import { history, redo, undo } from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import { Compartment, EditorState, Transaction } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { expect, it } from 'vitest';
import type { Section } from '../src/contracts/project';
import { compose, sectionMapping } from '../src/editor/composite';
import { nearbyOccurrences, nearbyRepetitions } from '../src/editor/nearbyRepetitions';
import { liveMarkdown } from '../src/editor/markdown';
import { outlineEditor } from '../src/editor/outline/state';
import {
  adoptWritingTrial,
  changeAid,
  cycleWritingTrial,
  editorAids,
  showWritingTrial,
  writeWithAid,
  writingAids,
} from '../src/editor/writingAids';
import { passageMarkers, updateAnnotationMarkers } from '../src/editor/passageMarkers';
import { immersiveWriting } from '../src/editor/focus';
import { formulationColors, nextBlank } from '../src/project/writingAids';

const scene = (id: string, text: string): Section => ({
  id,
  text,
  parent: null,
  title: id,
  kind: 'scene',
  position: 0,
  revision: 0,
  synopsis: '',
  status: '',
  goal: 0,
});

function setup(sections: Section[]) {
  const focus = new Compartment();
  const { text, spans } = compose(sections);
  const mapping = sectionMapping(spans);
  const outline = outlineEditor(sections, spans, mapping.field);
  const view = new EditorView({
    state: EditorState.create({
      doc: text,
      extensions: [
        history(),
        focus.of([]),
        markdown(),
        liveMarkdown,
        mapping.extensions,
        outline.extensions,
        writingAids(sections, mapping.field),
        passageMarkers(mapping.field, () => {}),
        nearbyRepetitions(mapping.field),
      ],
    }),
  });
  return { view, outline, focus };
}

it('keeps alternatives on the adopted wording and restores the whole group on undo', () => {
  const { view } = setup([scene('one', 'Le vieux phare.')]);
  try {
    const chosen = { id: 'first', section: 'one', kind: 'trial' as const, from: 0, quote: 'Le vieux phare', value: 'Le fanal' };
    const other = { ...chosen, id: 'second', value: 'La vieille tour' };
    changeAid(view, chosen);
    changeAid(view, other);
    expect(view.dom.querySelectorAll('.cm-passage-chevron')).toHaveLength(1);
    expect(adoptWritingTrial(view, chosen)).toBe(true);
    expect(view.state.doc.toString()).toBe('Le fanal.');
    expect(editorAids(view.state)).toEqual([
      { ...chosen, quote: 'Le fanal', value: 'Le vieux phare' },
      { ...other, quote: 'Le fanal' },
    ]);
    expect(view.dom.querySelectorAll('.cm-passage-chevron')).toHaveLength(1);
    expect(undo(view)).toBe(true);
    expect(view.state.doc.toString()).toBe('Le vieux phare.');
    expect(editorAids(view.state)).toEqual([chosen, other]);
  } finally {
    view.destroy();
  }
});

it('rolls once through each alternative, keeps the chevron and restores the cycle on undo', () => {
  const { view } = setup([scene('one', 'Le vieux phare.')]);
  try {
    const draft = { id: 'first', section: 'one', kind: 'trial' as const, from: 0, quote: 'Le vieux phare', value: 'Le fanal' };
    changeAid(view, draft);
    changeAid(view, { ...draft, id: 'second', value: 'La vieille tour' });
    const position = () => view.dom.querySelector('.cm-passage-chevron')?.getAttribute('data-position');
    expect(position()).toBe('1/3');
    expect(cycleWritingTrial(view, 'one', 0, 'Le vieux phare', undefined, true)).toBe(true);
    expect(view.state.doc.toString()).toBe('La vieille tour.');
    expect(position()).toBe('3/3');
    expect(undo(view)).toBe(true);
    expect(position()).toBe('1/3');
    expect(cycleWritingTrial(view, 'one', 0, 'Le vieux phare')).toBe(true);
    expect(view.state.doc.toString()).toBe('Le fanal.');
    expect(view.dom.querySelectorAll('[aria-label="Formulation suivante"]')).toHaveLength(1);
    expect(position()).toBe('2/3');
    expect(cycleWritingTrial(view, 'one', 0, 'Le fanal')).toBe(true);
    expect(view.state.doc.toString()).toBe('La vieille tour.');
    expect(undo(view)).toBe(true);
    expect(view.state.doc.toString()).toBe('Le fanal.');
    expect(view.dom.querySelector('.cm-formulation-roll')).toBeNull();
    expect(editorAids(view.state).map((aid) => aid.value)).toEqual(['La vieille tour', 'Le vieux phare']);
    expect(redo(view)).toBe(true);
    expect(cycleWritingTrial(view, 'one', 0, 'La vieille tour')).toBe(true);
    expect(view.state.doc.toString()).toBe('Le vieux phare.');
    expect(editorAids(view.state).map((aid) => aid.value)).toEqual(['Le fanal', 'La vieille tour']);
  } finally {
    view.destroy();
  }
});

it('hides formulations in focus and reveals annotations received while writing', () => {
  const { view, focus } = setup([scene('one', 'Le vieux phare.')]);
  try {
    const trial = {
      id: 'trial', section: 'one', kind: 'trial' as const,
      from: 0, quote: 'Le vieux phare', value: 'Le fanal',
    };
    changeAid(view, trial);
    showWritingTrial(view, trial, true);
    expect(view.dom.querySelector('.cm-writing-trial')?.textContent).toBe('Le fanal');
    view.dispatch({ effects: focus.reconfigure(immersiveWriting.of(true)) });
    view.dispatch({ changes: { from: 15, insert: ' La mer monte.' } });
    view.dispatch({
      effects: updateAnnotationMarkers.of([{ section: 'one', from: 16, to: 29, text: 'La mer monte.' }]),
    });
    expect(view.dom.querySelector('.cm-writing-trial, .cm-formulation-current, .cm-passage-chevron'))
      .toBeNull();
    expect(editorAids(view.state)).toEqual([trial]);
    expect(view.state.doc.toString()).toBe('Le vieux phare. La mer monte.');
    view.dispatch({ effects: focus.reconfigure([]) });
    expect(view.dom.querySelector('.cm-formulation-current')?.textContent).toBe(trial.quote);
    expect(view.dom.querySelectorAll('.cm-passage-chevron')).toHaveLength(2);
  } finally {
    view.destroy();
  }
});

it('keeps passage annotations when editor labels are applied after opening a scene', () => {
  const { view, focus } = setup([scene('one', 'Le vieux phare.')]);
  const markers = () => view.dom.querySelectorAll('button[aria-label="Annotations"]');
  try {
    view.dispatch({
      effects: updateAnnotationMarkers.of([{ section: 'one', from: 3, to: 8, text: 'vieux' }]),
    });
    expect(markers()).toHaveLength(1);
    const labels = EditorState.phrases.of({ 'Go to line': 'Aller à la ligne' });
    view.dispatch({ effects: focus.reconfigure(labels) });
    expect(markers()).toHaveLength(1);
    view.dispatch({ effects: focus.reconfigure([labels, immersiveWriting.of(true)]) });
    expect(markers()).toHaveLength(0);
    view.dispatch({ effects: focus.reconfigure([]) });
    expect(markers()).toHaveLength(1);
    view.dispatch({ effects: updateAnnotationMarkers.of([]) });
    expect(markers()).toHaveLength(0);
  } finally {
    view.destroy();
  }
});

it('keeps a typed focus rewrite together in the manuscript and in undo history', () => {
  const { view, focus } = setup([scene('one', '😀 Le vieux phare.')]);
  try {
    view.dispatch({ effects: focus.reconfigure(immersiveWriting.of(true)) });
    view.dispatch({ selection: { anchor: 17, head: 3 } });
    const type = (insert: string, time: number) =>
      view.dispatch(view.state.replaceSelection(insert), {
        userEvent: 'input.type',
        annotations: Transaction.time.of(time),
      });

    type('L', 1000);
    type('e fanaal', 1100);
    const end = view.state.selection.main.head;
    view.dispatch({
      changes: { from: end - 2, to: end - 1 },
      selection: { anchor: end - 1 },
      userEvent: 'input.type.compose',
      annotations: Transaction.time.of(1150),
    });
    expect(view.state.doc.toString()).toBe('😀 Le fanal.');
    expect(editorAids(view.state)).toEqual([
      expect.objectContaining({ from: 3, quote: 'Le fanal', value: 'Le vieux phare', kind: 'trial' }),
    ]);
    expect(view.dom.querySelector('.cm-passage-chevron')).toBeNull();

    expect(undo(view)).toBe(true);
    expect(view.state.doc.toString()).toBe('😀 Le vieux phare.');
    expect(editorAids(view.state)).toEqual([]);
    expect(redo(view)).toBe(true);
    expect(editorAids(view.state)).toEqual([
      expect.objectContaining({ from: 3, quote: 'Le fanal', value: 'Le vieux phare' }),
    ]);

    view.dispatch({ effects: focus.reconfigure([]) });
    expect(view.dom.querySelector('.cm-formulation-current')?.textContent).toBe('Le fanal');
    expect(cycleWritingTrial(view, 'one', 3, 'Le fanal')).toBe(true);
    expect(view.state.doc.toString()).toBe('😀 Le vieux phare.');
  } finally {
    view.destroy();
  }
});

it('retargets existing formulations and follows corrections after a typing pause', () => {
  const { view, focus } = setup([scene('one', 'Le phare tient.')]);
  try {
    changeAid(view, {
      id: 'other', section: 'one', kind: 'trial', from: 0, quote: 'Le phare', value: 'Le fanal',
    });
    view.dispatch({ effects: focus.reconfigure(immersiveWriting.of(true)) });
    view.dispatch({ selection: { anchor: 0, head: 8 } });
    view.dispatch(view.state.replaceSelection('Le fanall'), {
      userEvent: 'input.type',
      annotations: Transaction.time.of(1000),
    });
    view.dispatch({
      changes: { from: 8, to: 9 },
      selection: { anchor: 8 },
      userEvent: 'delete.backward',
      annotations: Transaction.time.of(3000),
    });
    expect(editorAids(view.state)).toEqual([
      expect.objectContaining({ id: 'other', quote: 'Le fanal', value: 'Le phare' }),
    ]);

    expect(undo(view)).toBe(true);
    expect(editorAids(view.state).map(({ quote, value }) => [quote, value])).toEqual([
      ['Le fanall', 'Le fanal'],
      ['Le fanall', 'Le phare'],
    ]);
    expect(undo(view)).toBe(true);
    expect(view.state.doc.toString()).toBe('Le phare tient.');
    expect(editorAids(view.state)).toEqual([
      expect.objectContaining({ id: 'other', quote: 'Le phare', value: 'Le fanal' }),
    ]);
    expect(redo(view)).toBe(true);
    expect(redo(view)).toBe(true);
    expect(view.state.doc.toString()).toBe('Le fanal tient.');
    expect(editorAids(view.state)).toEqual([
      expect.objectContaining({ id: 'other', quote: 'Le fanal', value: 'Le phare' }),
    ]);
  } finally {
    view.destroy();
  }
});

it('waits for composed text if the input method clears the selection first', () => {
  const { view, focus } = setup([scene('one', 'La lune.')]);
  try {
    view.dispatch({ effects: focus.reconfigure(immersiveWriting.of(true)) });
    view.dispatch({ selection: { anchor: 3, head: 7 } });
    view.dispatch(view.state.replaceSelection(''), { userEvent: 'input.type.compose.start' });
    expect(editorAids(view.state)).toEqual([]);
    view.dispatch(view.state.replaceSelection('ほし'), { userEvent: 'input.type.compose' });
    view.dispatch({
      changes: { from: 3, to: 5, insert: '星' },
      selection: { anchor: 4 },
      userEvent: 'input.type.compose',
    });
    expect(editorAids(view.state)).toEqual([
      expect.objectContaining({ from: 3, quote: '星', value: 'lune' }),
    ]);
    expect(undo(view)).toBe(true);
    expect(view.state.doc.toString()).toBe('La lune.');
    expect(editorAids(view.state)).toEqual([]);
  } finally {
    view.destroy();
  }
});

it.each([
  [false, 'input.type', 'La tour'],
  [true, 'input.paste', 'La tour'],
  [true, 'delete.backward', ''],
])('skips automatic formulations for focus=%s and %s', (focused, userEvent, insert) => {
  const { view, focus } = setup([scene('one', 'Le phare.')]);
  try {
    view.dispatch({ effects: focus.reconfigure(immersiveWriting.of(focused)) });
    view.dispatch({ selection: { anchor: 0, head: 8 } });
    view.dispatch(view.state.replaceSelection(insert), { userEvent });
    expect(editorAids(view.state)).toEqual([]);
  } finally {
    view.destroy();
  }
});

it('assigns different colors to the wordings and retains them as the cycle order changes', () => {
  const words = ['Le fanal', 'La vieille tour', 'Le vieux phare'];
  const before = formulationColors(words);
  expect(new Set(before.values()).size).toBe(3);
  expect(formulationColors(['La vieille tour', 'Le vieux phare', 'Le fanal'])).toEqual(before);
});

it('keeps blank and private hint in the same undo and redo as the text', () => {
  const { view } = setup([scene('one', 'Été 😀 ')]);
  try {
    const aid = {
      id: 'b',
      section: 'one',
      kind: 'blank',
      from: 7,
      quote: '[…]',
      value: 'privé',
    } as const;
    expect(writeWithAid(view, 7, 7, '[…]', aid)).toBe(true);
    expect(editorAids(view.state)).toEqual([aid]);
    expect(view.state.doc.toString()).toBe('Été 😀 […]');
    view.dispatch({ selection: { anchor: 0 } });
    expect(view.dom.querySelector('.cm-writing-blank')?.textContent).toBe('[…]');
    expect(writeWithAid(view, 7, 10, 'au phare', aid, true)).toBe(true);
    expect(editorAids(view.state)).toEqual([]);
    expect(undo(view)).toBe(true);
    expect(view.state.doc.toString()).toBe('Été 😀 […]');
    expect(editorAids(view.state)).toEqual([aid]);
    expect(redo(view)).toBe(true);
    expect(editorAids(view.state)).toEqual([]);
  } finally {
    view.destroy();
  }
  const sections = [scene('one', 'A […]'), scene('two', 'B […]')];
  expect(nextBlank(sections, 'one', 5)).toEqual({ section: 'two', from: 2 });
  expect(nextBlank(sections, 'two', 5)).toEqual({ section: 'one', from: 2 });
});

it('previews a trial without editing text, follows a move and restores a detached anchor on undo', () => {
  const { view, outline } = setup([scene('one', 'Premier\n\nLe vieux phare\n\nDernier')]);
  try {
    const aid = {
      id: 't',
      section: 'one',
      kind: 'trial',
      from: 9,
      quote: 'Le vieux phare',
      value: 'Le phare penchait',
    } as const;
    changeAid(view, aid);
    showWritingTrial(view, aid, true);
    expect(view.dom.querySelector('.cm-writing-trial')?.textContent).toBe(aid.value);
    expect(view.state.doc.toString()).toBe('Premier\n\nLe vieux phare\n\nDernier');
    showWritingTrial(view, aid);
    expect(view.dom.querySelector('.cm-writing-trial')?.textContent).toBe(aid.quote);
    view.dispatch({ selection: { anchor: 9 } });
    expect(outline.move(view, -1)).toBe(true);
    expect(editorAids(view.state)[0].from).toBe(0);
    view.dispatch({ changes: { from: 3, to: 8, insert: 'jeune' } });
    expect(editorAids(view.state)[0]).toMatchObject({ from: null, value: aid.value });
    expect(undo(view)).toBe(true);
    expect(editorAids(view.state)[0].from).toBe(0);
    expect(redo(view)).toBe(true);
    expect(editorAids(view.state)[0].from).toBeNull();
    expect(undo(view)).toBe(true);
    const [moved] = editorAids(view.state);
    expect(writeWithAid(view, 0, aid.quote.length, aid.value, moved, true)).toBe(true);
    expect(view.state.doc.toString().startsWith(aid.value)).toBe(true);
    expect(undo(view)).toBe(true);
    expect(editorAids(view.state)[0]).toEqual(moved);
  } finally {
    view.destroy();
  }
});

it('keeps repetition marks inside scenes that start or end with empty lines', () => {
  const { text, spans } = compose([
    scene('first', '\n\nToulouse Toulouse\n\n\n'),
    scene('next', 'Toulouse Toulouse\n\n'),
  ]);
  for (const span of spans) {
    const from = text.indexOf('Toulouse', span.from);
    const state = EditorState.create({ doc: text, selection: { anchor: from, head: from + 8 } });
    expect(nearbyOccurrences(state, spans).map((range) => range.from)).toEqual([from + 9]);
  }
});

it('underlines normalized whole words in the three paragraphs and clears on Escape and typing', () => {
  const text =
    'pas éloigné\n\npas avant\nligne souple\n\npas passage pàS\n\nPAS ensuite\n\npas éloigné';
  const from = text.indexOf('pas passage');
  const section = scene('one', text);
  const state = EditorState.create({ doc: text, selection: { anchor: from, head: from + 3 } });
  const spans = compose([section]).spans;
  expect(nearbyOccurrences(state, spans).map((range) => text.slice(range.from, range.to))).toEqual([
    'pas',
    'pàS',
    'PAS',
  ]);
  const { view } = setup([section]);
  try {
    view.dispatch({ selection: { anchor: from, head: from + 3 } });
    expect(view.dom.querySelectorAll('.cm-nearby-repetition')).toHaveLength(3);
    view.contentDOM.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
    expect(view.dom.querySelectorAll('.cm-nearby-repetition')).toHaveLength(0);
    view.dispatch({ selection: { anchor: from + 12, head: from + 15 } });
    expect(view.dom.querySelectorAll('.cm-nearby-repetition')).toHaveLength(3);
    view.dispatch(view.state.replaceSelection('ici'));
    expect(view.dom.querySelectorAll('.cm-nearby-repetition')).toHaveLength(0);
  } finally {
    view.destroy();
  }
});
