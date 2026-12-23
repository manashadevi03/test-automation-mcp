// The tools an AI assistant can use. It reads the descriptions to decide which one fits a request.
import { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod';
import { runSuite } from './run-tests.js';
import { checkApi } from './check-api.js';

const say = (text) => ({ content: [{ type: 'text', text }] });
const problem = (text) => ({ ...say(text), isError: true });

export function createServer(config, options = {}) {
  const server = new McpServer({ name: 'test-automation', version: '1.0.0' });
  const suites = Object.keys(config.suites);
  const apis = Object.keys(config.apis);
  let lastRun = null;
  let running = false;

  server.registerTool('list_test_suites', {
    title: 'List test suites',
    description: 'Lists the test suites that can be run, with what each one covers. Runs nothing.',
    inputSchema: z.object({}),
    annotations: { readOnlyHint: true },
  }, async () => say(suites.map((name) => `${name}: ${config.suites[name].description}`).join('\n')));

  server.registerTool('run_tests', {
    title: 'Run tests',
    description: 'Runs one test suite and returns how many tests passed and failed, with an id for each failure. Use get_failure with that id for the full error.',
    inputSchema: z.object({
      suite: z.enum(suites).describe('Which suite to run'),
      name_contains: z.string().trim().min(1).max(100).optional().describe('Run only tests whose name contains this text'),
    }),
    annotations: { readOnlyHint: false, destructiveHint: false },
  }, async ({ suite, name_contains }) => {
    if (running) return problem('Another test run is still going. Try again when it has finished.');
    running = true;
    try {
      const { tests, problem: trouble, seconds } = await runSuite(config.suites[suite], { nameContains: name_contains, ...options });
      const count = (status) => tests.filter((t) => t.status === status).length;
      const failures = tests.filter((t) => t.status === 'failed').map((t, i) => ({ id: `F${i + 1}`, ...t }));
      lastRun = { suite, failures };
      if (trouble) return problem(`ERROR in suite "${suite}": ${trouble}. This is not a pass.`);
      const verdict = failures.length ? 'FAILED' : count('passed') ? 'PASSED' : 'NOTHING TESTED';
      return say([
        `${verdict}: suite "${suite}" in ${seconds} s`,
        `Passed ${count('passed')}, failed ${failures.length}, skipped ${count('skipped')}`,
        ...failures.map((f) => `${f.id}: ${f.name}`),
      ].join('\n'));
    } finally { running = false; }
  });

  server.registerTool('get_failure', {
    title: 'Get failure details',
    description: 'Returns the full error and location of one failed test from the most recent run_tests call.',
    inputSchema: z.object({ id: z.string().regex(/^F\d+$/).describe('Failure id from run_tests, such as F1') }),
    annotations: { readOnlyHint: true },
  }, async ({ id }) => {
    if (!lastRun) return problem('No tests have been run yet. Use run_tests first.');
    const f = lastRun.failures.find((x) => x.id === id);
    if (!f) return problem(`The last run ("${lastRun.suite}") has no failure ${id}.`);
    const file = f.file ? f.file.split(/[\\/]/).slice(-2).join('/') : 'unknown file';
    return say(`${f.name}\nSuite: ${lastRun.suite}\nWhere: ${file}:${f.line}\nError:\n${(f.error || 'No message').slice(0, 3000)}`);
  });

  server.registerTool('check_api_status', {
    title: 'Check API status',
    description: 'Checks if an API is UP, SLOW or DOWN by calling it once. Leave out "api" to check all of them.',
    inputSchema: z.object({ api: z.enum(apis).optional().describe('Which API to check') }),
    annotations: { readOnlyHint: true, openWorldHint: true },
  }, async ({ api }) => {
    const names = api ? [api] : apis;
    const results = await Promise.all(names.map((name) => checkApi(config.apis[name])));
    return say(names.map((name, i) => `${name}: ${results[i].state} (${results[i].detail})`).join('\n'));
  });

  return server;
}
