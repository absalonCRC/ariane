import type { Source } from '../contracts/sources';

// Native cards can store the same description in the front matter and body.
// Keep it in the fields when the preview is truncated or the values differ.
export function sourceFields(source: Source, preview?: string) {
  return Object.entries(source.fields || {}).filter(([key, value]) => {
    const name = key.toLowerCase();
    if (['nom', 'title', 'type', 'alias', 'aliases'].includes(name)) return false;
    if (name === 'titre' && (preview === undefined || value === source.title)) return false;
    if (value === null || value === '' || (Array.isArray(value) && !value.length)) return false;
    if (name !== 'description' || typeof value !== 'string') return true;
    if (preview !== undefined) return preview !== value;
    if (source.kind === 'PDF' || source.kind === 'Image') return true;
    return source.text !== value && source.text !== '# ' + source.title + '\n\n' + value;
  });
}
