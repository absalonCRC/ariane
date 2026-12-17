import { expect, it } from 'vitest';
import { marginLayout, previewMarginSource, withMarginPins } from '../src/sources/marginLayout';
import type { Section } from '../src/contracts/project';
import { marginGroups, mergeDetectedSources } from '../src/sources/marginGroups';
import type { Source } from '../src/contracts/sources';
const source = (id: string) => ({ id }) as Source;
const groups = [
  { id: 1, top: 100, sources: [source('a'), source('b')] },
  { id: 2, top: 230, sources: [source('c')] },
];
it('reserves the measured resting height only for its stack and restores the passage anchor on exit', () => {
  const measured = new Map([['1', 178]]);
  expect(marginLayout(groups, measured)[1].top).toBe(290);
  measured.set('1', 108);
  expect(marginLayout(groups, measured)[1].top).toBe(230);
});
it('uses one slot even for dense stacks and never shifts later anchors on preview', () => {
  const dense = {
    ...groups[0],
    id: '1',
    sources: Array.from({ length: 30 }, (_, i) => source(String(i))),
  };
  const rows = [dense, { ...groups[1], top: 105 }];
  const preview = previewMarginSource(rows, '1', '29', null);
  expect(marginLayout(rows)[0]).toMatchObject({ top: 100, height: 54 });
  expect(marginLayout(rows)[1].top).toBe(166);
  expect(marginLayout(preview)[1].top).toBe(166);
  expect(marginLayout(groups)[1].top).toBe(230);
});
it('leaves the annotation beside its manuscript line when a source spans that line', () => {
  const note = { id: 'annotation:scene:10', top: 138, annotationHeight: 22, sources: [] };
  const result = marginLayout([note, ...groups]);
  expect(result.map(({ id, top }) => ({ id, top }))).toEqual([
    { id: note.id, top: 138 },
    { id: 1, top: 172 },
    { id: 2, top: 238 },
  ]);
});
it('keeps all revealed sources in the layout and respects later passage anchors', () => {
  const many = { id: 1, top: 100, sources: Array.from({ length: 8 }, (_, i) => source(String(i))) };
  const result = marginLayout([many, groups[1]]);
  expect(result[0].height).toBe(54);
  expect(result[0].sources).toEqual(many.sources);
  expect(result[1].top).toBe(230);
  expect(marginLayout([many, { ...groups[1], top: 900 }])[1].top).toBe(900);
  expect(marginLayout([many], new Map([['1', 90]]))[0].height).toBe(90);
});

it('temporarily reveals the hovered source in its own passage, including below the first two results', () => {
  const repeated = [
    { id: 'first', top: 100, sources: [source('c')] },
    { id: 'current', top: 230, sources: [source('a'), source('b'), source('c'), source('d')] },
  ];
  const preview = previewMarginSource(repeated, 'current', 'c', null);
  const layout = marginLayout(preview);
  expect(layout[0].previewSource).toBeUndefined();
  expect(layout[1].previewSource).toBe('c');
  expect(layout[1].sources.map(({ id }) => id)).toEqual(['a', 'b', 'c', 'd']);
  expect(layout[1].height).toBe(54);
  expect(marginLayout(repeated)[1].previewSource).toBeUndefined();
  expect(marginLayout(repeated)[1].sources).toEqual(layout[1].sources);
});

it('uses a pinned source when available and can anchor a catalogue source with no suggestion', () => {
  const pinned = [{ id: 'pinned', top: 50, sources: [source('a')] }, ...groups];
  const preview = previewMarginSource(pinned, 'current', 'a', 200);
  expect(preview[0].previewSource).toBe('a');
  expect(preview).toHaveLength(3);
  expect(previewMarginSource(pinned, 'current', 'new', 200, source('new'))[2]).toEqual({
    id: 'current',
    top: 200,
    previewSource: 'new',
    sources: [{ id: 'new', score: 100 }],
  });
});

it('pins at visible occurrences and keeps only missing or folded sources at the top', () => {
  const pinned = [source('a'), source('d')];
  const visible = [
    ...groups,
    { id: 3, top: 350, sources: [source('a'), source('b'), source('d')] },
  ];
  const rows = withMarginPins(visible, pinned, 55);
  expect(rows.map((g) => g.id)).toEqual(['pinned', 1, 2, 3]);
  expect(rows[0].sources).toEqual([source('d')]);
  const promoted = [...groups, { id: 3, top: 350, sources: [source('d'), source('a')] }];
  expect(withMarginPins(promoted, pinned, 55)).toEqual(promoted);
  expect(withMarginPins([], pinned, 55)).toEqual([{ id: 'pinned', top: 55, sources: pinned }]);
});

it('counts only direct detections per line and leaves theme, link and semantic suggestions out', () => {
  const text = 'Le phare de Keravel.';
  const viewport = {
    text,
    from: 0,
    allowEnd: true,
    paragraphs: [{ line: 1, top: 80, from: 0, text }],
  };
  const block = {
    text,
    from: 0,
    to: text.length,
    section: 'a',
    signature: 's',
    node: null,
    lineOffset: 0,
    lineEnd: text.length,
    lineIndex: 0,
  };
  const sources = [100, 100, 80, 50, 40, 8].map((score, i) => ({ ...source(String(i)), score }));
  const detected = marginGroups(viewport, [{ block, sources }]);
  expect(detected).toHaveLength(1);
  expect(detected[0].sources).toEqual(sources.slice(0, 2));
  expect(marginGroups(viewport, [{ block, sources: sources.slice(2) }])).toEqual([]);
  expect(sources).toHaveLength(6);
});

it('merges only visible current detections at UTF-16 offsets across a scene boundary', () => {
  const text = 'Mara\n🌿 Là';
  const sections = ['a', 'b', 'c', 'd'].map((id) => ({ id, text }) as Section);
  const from = text.length + 2 + 5;
  const viewport = {
    from, text: '🌿 Là\n\nMara', allowEnd: false,
    paragraphs: [
      { line: 4, top: 40, from, text: '🌿 Là' },
      { line: 5, top: 60, from: from + 7, text: 'Mara' },
    ],
  };
  const batches = sections.map(({ id }) => ({
    section: id, text, revision: 1,
    mentions: [8, 0].map((start) => ({
      from: start, to: start ? 10 : 4, kind: 'Lieu', title: id, sourceId: id, entityId: null,
    })),
  }));
  const catalog = sections.map(({ id }) => source(id));
  const run = () => mergeDetectedSources([], viewport, sections, batches, catalog);
  expect(run().map((g) => [g.top, g.sources[0].id, g.sources[0].matched])).toEqual([
    [40, 'b', 'Là'], [60, 'c', 'Mara'],
  ]);
  batches[1].text = 'ancienne révision';
  expect(run().map((g) => g.top)).toEqual([60]);
});
