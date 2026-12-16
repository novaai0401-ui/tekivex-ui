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
 *   release_sha  the release commit: the first commit on this branch's
 *             first-parent history (master's merges) that has this version.
 *             The vX.Y.Z tag points at it, whichever later commit the run
 *             started from.
 *
 * and fails (exit 1) before anything is published when:
 *   - CHANGELOG.md has no `## [X.Y.Z]` section (the release notes come from it);
 *   - the version is lower than npm's `latest` and is not a pre-release, which
 *     would move `latest` backwards for every consumer;
 *   - npm cannot be reached (an unknown answer must not read as "unpublished");
 *   - the version is unpublished, the run started from a commit after the
 *     release commit, and the two differ in a file that can reach the package.
 *     npm's provenance names the commit the run started from, so publishing
 *     from it is only allowed when it builds the same package as the release
 *     commit. Otherwise re-run the release commit's own publish run.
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

// ── Release commit ──────────────────────────────────────────────────────────
// Walk first parents back from HEAD while package.json keeps this version;
// the last commit reached is the one that set it (on master: the release
// PR's merge). Needs the history, so the workflow checks out with
// fetch-depth: 0.
function git(...args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function versionAt(sha) {
  try {
    return JSON.parse(git('show', `${sha}:package.json`)).version;
  } catch {
    return null; // no package.json there
  }
}

const head = git('rev-parse', 'HEAD');
const firstParents = git('rev-list', '--first-parent', '--max-count=2000', 'HEAD').split('\n');
let releaseSha = head;
let reachedVersionChange = false;
for (const sha of firstParents) {
  if (versionAt(sha) !== version) {
    reachedVersionChange = true;
    break;
  }
  releaseSha = sha;
}
if (!reachedVersionChange) {
  const shallow = git('rev-parse', '--is-shallow-repository') === 'true';
  // The root commit can legitimately be the release commit; anything else
  // means the history was cut short.
  if (shallow || firstParents.length === 2000) {
    fail(`could not find the commit that set version ${version}: the history ends before it. Check out with fetch-depth: 0.`);
  }
}

// Paths that never reach the npm package (package.json "files" is dist,
// README.md, LICENSE and bin; dist is built from src, index.ts, scripts,
// package.json, the lockfile and tsconfig.json). A path not listed here
// counts as able to change the package, so a new directory errs on the side
// of refusing.
const NOT_IN_PACKAGE = [
  /^\.github\//, /^docs\//, /^docs-site\//, /^landing\//, /^examples\//, /^demo\//,
  /^roadmap\//, /^metrics\//, /^tests\//,
  /^(?!README\.md$)[^/]+\.md$/, // root Markdown other than README.md (CHANGELOG, SECURITY, …)
  /^playwright[^/]*\.config\.ts$/, /^vitest\.config\.ts$/, /^eslint\.config\.js$/,
  /^tsconfig\.tests\.json$/, /^bundle-budgets\.json$/, /^render\.yaml$/,
];
let packageInputsChanged = [];
if (releaseSha !== head) {
  packageInputsChanged = git('diff', '--name-only', releaseSha, head)
    .split('\n')
    .filter((f) => f && !NOT_IN_PACKAGE.some((re) => re.test(f)));
}
const short = (sha) => sha.slice(0, 7);
if (!published && releaseSha !== head) {
  if (packageInputsChanged.length) {
    fail(
      `${version} was set at ${short(releaseSha)} and is not on npm yet, but this run is for ${short(head)}, ` +
        `which changes files that can reach the package:\n  ${packageInputsChanged.slice(0, 20).join('\n  ')}\n` +
        `Publishing from here would ship different code under the ${tag} tag. Re-run the publish run of ` +
        `${short(releaseSha)} (Actions → publish → that commit's run → Re-run jobs), or release the new code as a new version.`,
    );
  }
  appendFileSync(
    resolve(ROOT, 'release-notes.md'),
    `\n---\nBuilt and published from ${head}, a later commit than the release commit ${releaseSha} with the same package inputs; npm's provenance names ${short(head)}.\n`,
  );
}

const outputs = {
  version,
  tag,
  release_sha: releaseSha,
  publish: String(!published),
  release: String(!tagged),
  npm_tag: prerelease ? 'next' : 'latest',
  prerelease: String(prerelease),
};

console.log(`${name}@${version} (npm latest: ${latest ?? 'none'})`);
console.log(`  publish to npm:        ${published ? 'no, already published' : `yes, as "${outputs.npm_tag}"`}`);
console.log(`  create ${tag} release: ${tagged ? 'no, tag exists' : `yes, at ${short(releaseSha)}`}`);
if (releaseSha !== head) {
  console.log(`  release commit:        ${short(releaseSha)} (this run is for ${short(head)}; package inputs ${packageInputsChanged.length ? 'changed since' : 'unchanged'})`);
}

if (process.env.GITHUB_OUTPUT) {
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    Object.entries(outputs).map(([k, v]) => `${k}=${v}\n`).join(''),
  );
}
