// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import type { Source } from '../src/contracts/sources';
import { request } from '../src/platform/client';

describe('aperçu du vault Ariane', () => {
  beforeEach(() => localStorage.clear());
  it('prépare un vault et détecte une fiche créée dans le texte', async () => {
    await request('create', { path: 'browser:test', name: 'Test', vaultPath: null });
    const vaults = await request('vaults');
    expect(vaults).toHaveLength(1);
    expect(vaults[0].owned).toBe(true);
    await request('createVaultEntity', {
      kind: 'personne',
      name: 'Marie Curie',
      description: 'Scientifique.',
    });
    const found = await request('suggest', {
      text: 'Marie Curie écrit.',
      depth: 0,
      allowEnd: false,
    });
    expect(found.map((item) => item.title)).toEqual(['Marie Curie']);
    expect((await request('vaults'))[0].count).toBe(1);
    await expect(
      request('createVaultEntity', { kind: 'personne', name: 'Marie Curie', description: 'autre' }),
    ).rejects.toThrow();
  });
  it('retrouve les plages du manuscrit pour les fiches non ambiguës du vault', async () => {
    const { path: projectPath, sections: [scene] } = await request('create', {
      path: 'browser:mentions',
      name: 'Mentions',
    });
    for (const name of ['Élise Martin', 'Élise Morel', 'Atelier des marées'])
      await request('createVaultEntity', { kind: 'personne', name, description: '' });
    const sources = (await request('browseSources', { offset: 0, query: '' })).items;
    for (const source of sources.filter(({ title }) => title.startsWith('Élise')))
      await request('updateSourceAliases', {
        projectPath, source: source.id, fingerprint: source.fingerprint, aliases: ['Élise'],
      });
    const first = 'E\u0301lise Martin';
    const text = `😀 ${first} visite l’Atelier des marées. Élise, Préélise et \`Élise Morel\`.`;
    const saved = await request('save', { patches: [{ id: scene.id, revision: scene.revision, text }] });
    const options = { projectPath, section: scene.id, revision: saved.sections[0].revision };
    const result = await request('inlineEntities', options);
    expect(result.mentions.map((mention) => text.slice(mention.from, mention.to))).toEqual([
      first, 'Atelier des marées',
    ]);
    expect(result.mentions[0]).toMatchObject({
      from: 3, title: 'Élise Martin', sourceId: sources.find(({ title }) => title === 'Élise Martin')?.id,
    });
    await expect(request('inlineEntities', { ...options, revision: scene.revision })).rejects.toThrow();
  });

  it('élargit les suggestions aux liens et aux thèmes selon la profondeur demandée', async () => {
    const { path } = await request('create', { path: 'browser:depth', name: 'Profondeur' });
    const notes = [
      { title: 'Léonie Morel', aliases: ['Léonie'], tags: ['courrier'], text: '[[Lieux/Phare#Histoire|le phare]]' },
      { title: 'Phare', text: '[[Gardien]]' },
      { title: 'Lettres', tags: ['courrier'] },
      { title: 'Gardien' },
      { title: 'Phares anciens' },
    ];
    const [vault] = await request('vaults');
    const sources = notes.map<Source>((note) => ({
      id: note.title,
      vaultId: vault.id,
      path: `${note.title}.md`,
      kind: 'Note',
      fields: {},
      page: null,
      matched: null,
      score: 0,
      fingerprint: '',
      aliases: [],
      tags: [],
      text: '',
      ...note,
    }));
    localStorage.setItem(`ariane.preview.sources.${path}`, JSON.stringify(sources));
    const find = async (depth: number) =>
      (await request('suggest', { text: 'Leonie revient.', depth, allowEnd: true }))
        .map(({ title, score }) => [title, score]);

    expect(await find(0)).toEqual([['Léonie Morel', 100]]);
    expect(await find(1)).toEqual([['Léonie Morel', 100], ['Phare', 80]]);
    expect(await find(2)).toEqual([['Léonie Morel', 100], ['Phare', 80], ['Lettres', 50]]);
    expect(await find(4)).toEqual([
      ['Léonie Morel', 100], ['Phare', 80], ['Lettres', 50], ['Gardien', 40],
    ]);
    const suggestions = await request('suggest', { text: 'Leonie revient.', depth: 4, allowEnd: true });
    expect(suggestions.map((source) => source.via)).toEqual([undefined, 'Léonie Morel', 'Léonie Morel', 'Phare']);
    expect(await find(0)).toEqual([['Léonie Morel', 100]]);
  });
});
