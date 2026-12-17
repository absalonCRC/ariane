import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { EntityBatch } from '../src/contracts/entities';
import type { Section } from '../src/contracts/project';
import type { Source } from '../src/contracts/sources';
import { mergeDetectedSources } from '../src/sources/marginGroups';

const report = process.env.ARIANE_MARGIN_REPORT;

it.skipIf(!report)('measures a viewport after visiting 1,200 scenes in continuous mode', () => {
  const sources: Source[] = Array.from({ length: 5000 }, (_, i) => ({
    id: 'm' + i,
    title: 'Mara ' + i,
    kind: 'Personne',
    aliases: [],
    tags: [],
    fields: {},
    text: '',
    path: '',
    vaultId: '',
    fingerprint: '',
    page: null,
    matched: null,
    score: 0,
  }));
  const line = 'Mara regarde la mer et le soleil sur la côte.';
  const lines = Array<string>(25).fill(line);
  const text = lines.join('\n');
  const sections: Section[] = Array.from({ length: 1200 }, (_, position) => ({
    id: 's' + position,
    title: 'Scène ' + position,
    kind: 'scene',
    parent: null,
    position,
    revision: 1,
    text,
    synopsis: '',
    status: '',
    goal: 0,
  }));
  const batches: EntityBatch[] = sections.map(({ id, position }) => ({
    section: id,
    text,
    revision: 1,
    mentions: lines.map((_, i) => {
      const source = sources[(position * lines.length + i) % sources.length];
      const from = i * (line.length + 1);
      return {
        from,
        to: from + 4,
        title: source.title,
        kind: source.kind,
        sourceId: source.id,
        entityId: null,
      };
    }),
  }));
  const run = (index: number) => {
    const from = index * (text.length + 2);
    return mergeDetectedSources(
      [],
      {
        from,
        text,
        allowEnd: true,
        paragraphs: lines.map((text, i) => ({
          text,
          from: from + i * (line.length + 1),
          line: i + 1,
          top: 30 * i,
        })),
      },
      sections,
      batches,
      sources,
    );
  };
  expect(run(1199)).toHaveLength(25);
  const digest = createHash('sha256');
  const samplesMs = Array.from({ length: 15 }, (_, i) => {
    const start = performance.now();
    const groups = run(1199 - i);
    const elapsed = performance.now() - start;
    expect(groups).toHaveLength(25);
    digest.update(JSON.stringify(groups));
    return elapsed;
  });
  const medianMs = [...samplesMs].sort((a, b) => a - b)[7];
  writeFileSync(report!, JSON.stringify({ medianMs, samplesMs, digest: digest.digest('hex') }));
});
