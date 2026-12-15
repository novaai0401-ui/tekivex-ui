#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────────
// generate-sbom — a CycloneDX 1.5 SBOM that describes the package npm users
// actually install, not this repository's development tree.
//
//   node scripts/generate-sbom.mjs
//       Summary SBOM → landing/public/security/sbom.json (served at
//       /security/sbom.json). States the package, version, licence, runtime
//       dependencies (resolved from package-lock.json) and peer dependencies.
//       No hashes and no timestamp, so it only changes when those facts do;
//       tests/sbom.test.ts fails if it falls out of step with package.json.
//
//   node scripts/generate-sbom.mjs --pack | --tarball <tgz> | --registry <spec>
//       [--out <file>]
//       Tarball SBOM: the summary plus the tarball's SHA-512 / SHA-256 and npm
//       integrity, and every packed file with its SHA-256. CI makes one from
//       `npm pack`; the publish workflow makes one from the registry tarball
//       and attaches it to the GitHub release. Default --out: sbom.cdx.json.
//
// Check any of them with scripts/verify-sbom.mjs.
// ─────────────────────────────────────────────────────────────────────────────

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSbom, formatSbom, packageFacts } from './sbom-lib.mjs';
import { ROOT, loadSource, repoLock } from './sbom-source.mjs';

export const SUMMARY_FILE = join(ROOT, 'landing/public/security/sbom.json');

/** The summary SBOM for this checkout (pure apart from reading two files). */
export function summarySbom() {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  return buildSbom(packageFacts(pkg, repoLock()));
}

async function main() {
  const argv = process.argv.slice(2);
  const src = await loadSource(argv);
  if (!src) {
    mkdirSync(dirname(SUMMARY_FILE), { recursive: true });
    const sbom = summarySbom();
    writeFileSync(SUMMARY_FILE, formatSbom(sbom));
    console.log(`✓ Summary SBOM for ${sbom.metadata.component.name}@${sbom.metadata.component.version} → landing/public/security/sbom.json (${sbom.components.length} components)`);
    return;
  }
  const i = argv.indexOf('--out');
  const out = i < 0 ? 'sbom.cdx.json' : argv[i + 1];
  const timestamp = process.env.SOURCE_DATE_EPOCH
    ? new Date(Number(process.env.SOURCE_DATE_EPOCH) * 1000).toISOString()
    : new Date().toISOString();
  const sbom = buildSbom(src.facts, { tarball: src, timestamp });
  writeFileSync(out, formatSbom(sbom));
  const files = sbom.components.filter((c) => c.type === 'file').length;
  console.log(`✓ SBOM for ${src.facts.name}@${src.facts.version} (${src.label}) → ${out}: ${files} files, ${src.facts.runtime.length} runtime dependencies, ${src.facts.peers.length} peers`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => { console.error(`✗ ${err.message}`); process.exit(1); });
}
