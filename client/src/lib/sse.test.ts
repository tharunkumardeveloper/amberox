import { describe, expect, it } from 'vitest';
import { createSseParser, type SseFrame } from './sse';

describe('createSseParser', () => {
  it('reassembles frames split across network chunks and ignores ping comments', () => {
    const frames: SseFrame[] = [];
    const parser = createSseParser((f) => frames.push(f));
    parser.push(': ping\n\nevent: run_started\nda');
    parser.push('ta: {"seq":0}\n\nevent: step_started\r\ndata: {"seq":1}\r\n');
    parser.push('\r\n');
    parser.end();
    expect(frames).toEqual([
      { event: 'run_started', data: '{"seq":0}' },
      { event: 'step_started', data: '{"seq":1}' },
    ]);
  });

  it('joins multi-line data fields and flushes a trailing frame on end()', () => {
    const frames: SseFrame[] = [];
    const parser = createSseParser((f) => frames.push(f));
    parser.push('data: line one\ndata: line two');
    expect(frames).toHaveLength(0);
    parser.end();
    expect(frames).toEqual([{ event: 'message', data: 'line one\nline two' }]);
  });
});
