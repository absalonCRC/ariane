import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';

const formats = {
  StrongEmphasis: 'bold',
  Emphasis: 'italic',
  Strikethrough: 'strike',
  Link: 'link',
  Blockquote: 'quote',
} as const;
export type SelectionFormat = (typeof formats)[keyof typeof formats];
export type SelectionFormats = Record<SelectionFormat, boolean | 'mixed'>;

/** Visit visible text between Markdown delimiters, carrying styles from its ancestors. */
export function visitFormattedText(
  state: EditorState,
  visitText: (from: number, to: number, active: ReadonlySet<SelectionFormat>) => void,
  from = state.selection.main.from,
  to = state.selection.main.to,
) {
  if (to <= from) return;
  const tree = ensureSyntaxTree(state, to, 25) ?? syntaxTree(state);
  if (tree.length < to) return;
  function record(start: number, end: number, active: Set<SelectionFormat>) {
    if (start >= end || !/\S/u.test(state.sliceDoc(start, end))) return;
    visitText(start, end, active);
  }
  function visit(node: SyntaxNode, inherited: Set<SelectionFormat>) {
    if (/Mark$/.test(node.name) || (node.name === 'URL' && node.parent?.name === 'Link')) return;
    const format = formats[node.name as keyof typeof formats];
    const active = format ? new Set(inherited).add(format) : inherited;
    if (node.name === 'InlineCode') {
      record(node.from, node.to, active);
      return;
    }
    let start = Math.max(node.from, from);
    const end = Math.min(node.to, to);
    for (let child = node.childAfter(start); child && child.from < end; child = child.nextSibling) {
      record(start, child.from, active);
      visit(child, active);
      start = child.to;
    }
    record(start, end, active);
  }
  visit(tree.topNode, new Set());
  return true;
}

export function selectionFormats(state: EditorState): SelectionFormats | undefined {
  const present = new Set<SelectionFormat>();
  const missing = new Set<SelectionFormat>();
  const keys = Object.values(formats);
  const visited = visitFormattedText(state, (_from, _to, active) => {
    for (const key of keys) (active.has(key) ? present : missing).add(key);
  });
  if (!visited) return;
  function status(key: SelectionFormat) {
    return present.has(key) && (missing.has(key) ? 'mixed' : true);
  }
  return {
    bold: status('bold'),
    italic: status('italic'),
    strike: status('strike'),
    link: status('link'),
    quote: status('quote'),
  };
}
