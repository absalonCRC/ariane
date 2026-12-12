import { t } from '../i18n';
import type { Section } from '../contracts/project';
import type { Source } from '../contracts/sources';
import { ordered } from '../project/tree';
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
  for (const section of ordered(sections)) {
    if (section.trashed) continue;
    for (const match of searchableText(section.text).matchAll(pattern)) {
      const from = match.index,
        to = from + match[0].length;
      const kind = match[0].startsWith('[@') || match[0].startsWith('[^') ? 'reference' : 'mention';
      if (++counts[kind] > limits[kind]) continue;
      const matched = section.text.slice(from, to);
      // Repeated names can share the same excerpt. Keep the offset of this match
      // in the compact preview separate from its UTF-16 position in the editor.
      const before = (from > 55 ? '…' : '') + section.text.slice(Math.max(0, from - 55), from);
      results.push({
        key: `${section.id}:${from}`,
        section: section.id,
        title: section.title || t('Sans titre'),
        from,
        to,
        matched,
        kind,
        excerptOffset: before.replace(/\s+/g, ' ').length,
        excerpt:
          (before + section.text.slice(from, to + 90)).replace(/\s+/g, ' ') +
          (to + 90 < section.text.length ? '…' : ''),
      });
    }
  }
  return { items: results, counts };
}

export function sourceOccurrences(sections: Section[], source: Source): SourceOccurrence[] {
  return sourceOccurrencePage(sections, source).items;
}
