// Runs one test suite from config.json in a separate process.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPORTER = pathToFileURL(path.join(ROOT, 'src', 'reporter.js')).href;
const MAX_OUTPUT = 1_000_000;
const MAX_TIME = 50_000; // many AI apps give up after 60 seconds, so answer before that

export function runSuite(suite, { nameContains, timeoutMs = MAX_TIME, root = ROOT } = {}) {
  // --test-force-exit: stop when the tests are done, even if they left a server or timer open.
  const args = ['--test', '--test-force-exit', `--test-reporter=${REPORTER}`, '--test-reporter-destination=stdout'];
  // Escaped, so the text is matched as plain words and not as a pattern.
  if (nameContains) args.push(`--test-name-pattern=${nameContains.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}`);
  args.push(...suite.files.map((f) => path.join(root, f)));

  // Without this, a test run started from inside another test run stays silent.
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;

  return new Promise((resolve) => {
    const started = Date.now();
    // No shell: arguments are passed as they are, so text from the AI can never become a command.
    const child = spawn(process.execPath, args, { cwd: root, env, shell: false, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    let timedOut = false;
    child.stdout.on('data', (d) => { if (out.length < MAX_OUTPUT) out += d; });
    child.stderr.on('data', (d) => { if (err.length < 5000) err += d; });
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, timeoutMs);
    const finish = (problem) => {
      clearTimeout(timer);
      const lines = out.split('\n').flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } });
      // Node also reports on the file itself, for example when it crashes or when no test in it ran.
      // That is not a test result, so it must never be counted as a pass.
      const aboutFile = (t) => suite.files.some((f) => path.resolve(root, f) === path.resolve(root, t.name));
      const tests = lines.filter((t) => !aboutFile(t));
      const broken = lines.find((t) => aboutFile(t) && t.status === 'failed');
      if (!problem && timedOut) problem = `Stopped after ${timeoutMs / 1000} seconds`;
      if (!problem && !tests.length && nameContains) problem = `No test name contains "${nameContains}"`;
      else if (!problem && broken) problem = `${path.basename(broken.name)} could not run: ${broken.error}`;
      if (!problem && !tests.length) problem = `No tests ran. ${err.trim().slice(0, 500)}`.trim();
      resolve({ tests, problem: problem || '', seconds: Math.round((Date.now() - started) / 100) / 10 });
    };
    child.once('error', (e) => finish(e.message));
    child.once('close', () => finish());
  });
}
