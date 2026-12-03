import type { Outline, Section } from '../contracts/project';

export interface SuggestionLine {
  section: string;
  node: string | null;
  from: number;
  to: number;
  text: string;
  signature: string;
  lineOffset: number;
  lineEnd: number;
  lineIndex: number;
}

export const passageKey = (p: Pick<SuggestionLine, 'section' | 'node'>) =>
  `${p.section}\u001f${p.node ?? ''}`;

export const suggestionLineKey = (line: SuggestionLine) =>
  `${passageKey(line)}\u001f${line.lineIndex}`;

const legacyPassage = [{ id: null, parent: null, start: 0 }] as const;
export function passageNodes(outline?: Outline | null) {
  return outline?.nodes.length ? outline.nodes : legacyPassage;
}

/** Last passage that starts at or before this UTF-16 position. */
export function passageIndexAt(nodes: readonly { start: number }[], position: number) {
  let low = 0,
    high = nodes.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (nodes[mid].start <= position) low = mid + 1;
    else high = mid;
  }
  return Math.max(0, low - 1);
}

export function passageSignature(section: Section, id: string | null) {
  const nodes = passageNodes(section.outline);
  const index = nodes.findIndex((node) => node.id === id);
  if (index < 0) return null;
  const node = nodes[index];
  return JSON.stringify([
    section.text.slice(node.start, nodes[index + 1]?.start),
    section.title,
    node.parent,
  ]);
}

export function visibleSuggestionLines(
  sections: Section[],
  viewport: { from: number; text: string },
): SuggestionLine[] {
  const result: SuggestionLine[] = [];
  const visibleEnd = viewport.from + viewport.text.length;
  let sectionOffset = 0;
  for (const [index, section] of sections.entries()) {
    if (sectionOffset > visibleEnd) break;
    const sectionEnd = sectionOffset + section.text.length;
    if (sectionEnd >= viewport.from) {
      const nodes = passageNodes(section.outline);
      const localStart = viewport.from - sectionOffset,
        localEnd = visibleEnd - sectionOffset;
      // A line ending exactly at the start of the sample is also an anchor.
      for (
        let i = passageIndexAt(nodes, localStart - 1);
        i < nodes.length && nodes[i].start <= localEnd;
        i++
      ) {
        const node = nodes[i],
          end = nodes[i + 1]?.start ?? section.text.length;
        let start = node.start,
          lineIndex = 0;
        while (start < end && start <= localEnd) {
          const newline = section.text.indexOf('\n', start);
          const lineEnd = newline < 0 ? end : Math.min(newline + 1, end);
          if (lineEnd >= localStart) {
            const text = section.text.slice(start, lineEnd);
            if (text.trim())
              result.push({
                section: section.id,
                node: node.id,
                text,
                from: sectionOffset + start,
                to: sectionOffset + lineEnd,
                signature: text.endsWith('\n') ? text.slice(0, -1) : text,
                lineOffset: start,
                lineEnd,
                lineIndex,
              });
          }
          start = lineEnd;
          lineIndex++;
        }
      }
    }
    sectionOffset =
      sectionEnd + (index < sections.length - 1 && !section.text.endsWith('\n\n') ? 2 : 0);
  }
  return result;
}
