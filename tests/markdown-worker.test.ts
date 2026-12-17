import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { build } from 'vite';
import { expect, it, vi } from 'vitest';
import config from '../vite.config';
import type { MarkdownPages } from '../src/sources/markdownPages';

it('loads the browser bundle for long Markdown in a worker without a DOM', async () => {
  // Node's dependency conditions can hide a DOM-only browser import.
  const bundle = await build({
    configFile: false,
    resolve: config.resolve,
    logLevel: 'silent',
    build: {
      write: false,
      rollupOptions: { input: resolve('src/sources/markdownPages.worker.ts') },
    },
  });
  const result = Array.isArray(bundle) ? bundle[0] : bundle;
  if (!('output' in result)) throw new Error('Missing worker bundle');
  const entry = result.output.find((file) => file.type === 'chunk' && file.isEntry);
  if (entry?.type !== 'chunk') throw new Error('Missing worker entry');
  const postMessage = vi.fn<(pages: MarkdownPages) => void>();
  const self = { postMessage, onmessage: (_event: { data: string }) => {} };
  runInNewContext(entry.code, { self });
  const data = '## Rives &amp; reflets\n\nSur le pont.\n\n'.repeat(800);
  self.onmessage({ data });
  const { pages } = postMessage.mock.calls[0][0];
  expect(pages.length).toBeGreaterThan(1);
  expect(pages.every((p) => !p.plain)).toBe(true);
  expect(pages.map((p) => data.slice(p.from, p.to)).join('')).toBe(data);
});
