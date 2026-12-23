// Starts the real server and talks to it the way an AI app does, using the official MCP client.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { startDemoApi } from '../demo-api/server.js';
import { ROOT, runSuite } from '../src/run-tests.js';
import { checkApi } from '../src/check-api.js';

let client;
before(async () => {
  client = new Client({ name: 'tests', version: '1.0.0' });
  // Started from another folder on purpose, because AI apps do the same.
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(ROOT, 'src', 'index.js')], cwd: os.tmpdir(), stderr: 'ignore' }));
});
after(() => client.close());

const call = async (name, args = {}) => {
  const r = await client.callTool({ name, arguments: args });
  return { text: r.content[0].text, isError: Boolean(r.isError) };
};
const refused = async (name, args) => {
  try { return (await call(name, args)).isError; } catch { return true; }
};

test('offers four tools, each with a description', async () => {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), ['check_api_status', 'get_failure', 'list_test_suites', 'run_tests']);
  assert.ok(tools.every((t) => t.description.length > 30));
});

test('get_failure explains when nothing has run', async () => {
  const r = await call('get_failure', { id: 'F1' });
  assert.ok(r.isError);
  assert.match(r.text, /No tests have been run yet/);
});

test('lists the suites', async () => {
  assert.match((await call('list_test_suites')).text, /smoke: .+\norders: /);
});

test('runs a passing suite', async () => {
  const r = await call('run_tests', { suite: 'smoke' });
  assert.match(r.text, /^PASSED/);
  assert.match(r.text, /Passed 2, failed 0/);
});

test('finds the planted bug and gives its details', async () => {
  const run = await call('run_tests', { suite: 'orders' });
  assert.match(run.text, /^FAILED/);
  assert.match(run.text, /Passed 2, failed 1/);
  assert.match(run.text, /F1: order of 10 items/);
  const detail = await call('get_failure', { id: 'F1' });
  assert.match(detail.text, /Where: sample-tests\/orders\.test\.js:\d+/);
  assert.match(detail.text, /1000/);
  assert.match(detail.text, /900/);
});

test('runs only the tests with a matching name', async () => {
  assert.match((await call('run_tests', { suite: 'orders', name_contains: 'small order' })).text, /Passed 1, failed 0/);
});

test('a name that matches nothing is an error, not a pass', async () => {
  const r = await call('run_tests', { suite: 'orders', name_contains: 'zzz' });
  assert.ok(r.isError);
  assert.match(r.text, /not a pass/);
});

test('refuses unknown suites, file paths, unknown APIs and web addresses', async () => {
  assert.ok(await refused('run_tests', { suite: '../../secret.js' }));
  assert.ok(await refused('run_tests', { suite: 'smoke; rm -rf /' }));
  assert.ok(await refused('check_api_status', { api: 'http://169.254.169.254/' }));
});

test('text from the AI is never run as a command', async () => {
  const file = path.join(os.tmpdir(), `mcp-proof-${process.pid}`);
  await call('run_tests', { suite: 'smoke', name_contains: `x; touch ${file};` });
  await call('run_tests', { suite: 'smoke', name_contains: `x" & touch ${file} & "` });
  await call('run_tests', { suite: 'smoke', name_contains: `$(touch ${file})` });
  assert.equal(fs.existsSync(file), false);
});

test('refuses a second run while one is going', async () => {
  const [a, b] = await Promise.all([call('run_tests', { suite: 'smoke' }), call('run_tests', { suite: 'smoke' })]);
  assert.equal([a, b].filter((r) => /still going/.test(r.text)).length, 1);
});

test('reports APIs that are up, slow, down and offline', async () => {
  const api = await startDemoApi(0);
  try {
    assert.equal((await checkApi({ url: `${api.url}/users`, slowAfterMs: 500 })).state, 'UP');
    assert.equal((await checkApi({ url: `${api.url}/orders`, slowAfterMs: 500 })).state, 'SLOW');
    assert.match((await checkApi({ url: `${api.url}/payments` })).detail, /503/);
    assert.match((await checkApi({ url: `${api.url}/orders`, timeoutMs: 100 })).detail, /no answer after 100 ms/);
  } finally { api.stop(); }
  assert.equal((await checkApi({ url: 'http://127.0.0.1:9/' })).state, 'DOWN');
});

test('checks the APIs in config.json through the server', async () => {
  assert.match((await call('check_api_status', { api: 'users' })).text, /^users: DOWN \(ECONNREFUSED\)$/);
  const api = await startDemoApi();
  try {
    assert.match((await call('check_api_status')).text, /^users: UP .+\norders: SLOW .+\npayments: DOWN .+503/);
  } finally { api.stop(); }
});

test('stops a test run that hangs, and never counts a crash or an empty file as a pass', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-'));
  fs.writeFileSync(path.join(root, 'hang.test.mjs'), "import {test} from 'node:test'; test('hang', () => new Promise(() => setInterval(() => {}, 1000)));");
  fs.writeFileSync(path.join(root, 'crash.test.mjs'), 'this is not javascript');
  const hang = await runSuite({ files: ['hang.test.mjs'] }, { root, timeoutMs: 1500 });
  assert.match(hang.problem, /Stopped after 1.5 seconds/);
  const crash = await runSuite({ files: ['crash.test.mjs'] }, { root });
  assert.match(crash.problem, /crash\.test\.mjs could not run/);
  fs.writeFileSync(path.join(root, 'empty.test.mjs'), '// no tests here');
  const empty = await runSuite({ files: ['empty.test.mjs'] }, { root });
  assert.deepEqual(empty.tests, []);
  assert.match(empty.problem, /No tests ran/);
  fs.rmSync(root, { recursive: true, force: true });
});
