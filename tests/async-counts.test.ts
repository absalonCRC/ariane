import { expect, it, vi } from 'vitest';
import { DocumentCounts } from '../src/editor/counts';
import { measureText, type CountJob } from '../src/editor/countMetrics';

it('counts manuscript words and visible characters across French and Unicode lines', () => {
  for (const [text, words, characters] of [
    ['', 0, 0],
    ['Bonjour !\nOui', 3, 13],
    ['é e\u0301 👨‍👩‍👧‍👦', 3, 5],
    ['A\r\nB\n👩🏾‍🔬\r\nCafe\u0301', 4, 10],
    ['\n\r\n', 0, 2],
  ] as const) {
    expect(measureText({ id: 's', version: 1, text })).toEqual({ id: 's', version: 1, words, characters });
  }
});

it('rejects stale worker replies and stops publishing after disposal', () => {
  const worker={onmessage:null as null|((event:{data:ReturnType<typeof measureText>[]})=>void),onerror:null,postMessage:vi.fn(),terminate:vi.fn()};
  vi.stubGlobal('Worker', class {});
  const publish=vi.fn();
  const counts=new DocumentCounts(publish,()=>worker as unknown as Worker);
  try {
    counts.update([{id:'b',text:'👨‍👩‍👧‍👦'}]);
    expect(worker.postMessage).not.toHaveBeenCalled();
    counts.update([{id:'a',text:'ancien texte '.repeat(800)}]);
    const first=worker.postMessage.mock.calls[0][0] as CountJob[];
    counts.update([{id:'a',text:'modifié'}]);
    const second=worker.postMessage.mock.calls[1][0] as CountJob[];
    worker.onmessage!({data:second.map(measureText)});
    worker.onmessage!({data:first.map(measureText)});
    expect(publish).toHaveBeenLastCalledWith(2,8);
    counts.destroy();
    const calls=publish.mock.calls.length;
    worker.onmessage!({data:first.map(measureText)});
    expect(publish).toHaveBeenCalledTimes(calls);
    expect(worker.terminate).toHaveBeenCalledOnce();
  } finally {counts.destroy();vi.unstubAllGlobals();}
});
