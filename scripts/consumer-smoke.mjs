#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// consumer-smoke — install the packed package into a fresh app and use it the
// way a consumer does.
//
//   node scripts/consumer-smoke.mjs --app vite --react 18
//   node scripts/consumer-smoke.mjs --app vite --react 19
//   node scripts/consumer-smoke.mjs --app next            (App Router, React 19)
//
// Steps (after `npm run build`):
//   1. `npm pack` — test exactly what npm would publish.
//   2. Scaffold examples/consumer-smoke/<app> + shared/SmokeApp.tsx in a
//      scratch dir and `npm install` the tarball with the chosen React and
//      @types/react major. No `transpilePackages`, no file: links.
//   3. Assert the React major, and that tekivex-ui did not bring its own
//      React copy (a duplicate React breaks hooks).
//   4. vite: strict `tsc` against that @types/react; server-render through
//      the ESM and CJS entry points in plain Node; `vite build`.
//      next: `next build` (type-checks; fails on the old chunk-format
//      regression strings).
//   5. Serve the production build and drive it in Chromium (Playwright):
//      SSR markup present (next) without an agent-tool manifest, click,
//      type, a tekivex-ui/webmcp tool registered exactly once after
//      hydration (and called through the browser's WebMCP API when the
//      Chromium build has one), open and Escape-close a dialog — with zero
//      console errors, page errors or hydration warnings.
//
// Env: CONSUMER_SMOKE_KEEP=1 keeps the scratch dir; CHROMIUM_PATH overrides
// the browser binary.
// ─────────────────────────────────────────────────────────────────────────────

import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATES = join(ROOT, 'examples', 'consumer-smoke');

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : fallback;
};
const APP = arg('app', 'vite');
const REACT = Number(arg('react', APP === 'next' ? '19' : '19'));
if (!['vite', 'next'].includes(APP) || ![18, 19].includes(REACT)) {
  console.error('usage: consumer-smoke.mjs --app vite|next [--react 18|19]');
  process.exit(2);
}
if (APP === 'next' && REACT !== 19) {
  console.error('The App Router smoke test runs on React 19 (what current Next.js ships with).');
  process.exit(2);
}

// Strings that mean the RSC chunk-format regression (v3.17) is back.
const NEXT_FAIL_STRINGS = ["Cannot read properties of undefined (reading 'call')", 'ChunkLoadError'];

const label = `${APP} + React ${REACT}`;
let scratch;
let server;

function step(msg) {
  console.log(`\n▶ [${label}] ${msg}`);
}
function sh(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, { encoding: 'utf8', shell: process.platform === 'win32', ...opts });
  const out = `${res.stdout ?? ''}${res.stderr ?? ''}`;
  if (res.status !== 0) {
    throw new Error(`${cmd} ${args.join(' ')} failed (exit ${res.status}):\n${out.slice(-6000)}`);
  }
  return out;
}
function freePort() {
  return new Promise((ok, fail) => {
    const s = createServer();
    s.unref();
    s.on('error', fail);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });
}
async function waitForHttp(url, ms = 60_000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      const r = await fetch(url);
      if (r.ok) return r.text();
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`server did not answer at ${url} within ${ms / 1000}s`);
}

