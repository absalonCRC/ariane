import { detachWritingAids } from '../../project/writingAids';
import { normalizedTerm } from '../../editor/normalizedSearch';
import { emptyCatalog, changeCatalog, catalogContent } from '../../entities/model';
import type { EntityCatalog, EntityOperation } from '../../contracts/entityIdentity';
import type { SavedView } from '../../contracts/savedViews';
import type { NoteEvent, NoteEventInput } from '../../contracts/noteActivity';
import { previewCheckpoint } from '../../history/previewAutomatic';
import { previewHistory } from '../../history/previewBranches';
import { t } from '../../i18n';
import type { Project, Section, TextPatch } from '../../contracts/project';
import type { Source, Vault } from '../../contracts/sources';
import {
  applyLibraryOperation,
  structureSnapshot,
  type StructurePosition,
} from '../../project/library';
import { type LibraryOperation } from '../../contracts/library';
import type { ProjectEntry } from '../../contracts/project';
import { applyTagOperation, validateTagIds } from '../../tags/model';
import type { TagOperation } from '../../contracts/smartTags';
import { validOutline } from '../../editor/outline/model';
import { previewEntityMentions } from './entityMentions';
import { previewSourceSuggestions } from './sourceSuggestions';
// The browser adapter provides real local persistence for development and visual QA.
// Filesystem, embeddings and document conversion belong exclusively to the Rust adapter.
const storageKey = 'ariane.preview.projects.v1';
let current = localStorage.getItem('ariane.preview.current');
const read = (): Record<string, Project> => JSON.parse(localStorage.getItem(storageKey) || '{}');
const previewVaultKey = (path: string) => 'ariane.preview.vault.' + path;
const previewSourcesKey = (path: string) => 'ariane.preview.sources.' + path;
function previewVault(path: string): Vault | null {
  return JSON.parse(localStorage.getItem(previewVaultKey(path)) || 'null') as Vault | null;
}
function previewSources(path: string): Source[] {
  return JSON.parse(localStorage.getItem(previewSourcesKey(path)) || '[]') as Source[];
}
function makePreviewVault(path: string): Vault {
  const vault: Vault = {
    id: crypto.randomUUID(),
    path: 'Aperçu navigateur',
    name: 'Vault ariane',
    scope: [],
    count: 0,
    available: true,
    owned: true,
  };
  localStorage.setItem(previewVaultKey(path), JSON.stringify(vault));
  return vault;
}
function store(p: Project) {
  const all = read();
  all[p.path] = p;
  localStorage.setItem(storageKey, JSON.stringify(all));
}
function currentProject(path = current) {
  const p = read()[path || ''];
  if (p && !p.activeBranch)
    p.activeBranch = JSON.parse(localStorage.getItem('ariane.preview.branches.' + p.path) || 'null')?.activeBranch ?? 'main';
  return p;
}
function project(path = current) {
  const p = currentProject(path);
  if (!p) throw new Error(t('Ouvrez un projet pour continuer.'));
  return p;
}
export function newSection(
  title: string,
  parent: string | null,
  kind: Section['kind'],
  position = 0,
): Section {
  return {
    id: crypto.randomUUID(),
    parent,
    title,
    kind,
    position,
    text: '',
    revision: 0,
    synopsis: '',
    status: 'Brouillon',
    goal: 0,
  };
}
function catalog(): ProjectEntry[] {
  return JSON.parse(localStorage.getItem('ariane.preview.catalog') || '[]');
}
function remember(p: Project) {
  const entries = catalog();
  const old = entries.find((e) => e.path === p.path);
  const entry: ProjectEntry = {
    path: p.path,
    name: p.name,
    pinned: false,
    archived: false,
    available: true,
    ...old,
    lastOpened: new Date().toISOString(),
  };
  localStorage.setItem(
    'ariane.preview.catalog',
    JSON.stringify([entry, ...entries.filter((e) => e.path !== p.path)]),
  );
}
export function browserRequest(type: string, a: Record<string, unknown>): unknown {
  if (type === 'entityMentions') return [];
  if (type === 'appShortcuts' || type === 'appLanguage') return true;
  if (type === 'revisionStatus') return { available: false };
  if (type === 'bootstrap') {
    const p = currentProject();
    if (p) remember(p);
    return p || null;
  }
  if (type === 'projects')
    return catalog().sort(
      (a, b) => Number(b.pinned) - Number(a.pinned) || b.lastOpened.localeCompare(a.lastOpened),
    );
  if (type === 'projectCatalog') {
    const entries = catalog().map((e) =>
      e.path === a.path ? { ...e, pinned: !!a.pinned, archived: !!a.archived } : e,
    );
    localStorage.setItem('ariane.preview.catalog', JSON.stringify(entries));
    return entries;
  }
  if (type === 'engineStatus')
    return { available: false, model: t('Disponible dans l’application macOS'), local: true };
  if (type === 'create') {
    if (read()[String(a.path)]) throw new Error(t('Ce dossier contient déjà un projet.'));
    const p: Project = {
      path: String(a.path),
      name: String(a.name),
      sections: [newSection(String(a.initialTitle || t('Sans titre')), null, 'scene')],
      settings: a.language ? { language: String(a.language) } : {},
      recovered: false,
    };
    store(p);
    remember(p);
    makePreviewVault(p.path);
    current = p.path;
    localStorage.setItem('ariane.preview.current', current);
    return p;
  }
  if (type === 'open') {
    const p = project(String(a.path));
    remember(p);
    localStorage.setItem('ariane.preview.current', p.path);
    current = p.path;
    return p;
  }
  const p = project();
  if (type === 'inlineEntities') {
    if (a.projectPath !== p.path) throw new Error(t('Le projet actif a changé.'));
    const section = p.sections.find(
      (s) => s.id === a.section && s.kind === 'scene' && !s.trashed && s.revision === a.revision,
    );
    if (!section) throw new Error(t('Le passage a changé. Attendez sa prochaine analyse.'));
    return {
      analyzed: false,
      text: section.text,
      mentions: previewEntityMentions(section.text, previewSources(p.path)),
    };
  }
  if (
    [
      'entityCatalog',
      'entityOperation',
      'entityMergePreview',
      'entityMergeHistory',
      'savedViews',
      'saveView',
      'updateSourceCard',
    ].includes(type)
  ) {
    if (a.projectPath !== p.path) throw Error('Le projet actif a changé.');
    const key = 'ariane.preview.identities.' + p.path;
    const envelope = JSON.parse(localStorage.getItem(key + '.transaction') || 'null');
    const catalog: EntityCatalog =
      envelope?.catalog ?? JSON.parse(localStorage.getItem(key) || JSON.stringify(emptyCatalog()));
    if (type === 'entityCatalog') return catalog;
    const mergeKey = key + '.merges';
    const branch =
      JSON.parse(localStorage.getItem('ariane.preview.branches.' + p.path) || 'null')
        ?.activeBranch ?? 'main';
    type Merge = {
      branch: string;
      id: string;
      source: string;
      target: string;
      undone: boolean;
      before: EntityCatalog;
      after: string;
    };
    const merges: Merge[] = envelope?.merges ?? JSON.parse(localStorage.getItem(mergeKey) || '[]');
    if (type === 'entityMergeHistory') return merges.filter((m) => m.branch === branch);
    if (type === 'entityMergePreview')
      return {
        source: catalog.entities.find((e) => e.id === a.source),
        target: catalog.entities.find((e) => e.id === a.target),
        token: JSON.stringify(catalog),
        relations: catalog.relations.filter(
          (r) => [a.source, a.target].includes(r.from) || [a.source, a.target].includes(r.to),
        ),
      };
    if (type === 'entityOperation') {
      const op = a.operation as EntityOperation;
      if (a.revision !== catalog.revision) {
        if (
          op.action === 'merge' &&
          merges.some(
            (m) =>
              m.branch === branch &&
              !m.undone &&
              m.source === op.source &&
              m.target === op.target &&
              JSON.stringify(m.before) === op.token &&
              m.after === catalogContent(catalog),
          )
        )
          return catalog;
        if (
          op.action === 'undoMerge' &&
          merges.some((m) => m.branch === branch && m.id === op.id && m.undone)
        )
          return catalog;
        throw Error('Le catalogue a changé. Actualisez avant de réessayer.');
      }
      let next: EntityCatalog;
      if (op.action === 'undoMerge') {
        const merge = merges.find((m) => m.id === op.id);
        if (!merge || merge.branch !== branch) throw Error('Fusion introuvable.');
        if (merge.undone) return catalog;
        if (merge.after !== catalogContent(catalog))
          throw Error(
            'Des modifications suivent cette fusion. Elles ont été conservées ; la restauration automatique est refusée.',
          );
        next = { ...merge.before, revision: catalog.revision + 1 };
        merge.undone = true;
      } else {
        next = changeCatalog(catalog, op);
        if (op.action === 'merge')
          merges.unshift({
            branch,
            id: crypto.randomUUID(),
            source: op.source,
            target: op.target,
            undone: false,
            before: catalog,
            after: catalogContent(next),
          });
      }
      // One localStorage write owns catalog and merge recovery together.
      localStorage.setItem(key + '.transaction', JSON.stringify({ catalog: next, merges }));
      localStorage.setItem(key, JSON.stringify(next));
      localStorage.setItem(mergeKey, JSON.stringify(merges));
      return next;
    }
    if (type === 'savedViews' || type === 'saveView') {
      const viewKey = 'ariane.preview.savedViews.' + p.path;
      let items: SavedView[] = JSON.parse(localStorage.getItem(viewKey) || '[]');
      if (type === 'saveView') {
        if (a.token !== JSON.stringify(items))
          throw Error('Les vues ont changé. Actualisez avant de réessayer.');
        if (a.view) {
          const v = a.view as SavedView;
          if (
            v.query.version !== 1 ||
            !v.name.trim() ||
            !v.query.groups.length ||
            v.query.groups.some((g) => !g.length)
          )
            throw Error('Vue enregistrée invalide ou trop récente.');
          items = items.filter((x) => x.id !== v.id).concat(v);
        }
        if (a.remove) items = items.filter((x) => x.id !== a.remove);
        localStorage.setItem(viewKey, JSON.stringify(items));
      }
      return { items, token: JSON.stringify(items) };
    }
    if (type === 'updateSourceCard') {
      const values = previewSources(p.path),
        source = values.find((s) => s.id === a.source);
      if (!source || source.vaultId !== previewVault(p.path)?.id)
        throw Error('Fiche non modifiable.');
      if (source.fingerprint !== a.fingerprint)
        throw Error('La fiche a changé. Rouvrez-la avant de modifier ses alias.');
      Object.assign(source, {
        title: a.title,
        kind: a.kind,
        aliases: a.aliases,
        text: a.body,
        fingerprint: crypto.randomUUID(),
      });
      localStorage.setItem(previewSourcesKey(p.path), JSON.stringify(values));
      return source;
    }
  }
  const history = previewHistory(p, type, a);
  if (history) return history.value;
  if (type === 'noteActivity' || type === 'recordNoteActivity') {
    if (a.projectPath !== p.path) throw new Error('Le projet actif a changé.');
    const key = 'ariane.preview.note-activity.' + p.path;
    const items: NoteEvent[] = JSON.parse(localStorage.getItem(key) || '[]');
    if (type === 'noteActivity') {
      const page = items.filter((e) => a.before == null || e.id < Number(a.before));
      return { items: page.slice(0, 50), hasMore: page.length > 50 };
    }
    const value = a.value as NoteEventInput;
    const existing = value.dedupKey ? items.find((e) => e.dedupKey === value.dedupKey) : null;
    if (existing) return { inserted: false, event: existing };
    const event: NoteEvent = {
      ...value,
      id: (items[0]?.id ?? 0) + 1,
      created: new Date().toISOString(),
    };
    localStorage.setItem(key, JSON.stringify([event, ...items]));
    return { inserted: true, event };
  }
  if (['selectionAudio', 'selectionSpeech', 'annotations', 'passageAnnotation', 'addAnnotation', 'updateAnnotation', 'manuscriptOperation'].includes(type))
    throw new Error(t('Cette fonction est disponible dans l’application Mac.'));
  if (type === 'libraryOperation') {
    const op = a.operation as LibraryOperation;
    const key = 'ariane.preview.structure.' + p.path;
    const history: StructurePosition[][] = JSON.parse(localStorage.getItem(key) || '[]');
    const result = applyLibraryOperation(p, op, history.at(-1));
    if (op.action === 'undo') history.pop();
    else history.push(structureSnapshot(p));
    for (const copy of result.copies)
      localStorage.setItem(
        'ariane.preview.links.' + p.path + '.' + copy.to,
        localStorage.getItem('ariane.preview.links.' + p.path + '.' + copy.from) || '[]',
      );
    result.project.canUndoStructure = history.length > 0;
    store(result.project);
    localStorage.setItem(key, JSON.stringify(history));
    return result.project;
  }
  if (type === 'noteReferences')
    return previewSources(p.path).filter((s) => (a.ids as string[]).includes(s.id));
  if (type === 'classifyCreatedNote') return { pending: false };
  if (type === 'noteSuggestions' || type === 'createQuickNote') {
    if (a.projectPath !== p.path) throw new Error(t('Ouvrez un projet pour continuer.'));
    const fold = (value: string) =>
      value
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toLocaleLowerCase()
        .replace(/[^\p{L}\p{N}]/gu, '');
    const values = previewSources(p.path);
    const query = fold(String(a.query ?? a.name ?? ''));
    if (type === 'noteSuggestions')
      return values
        .filter((s) => [s.title, ...s.aliases].some((n) => fold(n).includes(query)))
        .slice(0, 20);
    const existing = values.filter((s) => [s.title, ...s.aliases].some((n) => fold(n) === query));
    if (existing.length > 1)
      throw new Error('Plusieurs notes portent ce nom. Utilisez @ pour choisir la note.');
    if (existing.length) return existing[0];
    if (!previewVault(p.path)) makePreviewVault(p.path);
    browserRequest('createVaultEntity', { kind: 'note', name: a.name });
    return previewSources(p.path).at(-1);
  }
  if (type === 'updateSourceAliases') {
    if (a.projectPath !== p.path) throw new Error('Le projet actif a changé.');
    const values = previewSources(p.path);
    const source = values.find((s) => s.id === a.source);
    if (!source || source.vaultId !== previewVault(p.path)?.id)
      throw new Error('Fiche non modifiable.');
    source.aliases = [...new Set((a.aliases as string[]).map((s) => s.trim()).filter(Boolean))];
    localStorage.setItem(previewSourcesKey(p.path), JSON.stringify(values));
    return source;
  }
  if (type === 'browseSources') {
    const all = previewSources(p.path).filter((s) => !a.vault || s.vaultId === a.vault);
    const query = String(a.query || '').toLocaleLowerCase();
    const values = all.filter(
      (s) =>
        (!a.kind || s.kind === a.kind) &&
        (!a.folder || s.path.startsWith(String(a.folder) + '/')) &&
        (s.title.toLocaleLowerCase().includes(query) || s.text.toLocaleLowerCase().includes(query)),
    );
    const offset = Number(a.offset || 0);
    return {
      types: [...new Set(all.map((s) => s.kind))]
        .sort()
        .map((kind) => ({ kind, count: all.filter((s) => s.kind === kind).length })),
      items: values.slice(offset, offset + 50),
      total: values.length,
      kinds: [...new Set(all.map((s) => s.kind))].sort(),
      folders: [
        ...new Set(all.map((s) => s.path.split('/').slice(0, -1).join('/')).filter(Boolean)),
      ].sort(),
    };
  }
  if (type === 'smartTagOperation') {
    if (a.projectPath !== p.path) throw new Error('Le projet actif a changé.');
    const operation = a.operation as TagOperation;
    const next = structuredClone(p);
    applyTagOperation(next, operation);
    if (operation.action !== 'sectionProperty' &&
        (operation.action !== 'save' || p.smartTags?.some((t) => t.id === operation.tag.id)))
      browserRequest('capture', { name: 'Avant modification des smart-tags' });
    store(next);
    return next;
  }
  if (type === 'save') {
    const patches = a.patches as TextPatch[];
    const ids = new Set<string>();
    for (const patch of patches) {
      const s = p.sections.find((s) => s.id === patch.id);
      if (!s || s.revision !== patch.revision) throw new Error(t('Version de texte périmée.'));
      if (ids.has(patch.id)) throw new Error(t('Section répétée dans la sauvegarde.'));
      ids.add(patch.id);
      if (patch.outline && !validOutline(patch.text, patch.outline))
        throw new Error(t('Structure de passages invalide.'));
      for (const node of patch.outline?.nodes ?? []) validateTagIds(node.tagIds, p.smartTags ?? []);
    }
    for (const patch of patches) {
      const s = p.sections.find((s) => s.id === patch.id)!;
      const outline = patch.outline ?? (s.text === patch.text ? s.outline : null);
      const writingAids = patch.writingAids ?? (s.text === patch.text
        ? s.writingAids
        : detachWritingAids(s).writingAids);
      if (s.text && s.text !== patch.text) {
        const old = [...s.text],
          next = [...patch.text];
        let prefix = 0,
          suffix = 0;
        while (prefix < old.length && prefix < next.length && old[prefix] === next[prefix])
          prefix++;
        while (
          suffix < old.length - prefix &&
          suffix < next.length - prefix &&
          old.at(-1 - suffix) === next.at(-1 - suffix)
        )
          suffix++;
        const removed = old.length - prefix - suffix;
        previewCheckpoint(p, s.id, removed >= 200 && removed >= old.length / 3);
      }
      if (
        s.text !== patch.text ||
        JSON.stringify(s.writingAids ?? []) !== JSON.stringify(writingAids ?? []) ||
        JSON.stringify(s.outline ?? null) !== JSON.stringify(outline ?? null)
      )
        s.revision++;
      s.text = patch.text;
      s.outline = outline;
      s.writingAids = writingAids;
    }
    store(p);
    for (const patch of patches) if (patch.text) previewCheckpoint(p, patch.id, false);
    return {
      mirrorErrors: [],
      sections: patches.map((x) => ({
        id: x.id,
        revision: p.sections.find((s) => s.id === x.id)!.revision,
      })),
    };
  }
  if (type === 'add') {
    const result = browserRequest('libraryOperation', {
      operation: { action: 'add', target: a.parent, title: a.title, kind: a.kind, role: a.role },
    }) as Project;
    return result.sections;
  }
  if (type === 'update') {
    const incoming = a.section as Section;
    p.sections = p.sections.map((s) =>
      s.id === incoming.id
        ? {
            ...s,
            title: incoming.title,
            synopsis: incoming.synopsis,
            status: incoming.status,
            goal: incoming.goal,
            goalUnit: incoming.goalUnit ?? 'words',
          }
        : s,
    );
    store(p);
    return p.sections;
  }
  if (type === 'reorder') {
    const ids = a.ids as string[];
    const sections = new Map(p.sections.map((s) => [s.id, s]));
    if (
      ids.length !== sections.size ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => !sections.has(id))
    )
      throw new Error(t('Ordre de sections invalide.'));
    applyLibraryOperation(p, {
      action: 'move',
      ids: [String(a.id)],
      target: a.parent as string | null,
    });
    p.sections = ids.map((id, i) => ({
      ...sections.get(id)!,
      position: i,
    }));
    p.sections.find((s) => s.id === a.id)!.parent = a.parent as string | null;
    store(p);
    return p.sections;
  }
  if (type === 'settings') {
    if (a.projectPath && a.projectPath !== p.path) throw new Error('Le projet actif a changé.');
    p.settings = a.value as Project['settings'];
    store(p);
    return null;
  }
  if (type === 'vaults') {
    const vault = previewVault(p.path);
    return vault ? [{ ...vault, count: previewSources(p.path).length }] : [];
  }
  if (type === 'createOwnedVault') {
    if (previewVault(p.path)) throw new Error(t('Ce projet possède déjà un vault.'));
    return [makePreviewVault(p.path)];
  }
  if (type === 'createVaultEntity') {
    const vault = previewVault(p.path);
    if (!vault) throw new Error(t('Créez un vault ariane.'));
    const labels: Record<string, string> = {
      note: 'Note',
      personne: 'Personne',
      lieu: 'Lieu',
      organisation: 'Organisation',
      evenement: 'Événement',
      concept: 'Concept',
      croyance: 'Croyance ou tradition',
      oeuvre: 'Œuvre',
      document: 'Document ou source',
      objet: 'Objet',
    };
    const title = String(a.name || '').trim(),
      kind = labels[String(a.kind)];
    if (!kind || !title || /[/:\\\u0000-\u001f]/u.test(title) || title === '.' || title === '..')
      throw new Error(t('Nom ou type de fiche invalide.'));
    const values = previewSources(p.path);
    if (values.some((s) => s.kind === kind && s.title === title))
      throw new Error(t('Cette fiche existe déjà.'));
    values.push({
      id: crypto.randomUUID(),
      vaultId: vault.id,
      path: `${kind}/${title}.md`,
      title,
      kind,
      aliases: [],
      tags: [],
      fields: { type: kind },
      text: String(a.description || ''),
      page: null,
      matched: null,
      score: 0,
      fingerprint: '',
    });
    localStorage.setItem(previewSourcesKey(p.path), JSON.stringify(values));
    return { path: `${kind}/${title}.md` };
  }
  if (type === 'index') return { errors: [], semantic: false };
  if (type === 'source') return previewSources(p.path).find((source) => source.id === a.id);
  if (type === 'suggest')
    return previewSourceSuggestions(String(a.text), previewSources(p.path), Number(a.depth), !!a.allowEnd);
  if (type === 'search') {
    if (a.projectPath !== undefined && a.projectPath !== p.path) throw new Error('Le projet actif a changé.');
    const query = String(a.query).trim();
    const name = normalizedTerm(query);
    if (!name) return [];
    const input = query.toLocaleLowerCase();
    const titles: Source[] = [], body: Source[] = [];
    for (const source of previewSources(p.path)) {
      if (normalizedTerm(source.title).includes(name) ||
        source.aliases?.some(alias => normalizedTerm(alias) === name)) titles.push(source);
      else if (!a.titlesOnly && source.text.toLocaleLowerCase().includes(input)) body.push(source);
    }
    return a.titlesOnly ? titles.slice(0, 20) : titles.concat(body);
  }
  if (['marginPins', 'pinSource', 'unpinSource'].includes(type)) {
    if (a.projectPath !== p.path) throw new Error('Le projet actif a changé.');
    if (!p.sections.some((s) => s.id === a.section && s.kind === 'scene' && !s.trashed))
      throw new Error('Texte introuvable.');
    const key = 'ariane.preview.marginPins.' + p.path + '.' + a.section;
    // Existing previews stored full cards. Read their IDs and always show the current source.
    const ids = new Set((JSON.parse(localStorage.getItem(key) || '[]') as { id: string }[]).map(s => s.id));
    const sources = new Map(previewSources(p.path).map(s => [s.id, s]));
    if (type !== 'marginPins') {
      const id = String(a.id);
      if (type === 'pinSource') {
        if (!sources.has(id)) throw new Error('Fiche introuvable.');
        ids.add(id);
      } else ids.delete(id);
      localStorage.setItem(key, JSON.stringify(Array.from(ids, id => ({ id }))));
    }
    return Array.from(ids, id => sources.get(id)).filter(Boolean);
  }
  if (type === 'associate' || type === 'links') {
    if (a.projectPath !== undefined && a.projectPath !== p.path)
      throw new Error(t('Le projet actif a changé.'));
    const key = 'ariane.preview.links.' + p.path + '.' + a.section;
    const values = JSON.parse(localStorage.getItem(key) || '[]') as Source[];
    if (type === 'links') return values;
    const index = values.findIndex((source) => source.id === a.id);
    if (a.ifAbsent && index >= 0) return false;
    values[index < 0 ? values.length : index] = a.payload as Source;
    localStorage.setItem(key, JSON.stringify(values));
    return a.ifAbsent ? true : null;
  }
  if (type === 'cite') return true;
  throw new Error(
    t('Cette fonction utilise le moteur Rust et les fichiers locaux. Ouvrez l’application macOS.'),
  );
}
