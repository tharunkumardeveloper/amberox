import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { fakeLlm, TODAY } from './helpers.js';

const app = createApp({
  config: { allowedOrigins: ['https://amberox.vercel.app'] },
  llm: fakeLlm(() => {
    throw new Error('LLM must not be called for invalid input');
  }),
  today: () => TODAY,
});

describe('HTTP API', () => {
  it('serves /health, rejects invalid plans with field errors and restricts CORS', async () => {
    expect((await request(app).get('/health')).body.status).toBe('ok');

    const bad = await request(app)
      .post('/api/plan')
      .set('Origin', 'https://amberox.vercel.app')
      .send({ eventType: '', date: '2020-01-01', budget: -5, guests: 99999 });
    expect(bad.status).toBe(400);
    expect(Object.keys(bad.body.fieldErrors)).toEqual(
      expect.arrayContaining(['eventType', 'date', 'budget', 'guests']),
    );
    expect(bad.headers['access-control-allow-origin']).toBe('https://amberox.vercel.app');
    expect(bad.headers['x-content-type-options']).toBe('nosniff'); // helmet

    const evil = await request(app).get('/health').set('Origin', 'https://evil.example');
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();

    const email = await request(app).post('/api/email-plan').send({ email: 'a@b.co' });
    expect(email.status).toBe(503); // n8n not configured → graceful, not a crash
  });
});
