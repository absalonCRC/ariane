import { t } from '../i18n';
import type { Section } from '../contracts/project';
import type { Source } from '../contracts/sources';
import { sectionsForSearch } from '../project/tree';
export interface ManuscriptLocation {
  section: string;
  from: number;
}
export interface SourceOccurrence extends ManuscriptLocation {
  key: string;
  title: string;
  to: number;
  excerpt: string;
  kind: 'reference' | 'mention';
  matched: string;
}
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Mask Markdown regions that are source text rather than manuscript prose. Preserve
// every UTF-16 position so a result still points to the original editor text.
export function searchableText(text: string): string {
  const chunks: string[] = [];
  let copied = 0;
  const hide = (from: number, to: number) => {
    chunks.push(text.slice(copied, from), ' '.repeat(to - from));
    copied = to;
  };
  let fence: { marker: string; length: number } | null = null;
  let offset = 0;
  for (const line of text.split('\n')) {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (fence) {
      hide(offset, offset + line.length);
      if (marker && marker[1][0] === fence.marker && marker[1].length >= fence.length) fence = null;
    } else if (marker) {
      fence = { marker: marker[1][0], length: marker[1].length };
      hide(offset, offset + line.length);
    } else if (/^\s*\[\^[^\]]+\]:/.test(line) || /^(?: {4,}|\t)/.test(line)) {
      hide(offset, offset + line.length);
    }
    offset += line.length + 1;
  }
  const prose = chunks.length ? chunks.join('') + text.slice(copied) : text;
  return prose.includes('`')
    ? prose.replace(/(`+)(?!`)[^`\n]*?\1(?!`)/gu, (code) => ' '.repeat(code.length))
    : prose;
}

// A compact excerpt has its own offsets. Keep the editor coordinates in UTF-16.
export function occurrenceExcerpt(text: string, from: number, to: number) {
  let start = Math.max(0, from - 55);
  let end = Math.min(text.length, to + 90);
  // Finish nearby words, without expanding an unbroken URL to its full length.
  const first = text.slice(Math.max(0, start - 20), start).match(/(?:^|\s)(\S{1,19})$/u);
  const last = text.slice(end, end + 20).match(/^(\S{1,19})(?:\s|$)/u);
  if (first && !/\s/u.test(text[start])) start -= first[1].length;
  if (last && !/\s/u.test(text[end - 1])) end += last[1].length;
  if (start && /[\uDC00-\uDFFF]/.test(text[start])) start--;
  if (end < text.length && /[\uDC00-\uDFFF]/.test(text[end])) end++;
  const before = (start ? '… ' : '') + text.slice(start, from);
  return {
    excerptOffset: before.replace(/\s+/g, ' ').length,
    excerpt: (before + text.slice(from, end) + (end < text.length ? ' …' : '')).replace(/\s+/g, ' '),
  };
}

// Literal names and aliases are navigation aids, not confirmed entity assignments.
// Keep original UTF-16 offsets so CodeMirror can reveal the precise passage.
export function sourceOccurrencePage(
  sections: Section[],
  source: Source,
  limits = { reference: Infinity, mention: Infinity },
) {
  const counts = { reference: 0, mention: 0 };
  const names = [...new Set([source.title, ...source.aliases].map((s) => s.trim()).filter(Boolean))]
    .sort((a, b) => b.length - a.length)
    .map(escape);
  const ref = `(?:ariane-[a-z0-9]+-)*source-${escape(source.id.slice(0, 10))}(?:-[a-z0-9]+)*`;
  const references = `\\[@${ref}(?:,[^\\]]*)?\\]|\\[\\^${ref}\\]`;
  const pattern = new RegExp(
    references +
      (names.length ? `|(?<![\\p{L}\\p{N}_])(?:${names.join('|')})(?![\\p{L}\\p{N}_])` : ''),
    'giu',
  );
  const results: (SourceOccurrence & { excerptOffset: number })[] = [];
  for (const section of sectionsForSearch(sections)) {
    for (const match of searchableText(section.text).matchAll(pattern)) {
      const from = match.index,
        to = from + match[0].length;
      const kind = match[0].startsWith('[@') || match[0].startsWith('[^') ? 'reference' : 'mention';
      if (++counts[kind] > limits[kind]) continue;
      const matched = section.text.slice(from, to);
      results.push({
        key: `${section.id}:${from}`,
        section: section.id,
        title: section.title || t('Sans titre'),
        from,
        to,
        matched,
        kind,
        ...occurrenceExcerpt(section.text, from, to),
      });
    }
  }
  return { items: results, counts };
}

export function sourceOccurrences(sections: Section[], source: Source) {
  return sourceOccurrencePage(sections, source).items;
}
