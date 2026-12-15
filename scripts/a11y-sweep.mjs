#!/usr/bin/env node
// Re-measure the axe sweep of every demo page and regenerate the
// per-component accessibility report.
//
//   npm run a11y:sweep
//
// Runs tests/browser/a11y-sweep.spec.ts in Chromium in record mode (it writes
// each page's serious/critical violations instead of comparing them), then
// `scripts/a11y-report.mjs --sweep-dir` folds them into
// metrics/a11y-sweep.json and rewrites docs/component-a11y.md.
// Needs `npm run build` first. Set TKX_PW_CHROMIUM to use a local Chromium.

import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const dir = mkdtempSync(join(tmpdir(), 'tkx-a11y-sweep-'));
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
try {
  const pw = spawnSync(npx, [
    'playwright', 'test', '-c', 'playwright.browser.config.ts', 'tests/browser/a11y-sweep.spec.ts',
    '--project=chromium', '--trace', 'off', '--reporter=dot', '--retries=1',
  ], { stdio: 'inherit', env: { ...process.env, TKX_A11Y_SWEEP_OUT: dir }, shell: process.platform === 'win32' });
  if (pw.status !== 0) process.exit(pw.status ?? 1);
  const rep = spawnSync(process.execPath, ['scripts/a11y-report.mjs', '--sweep-dir', dir], { stdio: 'inherit' });
  process.exit(rep.status ?? 1);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
