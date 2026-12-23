import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startDemoApi } from '../demo-api/server.js';

let api;
before(async () => { api = await startDemoApi(0); });
after(() => api?.stop());

const total = async (price, count) => (await (await fetch(`${api.url}/total?price=${price}&count=${count}`)).json()).total;

test('small order has no discount', async () => {
  assert.equal(await total(100, 2), 200);
});

test('order of 10 items gets 10 percent off', async () => {
  assert.equal(await total(100, 10), 900);
});

test('missing price answers 400', async () => {
  assert.equal((await fetch(`${api.url}/total?count=2`)).status, 400);
});
