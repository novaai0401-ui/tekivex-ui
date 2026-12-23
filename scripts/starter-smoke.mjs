#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// starter-smoke — scaffold each create-tekivex-app template and use it the way
// a new user does: type-check and build it, then open both the dev server and
// the production build in Chromium.
//
//   node scripts/starter-smoke.mjs --template basic|secure   (after `npm run build`)
//
// The scaffolded app installs this checkout's tekivex-ui (packed tarball), so
// a breaking API change fails here before it reaches the template. The range
// written in the template is checked separately: it must accept the current
// version, or new users silently get an old major.
//
// Env: STARTER_SMOKE_KEEP=1 keeps the scratch dir; CHROMIUM_PATH overrides the
// browser binary.
// ─────────────────────────────────────────────────────────────────────────────

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const i = process.argv.indexOf('--template');
const TEMPLATE = i > -1 ? process.argv[i + 1] : 'basic';
if (!['basic', 'secure'].includes(TEMPLATE)) {
  console.error('usage: starter-smoke.mjs --template basic|secure');
  process.exit(2);
}

let scratch;
const servers = [];
const step = (msg) => console.log(`\n▶ [starter: ${TEMPLATE}] ${msg}`);
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

function sh(cmd, args, cwd) {
  const res = spawnSync(cmd, args, { encoding: 'utf8', cwd });
  if (res.status !== 0) {
    throw new Error(`${cmd} ${args.join(' ')} failed (exit ${res.status}):\n${`${res.stdout}${res.stderr}`.slice(-6000)}`);
  }
  return res.stdout;
}

function freePort() {
  return new Promise((ok, fail) => {
    const s = createServer();
    s.on('error', fail);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });
}

async function serve(app, args) {
  const port = await freePort();
  servers.push(
    spawn('npx', ['vite', ...args, '--port', String(port), '--strictPort', '--host', '127.0.0.1'], {
      cwd: app,
      stdio: 'ignore',
      detached: true,
    }),
  );
  const url = `http://127.0.0.1:${port}/`;
  for (const until = Date.now() + 30_000; Date.now() < until; ) {
    try {
      if ((await fetch(url)).ok) return url;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`vite ${args.join(' ')} did not answer at ${url}`);
}

async function drive(browser, url) {
  const page = await browser.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) problems.push(`console: ${m.text()}`);
  });
  page.on('dialog', (d) => d.accept());
  await page.goto(url);
  try {
    await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 10_000 });
    await page.getByRole('button').first().click();
    const text = await page.locator('body').innerText();
    if (/\\u[0-9a-f]{4}|\{\{/i.test(text)) problems.push(`unrendered escape or placeholder in: ${text.slice(0, 300)}`);
  } catch (err) {
    problems.push(`app did not render: ${String(err.message).split('\n')[0]}`);
  }
  await page.close();
  if (problems.length) throw new Error(`browser reported problems at ${url}:\n  ${problems.join('\n  ')}`);
}

async function main() {
  if (!existsSync(join(ROOT, 'dist', 'index.js'))) throw new Error('dist/ not found. Run `npm run build` first.');
  const require = createRequire(join(ROOT, 'package.json'));

  step('scaffold');
  scratch = mkdtempSync(join(tmpdir(), `tkx-starter-${TEMPLATE}-`));
  const cli = join(ROOT, 'packages', 'create-tekivex-app', 'bin', 'create-tekivex-app.mjs');
  sh('node', [cli, 'my-app', '--template', TEMPLATE, '--no-install', '--no-git'], scratch);
  const app = join(scratch, 'my-app');
  const pkgFile = join(app, 'package.json');
  const pkg = readJson(pkgFile);

  step('the template asks for the current tekivex-ui');
  const { version } = readJson(join(ROOT, 'package.json'));
  const range = pkg.dependencies['tekivex-ui'];
  const [major] = version.split('.');
  if (range.replace(/^\^/, '').split('.')[0] !== major) {
    throw new Error(`template "${TEMPLATE}" asks for tekivex-ui ${range}, but the current version is ${version}`);
  }
  console.log(`  ✓ ${range} matches ${version}`);

  step('install this checkout and build');
  const tarball = sh('npm', ['pack', '--silent', '--ignore-scripts', '--pack-destination', scratch], ROOT).trim().split(/\s+/).pop();
  pkg.dependencies['tekivex-ui'] = `file:${join(scratch, tarball)}`;
  writeFileSync(pkgFile, `${JSON.stringify(pkg, null, 2)}\n`);
  sh('npm', ['install', '--no-audit', '--no-fund', '--loglevel=error'], app);
  sh('npm', ['run', 'build'], app);
  console.log('  ✓ npm run build');

  const { chromium } = require('playwright');
  const browser = await chromium.launch(
    process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  );
  try {
    step('open the dev server and the production build');
    await drive(browser, await serve(app, []));
    console.log('  ✓ npm run dev: renders, no console errors');
    await drive(browser, await serve(app, ['preview']));
    console.log('  ✓ npm run preview: renders, no console errors');
  } finally {
    await browser.close();
  }
  console.log(`\n✓ starter smoke test passed: ${TEMPLATE}\n`);
}

let failed = false;
try {
  await main();
} catch (err) {
  failed = true;
  console.error(`\n✗ starter smoke test FAILED: ${TEMPLATE}\n${err.stack ?? err}`);
  if (scratch) console.error(`\nScratch dir kept for triage: ${scratch}`);
} finally {
  for (const s of servers) {
    try {
      process.kill(-s.pid, 'SIGTERM');
    } catch {
      /* already gone */
    }
  }
}
if (!failed && scratch && process.env.STARTER_SMOKE_KEEP !== '1') rmSync(scratch, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
