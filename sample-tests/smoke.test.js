import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startDemoApi } from '../demo-api/server.js';

let api;
before(async () => { api = await startDemoApi(0); });
after(() => api?.stop());

test('users endpoint answers 200', async () => {
  assert.equal((await fetch(`${api.url}/users`)).status, 200);
});

test('unknown page answers 404', async () => {
  assert.equal((await fetch(`${api.url}/nope`)).status, 404);
});
