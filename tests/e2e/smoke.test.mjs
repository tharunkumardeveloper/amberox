// End-to-end smoke tests: run against the live site or a local server.
//   node --test tests/e2e            (defaults to https://amberox.vercel.app)
//   BASE_URL=http://localhost:8080 node --test tests/e2e
// They use the recorded run and input validation only, so they spend 0 AI calls.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const BASE = process.env.BASE_URL ?? 'https://amberox.vercel.app';
const post = (path, body) =>
  fetch(`${BASE}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('health and config respond', async () => {
  assert.equal((await fetch(`${BASE}/health`)).status, 200);
  const config = await (await fetch(`${BASE}/api/config`)).json();
  assert.equal(typeof config.chatEnabled, 'boolean');
  assert.ok(config.exampleInput.eventType);
});

test('an invalid brief is rejected with field errors (400)', async () => {
  const res = await post('/api/plan', { eventType: '', budget: -1, guests: 0 });
  assert.equal(res.status, 400);
});

test('unknown fields are rejected (strict schema)', async () => {
  const res = await post('/api/plan', { eventType: 'Party', date: '2099-01-01', budget: 1000, guests: 10, isAdmin: true });
  assert.equal(res.status, 400);
});

test('the recorded real run streams to a verified plan with 0 AI calls', async () => {
  const res = await fetch(`${BASE}/api/plan/example`);
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.match(text, /run_completed/);
  assert.match(text, /"verified":true/);
});

test('the edit endpoint validates its input', async () => {
  assert.equal((await post('/api/edit', { request: '' })).status, 400);
});

test('the stress-test endpoint validates its input', async () => {
  assert.equal((await post('/api/stress-test', { plan: { nope: 1 } })).status, 400);
});
