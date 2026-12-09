import type { Response } from 'express';
import type { StreamEvent } from '../types.js';

const HEARTBEAT_MS = 15_000;

export interface SseChannel {
  send(event: StreamEvent): void;
  close(): void;
}

/**
 * Opens a Server-Sent Events stream on an Express response. Sends a comment
 * heartbeat so proxies (Render, Vercel edge) keep the connection open, and
 * disables buffering so each agent event reaches the browser immediately.
 */
export function openSse(res: Response): SseChannel {
  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();
  res.write(': connected\n\n');

  const heartbeat = setInterval(() => res.write(': ping\n\n'), HEARTBEAT_MS);
  let closed = false;
  const stop = () => {
    closed = true;
    clearInterval(heartbeat);
  };
  res.on('close', stop);

  return {
    send(event) {
      if (!closed) res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
    },
    close() {
      if (closed) return;
      stop();
      res.end();
    },
  };
}