async function main() {
  if (!existsSync(join(ROOT, 'dist', 'index.js'))) throw new Error('dist/ not found. Run `npm run build` first.');

  step('pack');
  scratch = mkdtempSync(join(tmpdir(), `tkx-consumer-${APP}-${REACT}-`));
  const packOut = sh('npm', ['pack', '--silent', '--pack-destination', scratch], { cwd: ROOT });
  const tarball = join(scratch, packOut.trim().split(/\s+/).pop());
  console.log(`  ✓ ${tarball}`);

  step('scaffold');
  const app = join(scratch, 'app');
  cpSync(join(TEMPLATES, APP), app, { recursive: true });
  cpSync(join(TEMPLATES, 'shared', 'SmokeApp.tsx'), join(app, APP === 'next' ? 'app' : 'src', 'SmokeApp.tsx'));
  const reactRange = REACT === 18 ? '^18.3.1' : '^19.0.0';
  const typesRange = REACT === 18 ? '^18.3.0' : '^19.0.0';
  const pkg = {
    name: `tekivex-consumer-smoke-${APP}-${REACT}`,
    private: true,
    type: 'module',
    dependencies: {
      'tekivex-ui': `file:${tarball}`,
      react: reactRange,
      'react-dom': reactRange,
      ...(APP === 'next' ? { next: '^16.0.0' } : {}),
    },
    devDependencies: {
      '@types/react': typesRange,
      '@types/react-dom': typesRange,
      typescript: '^5.9.0',
      ...(APP === 'vite' ? { vite: '^8.0.0', '@vitejs/plugin-react': '^5.0.0' } : { '@types/node': '^22.0.0' }),
    },
  };
  writeFileSync(join(app, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`);
  console.log(`  ✓ ${app}`);

  step('npm install');
  sh('npm', ['install', '--no-audit', '--no-fund', '--loglevel=error'], { cwd: app });
  const installed = JSON.parse(readFileSync(join(app, 'node_modules', 'react', 'package.json'), 'utf8')).version;
  if (Number(installed.split('.')[0]) !== REACT) throw new Error(`expected React ${REACT}, installed ${installed}`);
  if (existsSync(join(app, 'node_modules', 'tekivex-ui', 'node_modules', 'react'))) {
    throw new Error('tekivex-ui installed its own copy of react (duplicate React)');
  }
  console.log(`  ✓ react@${installed}, single copy`);

  if (APP === 'vite') {
    step('type-check against @types/react ' + REACT);
    sh('npx', ['tsc', '-p', '.'], { cwd: app });
    console.log('  ✓ tsc --strict passes');

    step('server render in Node (ESM + CJS)');
    process.stdout.write(sh('node', ['ssr-check.mjs'], { cwd: app }));
    process.stdout.write(sh('node', ['ssr-check.cjs'], { cwd: app }));

    step('vite build');
    sh('npx', ['vite', 'build', '--logLevel', 'error'], { cwd: app });
    console.log('  ✓ built');
  } else {
    step('next build');
    const out = sh('npx', ['next', 'build'], { cwd: app, env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' } });
    const hits = NEXT_FAIL_STRINGS.filter((s) => out.includes(s));
    if (hits.length) throw new Error(`next build output contains regression strings: ${hits.join(', ')}`);
    console.log('  ✓ built (with type checking)');
  }

  step('serve the production build');
  const port = await freePort();
  const cmd =
    APP === 'vite'
      ? ['vite', 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1']
      : ['next', 'start', '-p', String(port), '-H', '127.0.0.1'];
  server = spawn('npx', cmd, { cwd: app, stdio: 'ignore', env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' }, detached: process.platform !== 'win32' });
  const url = `http://127.0.0.1:${port}/`;
  const html = await waitForHttp(url);
  if (APP === 'next') {
    for (const text of ['Server-rendered heading', 'Clicked 0 times']) {
      if (!html.includes(text)) throw new Error(`server HTML is missing "${text}"`);
    }
    // Agent tools register in effects, which do not run on the server.
    if (html.includes('application/tekivex-agent-tools+json')) {
      throw new Error('server HTML already contains the agent-tool manifest');
    }
    console.log('  ✓ server HTML contains the server and client component markup');
  }
  console.log(`  ✓ ${url}`);

  step('drive it in Chromium');
  const { chromium } = createRequire(join(ROOT, 'package.json'))('playwright');
  // CHROMIUM_PATH: use a preinstalled browser when the repo's Playwright
  // version has none downloaded (CI runs `npx playwright install chromium`).
  const browser = await chromium.launch({
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
    // Exposes the browser's WebMCP API where this Chromium build has one.
    args: ['--enable-features=WebMCP'],
  });
  try {
    const page = await browser.newPage();
    const problems = [];
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    // Failed requests are checked by URL below; the browser's own
    // "Failed to load resource" console line carries no URL.
    page.on('console', (m) => {
      if (/^Failed to load resource/.test(m.text())) return;
      if (m.type() === 'error' || (m.type() === 'warning' && /hydrat|did not match|Warning:/i.test(m.text()))) {
        problems.push(`console.${m.type()}: ${m.text()}`);
      }
    });
    page.on('response', (r) => {
      if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) problems.push(`HTTP ${r.status()}: ${r.url()}`);
    });
    await page.goto(url);

    const counter = page.getByTestId('counter');
    await counter.getByText('Clicked 0 times').waitFor({ timeout: 15_000 });
    await counter.click();
    await counter.getByText('Clicked 1 times').waitFor();
    console.log('  ✓ button click updates state');

    await page.getByLabel('Your name').fill('Ada');
    await page.getByTestId('greeting').getByText('Hello, Ada').waitFor();
    console.log('  ✓ controlled input updates state');

    // tekivex-ui/webmcp after hydration: the tool is registered once, on
    // both in-page surfaces, and calling it updates React state. When the
    // browser has a WebMCP API (Chromium with --enable-features=WebMCP),
    // the call goes through the browser, as an agent's would.
    const agent = await page.evaluate(async () => {
      const snapshot = window.__tekivex_agent_tools__;
      const manifest = document.querySelector('script[type="application/tekivex-agent-tools+json"]');
      const names = (snapshot?.tools ?? []).map((t) => t.name);
      const out = { names, manifestHasTool: !!manifest?.textContent?.includes('smoke.greet'), via: 'none' };
      const mc = document.modelContext;
      if (mc?.getTools && mc?.executeTool) {
        const tool = (await mc.getTools()).find((t) => t.name === 'smoke.greet');
        out.via = 'document.modelContext';
        out.result = tool ? JSON.parse(await mc.executeTool(tool, { name: 'Agent' })) : 'not listed';
      }
      return out;
    });
    if (agent.names.filter((n) => n === 'smoke.greet').length !== 1) {
      throw new Error(`expected smoke.greet registered once, got [${agent.names.join(', ')}]`);
    }
    if (!agent.manifestHasTool) throw new Error('the DOM agent-tool manifest does not list smoke.greet');
    console.log('  ✓ webmcp tool registered once after hydration (snapshot + DOM manifest)');
    if (agent.via !== 'none') {
      if (agent.result?.ok !== true) throw new Error(`calling smoke.greet through ${agent.via} failed: ${JSON.stringify(agent.result)}`);
      await page.getByTestId('greeting').getByText('Hello, Agent').waitFor();
      console.log(`  ✓ webmcp tool called through ${agent.via} updates state`);
    } else {
      console.log('  - no browser WebMCP API in this Chromium build; browser call not checked');
    }

    await page.getByTestId('open-modal').click();
    const dialog = page.getByRole('dialog', { name: 'Smoke dialog' });
    await dialog.waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    console.log('  ✓ dialog opens and closes with Escape');

    if (problems.length) throw new Error(`browser reported problems:\n  ${problems.join('\n  ')}`);
    console.log('  ✓ no console errors, page errors or hydration warnings');
  } finally {
    await browser.close();
  }

  console.log(`\n✓ consumer smoke test passed: ${label}\n`);
}

function stopServer() {
  if (!server || server.exitCode !== null) return;
  try {
    if (process.platform === 'win32') server.kill();
    else process.kill(-server.pid, 'SIGTERM');
  } catch {
    /* already gone */
  }
}

main()
  .then(() => {
    stopServer();
    if (scratch && process.env.CONSUMER_SMOKE_KEEP !== '1') rmSync(scratch, { recursive: true, force: true });
    process.exit(0);
  })
  .catch((err) => {
    stopServer();
    console.error(`\n✗ consumer smoke test FAILED: ${label}\n${err.stack ?? err}`);
    if (scratch) console.error(`\nScratch dir kept for triage: ${scratch}`);
    process.exit(1);
  });
