/** One parsed Server-Sent Events frame. */
export interface SseFrame {
  event: string;
  data: string;
}

/**
 * Incremental Server-Sent Events parser. Network chunks can split a frame
 * anywhere, so text is buffered until a blank line ends the frame. Comment
 * lines (": ping") are ignored, per the SSE spec.
 */
export function createSseParser(onFrame: (frame: SseFrame) => void) {
  let buffer = '';

  const flushFrame = (raw: string) => {
    let event = 'message';
    const data: string[] = [];
    for (const line of raw.split('\n')) {
      if (!line || line.startsWith(':')) continue;
      const colon = line.indexOf(':');
      const field = colon === -1 ? line : line.slice(0, colon);
      const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '');
      if (field === 'event') event = value;
      else if (field === 'data') data.push(value);
    }
    if (data.length > 0) onFrame({ event, data: data.join('\n') });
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
