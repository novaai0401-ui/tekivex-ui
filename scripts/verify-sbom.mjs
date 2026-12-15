#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// verify-sbom — check that an SBOM describes the package it names.
//
//   node scripts/verify-sbom.mjs [sbom.json] [--pack | --tarball <tgz> | --registry <spec>]
//
// With no source, checks a summary SBOM (default: the published
// landing/public/security/sbom.json) against this checkout's package.json.
// With a source, also checks a tarball SBOM's hashes and file list against
// that tarball, and with --registry, against the integrity npm reports.
//
// It fails when the SBOM names another package, version or licence; lists a
// dependency the package does not install (a devDependency, say) or misses
// one it does; differs from package.json on peer dependencies; or, for a
// tarball SBOM, has a hash, file or file count that differs from the tarball.
//
// Anyone can check a release:
//   node scripts/verify-sbom.mjs sbom.cdx.json --registry tekivex-ui@<version>
// ─────────────────────────────────────────────────────────────────────────────

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifySbom, packageFacts } from './sbom-lib.mjs';
import { ROOT, loadSource, repoLock } from './sbom-source.mjs';
import { SUMMARY_FILE } from './generate-sbom.mjs';

async function main() {
  const argv = process.argv.slice(2);
  const valueFlags = new Set(['--tarball', '--registry']);
  const file = argv.find((a, i) => !a.startsWith('--') && !valueFlags.has(argv[i - 1])) ?? SUMMARY_FILE;
  const sbom = JSON.parse(readFileSync(file, 'utf8'));
  const repoPkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  const src = await loadSource(argv);
  const facts = src?.facts ?? packageFacts(repoPkg, repoLock());
  const devDependencies = Object.keys((src?.pkg ?? repoPkg).devDependencies ?? repoPkg.devDependencies ?? {});
  const errors = verifySbom(sbom, { facts, tarball: src, devDependencies, integrity: src?.integrity });
  const what = `${file.replace(`${ROOT}/`, '')} against ${src?.label ?? 'package.json'}`;
  if (errors.length) {
    console.error(`✗ ${what}:\n${errors.map((e) => `  - ${e}`).join('\n')}`);
    process.exit(1);
  }
  const files = sbom.components.filter((c) => c.type === 'file').length;
  console.log(`✓ ${what}: ${facts.name}@${facts.version}, ${facts.runtime.length} runtime dependencies, ${facts.peers.length} peers${files ? `, ${files} files and tarball hashes match` : ''}.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => { console.error(`✗ ${err.message}`); process.exit(1); });
}
