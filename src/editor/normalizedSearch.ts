export interface TextMatch {
  from: number;
  to: number;
}
export interface NormalizedText {
  value: string;
  // Four UTF-16 boundaries per exceptional cluster: folded start/end, original start/end.
  offsets: Uint32Array;
}

function fold(value: string) {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('fr')
    .replace(/[’‘ʼ]/g, "'")
    .replace(/[\u00a0\u202f]/g, ' ')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae');
}

export const normalizedTerm = (query: string) => fold(query.trim());

// Latin-1 (except Æ/æ) and common punctuation fold one UTF-16 unit to one.
// Stop a run before a base with a combining mark so both map to the same original cluster.
const clusters =
  /([\u0000-\u00c5\u00c7-\u00e5\u00e7-\u00ff\u2000-\u206f]+)(?!\p{M})|\P{M}\p{M}*|\p{M}+/gu;
export function normalizeText(text: string): NormalizedText {
  const parts: string[] = [];
  const offsets: number[] = [];
  let length = 0;
  for (const cluster of text.matchAll(clusters)) {
    const raw = cluster[0],
      part = fold(raw);
    if (cluster[1] === undefined && (raw.length !== 1 || part.length !== 1))
      offsets.push(length, length + part.length, cluster.index, cluster.index + raw.length);
    parts.push(part);
    length += part.length;
  }
  return { value: parts.join(''), offsets: Uint32Array.from(offsets) };
}

// The cursor and its consumers move forward through the folded UTF-16 text.
function clusterCursor(offsets: Uint32Array) {
  let next = 0;
  return (unit: number) => {
    while (next < offsets.length && offsets[next] <= unit) next += 4;
    return next - 4;
  };
}

function originalBoundary(offsets: Uint32Array, cluster: number, boundary: number, end: boolean) {
  if (cluster < 0) return boundary;
  const foldedEnd = offsets[cluster + 1],
    originalEnd = offsets[cluster + 3];
  if ((end ? boundary - 1 : boundary) < foldedEnd) return end ? originalEnd : offsets[cluster + 2];
  return boundary + originalEnd - foldedEnd;
}

/** Map the start and exclusive end of successive matches in document order. */
export function originalOffsets({ offsets }: NormalizedText) {
  const clusterAt = clusterCursor(offsets);
  return (boundary: number, end = false) =>
    originalBoundary(offsets, clusterAt(end ? boundary - 1 : boundary), boundary, end);
}

/** Visit without allocating an array of every occurrence. The term is already folded. */
export function visitNormalizedMatches(
  source: NormalizedText,
  term: string,
  visit?: (from: number, to: number) => void,
  limit = Infinity,
): number {
  if (!term || limit <= 0) return 0;
  const { value, offsets } = source;
  const clusterAt = clusterCursor(offsets);
  let cursor = 0,
    availableFrom = 0,
    count = 0,
    index: number;
  while ((index = value.indexOf(term, cursor)) >= 0) {
    cursor = index + term.length;
    if (index < availableFrom) continue;
    const start = visit ? clusterAt(index) : -1;
    const end = clusterAt(cursor - 1);
    // Two folded matches inside the same original character produce one occurrence.
    if (end >= 0) availableFrom = offsets[end + 1];
    visit?.(
      originalBoundary(offsets, start, index, false),
      originalBoundary(offsets, end, cursor, true),
    );
    if (++count >= limit) break;
  }
  return count;
}

export function normalizedMatches(
  text: string | NormalizedText,
  query: string,
  limit = Infinity,
): TextMatch[] {
  const matches: TextMatch[] = [],
    term = normalizedTerm(query);
  if (term)
    visitNormalizedMatches(
      typeof text === 'string' ? normalizeText(text) : text,
      term,
      (from, to) => matches.push({ from, to }),
      limit,
    );
  return matches;
}

// Command and section labels can be searched by fragments. Manuscript searches stay literal.
export function labelSearch(query: string) {
  const phrase = normalizedTerm(query);
  const words = [...new Set(phrase.split(/\s+/u))];
  return (fields: string[]) => {
    if (!phrase) return [];
    const text = fields.map(normalizedTerm);
    if (text.some((field) => field.includes(phrase))) return [phrase];
    return words.length > 1 && words.every((word) => text.some((field) => field.includes(word)))
      ? words
      : null;
  };
}
