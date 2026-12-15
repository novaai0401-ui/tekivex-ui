// Where an SBOM's facts come from: a tarball on disk, a fresh `npm pack` of
// this checkout, or the tarball the npm registry serves for a version.
// Shared by scripts/generate-sbom.mjs and scripts/verify-sbom.mjs.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { readTarball, packageFacts } from './sbom-lib.mjs';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const NPM = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The repo's lockfile, used to resolve runtime dependency versions. */
export function repoLock() {
  const file = join(ROOT, 'package-lock.json');
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined;
}

function npmPack(args) {
  const dir = mkdtempSync(join(tmpdir(), 'tkx-sbom-'));
  try {
    const out = execFileSync(NPM, ['pack', ...args, '--json', '--pack-destination', dir], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'],
    });
    const [info] = JSON.parse(out);
    return readFileSync(join(dir, info.filename));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Parse CLI flags into a source:
 *   --tarball <file>     a .tgz on disk
 *   --pack               `npm pack --ignore-scripts` of this checkout (build first)
 *   --registry <spec>    `npm pack <spec>` from the registry, e.g. tekivex-ui@5.0.0;
 *                        retried for a few minutes while a new version propagates
 * Returns { label, tgz, files, facts, pkg, integrity? } or undefined (no flag).
 */
export async function loadSource(argv) {
  const flag = (name) => { const i = argv.indexOf(name); return i < 0 ? undefined : argv[i + 1]; };
  let tgz, label, integrity;
  if (flag('--tarball')) {
    label = flag('--tarball');
    tgz = readFileSync(label);
  } else if (argv.includes('--pack')) {
    label = 'npm pack of this checkout';
    tgz = npmPack(['--ignore-scripts']);
  } else if (flag('--registry')) {
    const spec = flag('--registry');
    label = `${spec} from the npm registry`;
    const tries = Number(process.env.SBOM_REGISTRY_TRIES ?? 10);
    for (let i = 1; ; i++) {
      try {
        tgz = npmPack([spec]);
        integrity = execFileSync(NPM, ['view', spec, 'dist.integrity'], { cwd: ROOT, encoding: 'utf8' }).trim();
        break;
      } catch (err) {
        if (i >= tries) throw new Error(`could not fetch ${spec} from the registry after ${tries} tries: ${err.message}`);
        console.warn(`… ${spec} not available yet (try ${i}/${tries}); waiting 30 s`);
        await sleep(30_000);
      }
    }
  } else {
    return undefined;
  }
  const files = readTarball(tgz);
  const pkgFile = files.find((f) => f.path === 'package.json');
  if (!pkgFile) throw new Error(`${label}: no package.json in the tarball`);
  const pkg = JSON.parse(pkgFile.data.toString('utf8'));
  const lock = repoLock();
  // Only trust the repo lockfile for the package it was written for.
  const facts = packageFacts(pkg, lock?.name === pkg.name ? lock : undefined);
  return { label, tgz, files, facts, pkg, integrity };
}
