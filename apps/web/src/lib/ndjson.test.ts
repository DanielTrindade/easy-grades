import { describe, expect, it } from 'vitest';
import { readNdjson } from './ndjson';

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

describe('readNdjson', () => {
  it('delivers one object per line even when a chunk cuts a line in half', async () => {
    const lines: unknown[] = [];
    await readNdjson(streamOf(['{"stage":"histo', 'rico"}\n{"stage":"notas"}\n{"res', 'ult":1}']), (line) => lines.push(line));
    expect(lines).toEqual([{ stage: 'historico' }, { stage: 'notas' }, { result: 1 }]);
  });

  it('skips blank lines and rejects a line that is not JSON', async () => {
    const lines: unknown[] = [];
    await readNdjson(streamOf(['\n{"a":1}\n\n']), (line) => lines.push(line));
    expect(lines).toEqual([{ a: 1 }]);
    await expect(readNdjson(streamOf(['{"a":1}\nnão é json\n']), () => undefined)).rejects.toThrow();
  });
});
