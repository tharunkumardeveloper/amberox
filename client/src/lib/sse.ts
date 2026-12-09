/** One parsed Server-Sent Events frame. */
export interface SseFrame {
  event: string;
  data: string;
}

/** Splits "field: value" (a missing colon means the whole line is the field). */
function splitLine(line: string): [string, string] {
  const colon = line.indexOf(':');
  if (colon === -1) return [line, ''];
  const value = line.slice(colon + 1);
  return [line.slice(0, colon), value.startsWith(' ') ? value.slice(1) : value];
}

/** One frame's event name and joined data lines; null when it carries no data. */
function parseFrame(raw: string): SseFrame | null {
  let event = 'message';
  const data: string[] = [];
  for (const line of raw.split('\n').filter((l) => l && !l.startsWith(':'))) {
    const [field, value] = splitLine(line);
    if (field === 'event') event = value;
    else if (field === 'data') data.push(value);
  }
  return data.length > 0 ? { event, data: data.join('\n') } : null;
}

/**
 * Incremental Server-Sent Events parser. Network chunks can split a frame
 * anywhere, so text is buffered until a blank line ends the frame. Comment
 * lines (": ping") are ignored, per the SSE spec.
 */
export function createSseParser(onFrame: (frame: SseFrame) => void) {
  let buffer = '';

  const flushFrame = (raw: string) => {
    const frame = parseFrame(raw);
    if (frame) onFrame(frame);
  };

  return {
    /** Feeds a decoded text chunk; emits every frame it completes. */
    push(chunk: string) {
      buffer += chunk.replace(/\r\n?/g, '\n');
      let boundary = buffer.indexOf('\n\n');
      while (boundary !== -1) {
        flushFrame(buffer.slice(0, boundary));
        buffer = buffer.slice(boundary + 2);
        boundary = buffer.indexOf('\n\n');
      }
    },
    /** Emits any trailing frame that was not followed by a blank line. */
    end() {
      if (buffer.trim()) flushFrame(buffer);
      buffer = '';
    },
  };
}
