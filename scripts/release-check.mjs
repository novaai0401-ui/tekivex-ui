#!/usr/bin/env node
/**
 * release-check.mjs — decide what .github/workflows/publish.yml must do for
 * the version in package.json.
 *
 * A release is a commit on master that sets a version npm doesn't have yet.
 * This script answers, for that version:
 *
 *   publish   true when npm has no such version yet
 *   release   true when the vX.Y.Z tag / GitHub release does not exist yet
 *   npm_tag   the dist-tag to publish under: `latest`, or `next` for a
 *             pre-release (5.1.0-rc.1) so it never becomes the default install
 *
 * and fails (exit 1) before anything is published when:
 *   - CHANGELOG.md has no `## [X.Y.Z]` section (the release notes come from it);
 *   - the version is lower than npm's `latest` and is not a pre-release, which
 *     would move `latest` backwards for every consumer;
 *   - npm cannot be reached (an unknown answer must not read as "unpublished").
 *
 * It also writes the CHANGELOG section to release-notes.md for the GitHub
 * release.
 *
 * Usage:
 *   node scripts/release-check.mjs            # print the decision
 *   GITHUB_OUTPUT=… node scripts/release-check.mjs   # as used in CI
 */

import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'));
const { name, version } = pkg;

function fail(message) {
  console.error(`✗ ${message}`);
  process.exit(1);
}

/** Major, minor, patch as numbers; pre-release ignored. */
function core(v) {
  return v.split('-')[0].split('.').map(Number);
}

function lowerThan(a, b) {
  const [x, y] = [core(a), core(b)];
  for (let i = 0; i < 3; i++) {
    if (x[i] !== y[i]) return x[i] < y[i];
  }
  return false;
}

/** `npm view` output, or null when the registry says the version doesn't exist. */
function npmView(spec, field) {
  try {
    return execFileSync('npm', ['view', spec, field, '--json'], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } catch (err) {
    const out = `${err.stdout ?? ''}${err.stderr ?? ''}`;
    if (out.includes('E404')) return null;
    fail(`npm view ${spec} failed, so whether it is published is unknown:\n${out}`);
  }
}

if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) {
  fail(`package.json version "${version}" is not X.Y.Z or X.Y.Z-pre`);
}
const prerelease = version.includes('-');
const tag = `v${version}`;

// Release notes: the block between `## [version]` and the next `## [` heading.
const changelog = readFileSync(resolve(ROOT, 'CHANGELOG.md'), 'utf8');
const escaped = version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const section = changelog.match(new RegExp(`^## \\[${escaped}\\][^\\n]*\\n([\\s\\S]*?)(?=^## \\[|(?![\\s\\S]))`, 'm'));
if (!section || !section[1].trim()) {
  fail(`CHANGELOG.md has no "## [${version}]" section. Add one before bumping the version.`);
}
writeFileSync(resolve(ROOT, 'release-notes.md'), `${section[1].trim()}\n`);

// npm: published already? And would this version move `latest` backwards?
// An empty answer (exit 0, no output) also means the version doesn't exist.
const published = Boolean(npmView(`${name}@${version}`, 'version'));
const latestRaw = npmView(name, 'dist-tags.latest');
const latest = latestRaw ? JSON.parse(latestRaw) : null;
if (!published && !prerelease && latest && lowerThan(version, latest)) {
  fail(`${version} is lower than npm's latest (${latest}). Publishing it would move "latest" backwards.`);
}

// Tag: a GitHub release creates it, so its absence means "no release yet".
let tagged = false;
try {
  tagged = execFileSync('git', ['ls-remote', '--tags', 'origin', `refs/tags/${tag}`], {
    cwd: ROOT,
    encoding: 'utf8',
  }).trim() !== '';
} catch (err) {
  fail(`git ls-remote failed, so whether ${tag} exists is unknown: ${err.message}`);
}

const outputs = {
  version,
  tag,
  publish: String(!published),
  release: String(!tagged),
  npm_tag: prerelease ? 'next' : 'latest',
  prerelease: String(prerelease),
};

console.log(`${name}@${version} (npm latest: ${latest ?? 'none'})`);
console.log(`  publish to npm:        ${published ? 'no, already published' : `yes, as "${outputs.npm_tag}"`}`);
console.log(`  create ${tag} release: ${tagged ? 'no, tag exists' : 'yes'}`);

if (process.env.GITHUB_OUTPUT) {
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    Object.entries(outputs).map(([k, v]) => `${k}=${v}\n`).join(''),
  );
}
