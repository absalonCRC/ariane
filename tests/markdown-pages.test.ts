import { expect, it } from 'vitest';
import { markdownPages, PAGE_SIZE } from '../src/sources/markdownPages';
it('paginates at block boundaries, keeps references and bounds giant blocks', () => {
  const source =
    'Un paragraphe avec [une note][a].\n\n'.repeat(2000) +
    '[a]: https://example.org\n\n```txt\n' +
    'x'.repeat(PAGE_SIZE * 3) +
    '\n```';
  const result = markdownPages(source);
  expect(result.pages.length).toBeGreaterThan(4);
  expect(result.definitions).toContain('[a]:');
  expect(result.pages.every((p) => p.to - p.from <= PAGE_SIZE)).toBe(true);
  expect(result.pages.map((p) => source.slice(p.from, p.to)).join('')).toBe(source);
  expect(result.pages.some((p) => p.plain)).toBe(true);
});

it('keeps a heading and its first paragraph together, including the original blank lines', () => {
  const first = 'a'.repeat(PAGE_SIZE - 36);
  const next = '\n\n## La rive &amp; le pont\n\nElle observa la rivière.';
  const source = first + next;
  const result = markdownPages(source);
  expect(result.pages).toHaveLength(2);
  expect(source.slice(result.pages[0].from, result.pages[0].to)).toBe(first);
  expect(source.slice(result.pages[1].from, result.pages[1].to)).toBe(next);
  expect(result.pages.some((p) => p.plain)).toBe(false);
});

it('bounds trailing whitespace and preserves every UTF-16 position', () => {
  const source = '🌙 Lumière.' + '\n'.repeat(PAGE_SIZE * 2);
  const { pages } = markdownPages(source);
  expect(pages.every((p) => p.to - p.from <= PAGE_SIZE)).toBe(true);
  expect(pages.map((p) => source.slice(p.from, p.to)).join('')).toBe(source);
});
