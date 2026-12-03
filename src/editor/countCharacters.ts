// Count user-perceived characters, including spaces and line breaks.
const segmenter =
  typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null;

// These characters form individual graphemes, except for the CR/LF pair.
const needsSegmentation = /[^\u0000-\u00ffŒœŸ\u2000-\u200a\u2010-\u202f]/u;

export function countCharacters(text: string): number {
  let count = 0;
  if (!segmenter) {
    for (const _ of text) count++;
    return count;
  }
  if (!needsSegmentation.test(text) && !text.includes('\r\n')) return text.length;
  // LF always ends a grapheme. Keep it with its line so CR/LF counts as one.
  for (let from = 0; from < text.length;) {
    const newline = text.indexOf('\n', from);
    const to = newline < 0 ? text.length : newline + 1;
    const line = text.slice(from, to);
    if (needsSegmentation.test(line)) {
      for (const _ of segmenter.segment(line)) count++;
    } else {
      count += line.length - (line.endsWith('\r\n') ? 1 : 0);
    }
    from = to;
  }
  return count;
}
