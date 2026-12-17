import type { EntityCatalog } from '../contracts/entityIdentity';
import type { SmartTag } from '../contracts/smartTags';
import type { StructuredQuery } from '../contracts/structuredQuery';
import { labelSearch } from '../editor/normalizedSearch';
import { canonicalEntity } from '../entities/model';
import { normalizeName, quoteName } from './query';

// The last unquoted operator starts the term being edited. Separators inside
// quoted names and escaped quotation marks are part of the name.
function termStarts(query: string) {
  const starts = [0];
  let quoted = false,
    expectingName = false;
  for (let i = 0; i < query.length; i++) {
    const ch = query[i];
    if (quoted && ch === '\\') i++;
    else if (ch === '"' && (quoted || expectingName)) {
      quoted = !quoted;
      expectingName = false;
    } else if (!quoted && (ch === ',' || ch === '+')) {
      starts.push(i + 1);
      expectingName = false;
    } else if (!quoted && !/\s/.test(ch)) expectingName = ch === '#' || ch === '@';
  }
  return starts;
}

export function queryTerm(query: string, position?: number) {
  const starts = termStarts(query);
  const index = position ?? starts.length - 1;
  const start = starts[index];
  const end = starts[index + 1] ? starts[index + 1] - 1 : query.length;
  const term = query.slice(start, end).trimStart();
  const prefix = query.slice(0, end - term.length);
  const suffix = end === query.length ? '' : query.slice(prefix.length + term.trimEnd().length);
  const marker = term[0];
  const name = term.slice(1).trim().replace(/^"|"$/g, '').replace(/\\(.)/gu, '$1');
  return { prefix, suffix, marker, index, name };
}

// Keep explicit choices only while their exact term is still present. Typing
// the same name again must ask the writer to choose between homonyms again.
export function currentChoices(query: string, choices: Record<string, string>) {
  if (!Object.keys(choices).length) return choices;
  const starts = termStarts(query);
  const keep: Record<string, string> = {};
  for (const [index, start] of starts.entries()) {
    const raw = query.slice(start, starts[index + 1] ? starts[index + 1] - 1 : undefined).trim();
    const { marker, name } = queryTerm(raw);
    if (!name || raw !== marker + quoteName(name)) continue;
    const key = index + ':' + (marker === '#' ? 'tag' : 'entity') + ':' + normalizeName(name);
    if (choices[key]) keep[key] = choices[key];
  }
  if (Object.keys(keep).length === Object.keys(choices).length) return choices;
  // Deleting one of two identical labels can move the other into its
  // neighbour's position. Ask again instead of silently swapping identities.
  if (!Object.keys(choices).some((key) => Number(key.split(':', 1)[0]) >= starts.length))
    return keep;
  const removed = new Set(
    Object.keys(choices)
      .filter((key) => !keep[key])
      .map((key) => key.slice(key.indexOf(':'))),
  );
  for (const key of Object.keys(keep))
    if (removed.has(key.slice(key.indexOf(':')))) delete keep[key];
  return keep;
}

export function completeQuery(
  query: string,
  tags: SmartTag[],
  catalog: EntityCatalog,
  position?: number,
) {
  const { marker, name, prefix, suffix, index } = queryTerm(query, position);
  if (marker !== '#' && marker !== '@') return [];
  const matches = labelSearch(name);
  const entries =
    marker === '#'
      ? tags.map((t) => ({ id: t.id, name: t.name, detail: t.category, aliases: [] as string[] }))
      : catalog.entities
          .filter((e) => !e.redirect)
          .map((e) => ({ id: e.id, name: e.title, detail: e.kind, aliases: e.aliases }));
  const kind = marker === '#' ? 'tag' : 'entity';
  const names = new Map<string, number>();
  for (const entry of entries) {
    const key = normalizeName(entry.name);
    names.set(key, (names.get(key) ?? 0) + 1);
  }
  return entries
    .filter((e) => matches([e.name, ...e.aliases, e.detail]))
    .sort(
      (a, b) =>
        Number(normalizeName(b.name) === normalizeName(name)) -
          Number(normalizeName(a.name) === normalizeName(name)) || a.name.localeCompare(b.name),
    )
    .slice(0, 12)
    .map((e) => {
      const key = normalizeName(e.name);
      const alias =
        name && !matches([e.name, e.detail]) ? e.aliases.find((a) => matches([a, e.detail])) : '';
      const homonym = (names.get(key) ?? 0) > 1;
      return {
        id: e.id,
        choice: index + ':' + kind + ':' + key,
        label: marker + e.name,
        detail: [alias || (homonym && e.aliases[0]), e.detail, homonym && e.id.slice(0, 8)]
          .filter(Boolean)
          .join(' · '),
        value: prefix + marker + quoteName(e.name) + suffix,
      };
    });
}

// Labels may be identical. Remember each term's ID when editing a saved view.
export function choicesForView(query: StructuredQuery, tags: SmartTag[], catalog: EntityCatalog) {
  const choices: Record<string, string> = {};
  query.groups.flat().forEach((term, index) => {
    const entry =
      term.kind === 'tag' ? tags.find((t) => t.id === term.id) : canonicalEntity(catalog, term.id);
    if (!entry) return;
    const name = 'title' in entry ? entry.title : entry.name;
    choices[index + ':' + term.kind + ':' + normalizeName(name)] = entry.id;
  });
  return choices;
}
