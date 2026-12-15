// Pure helpers for scripts/generate-sbom.mjs and scripts/verify-sbom.mjs:
// read an npm tarball, describe it as a CycloneDX 1.5 SBOM, and check an SBOM
// against a tarball. No I/O here beyond what callers pass in, so tests can use
// them without a build, the network or npm.

import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';

export const SPEC_VERSION = '1.5';
export const TOOL = { vendor: 'TekiVex', name: 'scripts/generate-sbom.mjs', version: '2.0.0' };

const sha = (alg, buf) => createHash(alg).update(buf).digest('hex');

/**
 * Read a .tgz (as npm writes it) into [{ path, data }], paths relative to the
 * package root (npm's leading "package/" removed). Handles ustar prefixes and
 * PAX long names; skips directories and links.
 */
export function readTarball(tgz) {
  const tar = gunzipSync(tgz);
  const files = [];
  let pax = {};
  for (let off = 0; off + 512 <= tar.length;) {
    const header = tar.subarray(off, off + 512);
    if (header.every((b) => b === 0)) break;
    const str = (start, len) => header.subarray(start, start + len).toString('utf8').replace(/\0.*$/s, '');
    const size = parseInt(str(124, 12).trim() || '0', 8);
    const type = String.fromCharCode(header[156] || 48);
    const prefix = str(345, 155);
    let name = prefix ? `${prefix}/${str(0, 100)}` : str(0, 100);
    const body = tar.subarray(off + 512, off + 512 + size);
    off += 512 + Math.ceil(size / 512) * 512;

    if (type === 'x') {
      // PAX extended header: "<len> key=value\n" records for the next entry.
      pax = {};
      for (const rec of body.toString('utf8').split('\n')) {
        const m = /^\d+ ([^=]+)=(.*)$/s.exec(rec);
        if (m) pax[m[1]] = m[2];
      }
      continue;
    }
    if (type === 'g') continue;
    if (pax.path) name = pax.path;
    pax = {};
    if (type !== '0' && type !== '\0' && type !== '7') continue;
    files.push({ path: name.replace(/^[^/]+\//, ''), data: Buffer.from(body) });
  }
  return files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

/** The facts an SBOM states, from a package.json and (optionally) a lockfile. */
export function packageFacts(pkg, lock) {
  const runtime = { ...(pkg.optionalDependencies ?? {}), ...(pkg.dependencies ?? {}) };
  const resolved = new Map(); // name@version → component
  // npm lockfile v2/v3: node_modules/<name> nearest to the dependent's dir.
  const lookup = (name, from) => {
    for (let dir = from; ;) {
      const key = `${dir ? `${dir}/` : ''}node_modules/${name}`;
      if (lock?.packages?.[key]) return [key, lock.packages[key]];
      if (!dir) return [undefined, undefined];
      const i = dir.lastIndexOf('/node_modules/');
      dir = i < 0 ? '' : dir.slice(0, i);
    }
  };
  const visit = (name, from) => {
    const [dir, entry] = lookup(name, from);
    const version = entry?.version ?? runtime[name];
    const key = `${name}@${version}`;
    if (resolved.has(key)) return key;
    resolved.set(key, {
      name, version, exact: Boolean(entry?.version), integrity: entry?.integrity, license: entry?.license,
      dependsOn: [],
    });
    if (entry) {
      const deps = { ...(entry.optionalDependencies ?? {}), ...(entry.dependencies ?? {}) };
      resolved.get(key).dependsOn = Object.keys(deps).sort().map((d) => visit(d, dir));
    }
    return key;
  };
  const direct = Object.keys(runtime).sort().map((n) => visit(n, ''));
  const peerMeta = pkg.peerDependenciesMeta ?? {};
  const peers = Object.entries(pkg.peerDependencies ?? {}).sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([name, range]) => ({ name, range, optional: Boolean(peerMeta[name]?.optional) }));
  return { name: pkg.name, version: pkg.version, description: pkg.description, license: pkg.license,
    homepage: pkg.homepage, repository: pkg.repository?.url ?? pkg.repository, bugs: pkg.bugs?.url,
    direct, runtime: [...resolved.entries()].sort(([a], [b]) => (a < b ? -1 : 1)), peers };
}

const purl = (name, version) => `pkg:npm/${name.startsWith('@') ? `%40${name.slice(1)}` : name}${version ? `@${version}` : ''}`;
export const registryTarballUrl = (name, version) =>
  `https://registry.npmjs.org/${name}/-/${name.replace(/^@[^/]+\//, '')}-${version}.tgz`;

/** Deterministic urn:uuid from a seed, so the same package gives the same serial number. */
function serialFrom(seed) {
  const h = sha('sha256', seed);
  return `urn:uuid:${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${((parseInt(h[16], 16) & 3) | 8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/**
 * Build the SBOM.
 *   facts     packageFacts(...)
 *   tarball   optional { tgz: Buffer, files: readTarball(tgz) }: adds the
 *             tarball hashes and one "file" component per packed file.
 *   timestamp optional ISO string (left out when not given, so a summary
 *             SBOM is byte-stable).
 */
export function buildSbom(facts, { tarball, timestamp } = {}) {
  const rootRef = purl(facts.name, facts.version);
  const rootHashes = tarball ? [
    { alg: 'SHA-512', content: sha('sha512', tarball.tgz) },
    { alg: 'SHA-256', content: sha('sha256', tarball.tgz) },
  ] : undefined;
  const components = [];
  for (const [key, c] of facts.runtime) {
    components.push({
      type: 'library', 'bom-ref': purl(c.name, c.exact ? c.version : undefined) + (c.exact ? '' : `#${key}`),
      name: c.name, version: c.version, scope: 'required',
      ...(c.exact ? { purl: purl(c.name, c.version) } : {}),
      ...(c.license ? { licenses: [{ license: { id: c.license } }] } : {}),
      ...(c.integrity ? { properties: [{ name: 'npm:integrity', value: c.integrity }] } : {}),
    });
  }
  for (const p of facts.peers) {
    components.push({
      type: 'library', 'bom-ref': `${purl(p.name)}#peer`, name: p.name, version: p.range,
      scope: p.optional ? 'optional' : 'required', purl: purl(p.name),
      description: `Peer dependency, installed by the host app${p.optional ? ' when used (optional)' : ''}; not shipped in the package.`,
      properties: [{ name: 'tekivex:dependency-kind', value: 'peer' }, { name: 'npm:range', value: p.range }],
    });
  }
  if (tarball) {
    for (const f of tarball.files) {
      components.push({
        type: 'file', 'bom-ref': `file:${f.path}`, name: f.path,
        hashes: [{ alg: 'SHA-256', content: sha('sha256', f.data) }],
      });
    }
  }
  const refOf = (key) => components.find((c) => c.type === 'library' && `${c.name}@${c.version}` === key)?.['bom-ref'];
  return {
    bomFormat: 'CycloneDX',
    specVersion: SPEC_VERSION,
    serialNumber: serialFrom(rootHashes ? rootHashes[0].content : `${facts.name}@${facts.version}`),
    version: 1,
    metadata: {
      ...(timestamp ? { timestamp } : {}),
      tools: { components: [{ type: 'application', author: TOOL.vendor, name: TOOL.name, version: TOOL.version }] },
      component: {
        type: 'library', 'bom-ref': rootRef, name: facts.name, version: facts.version,
        ...(facts.description ? { description: facts.description } : {}),
        licenses: [{ license: { id: facts.license } }],
        purl: rootRef,
        ...(rootHashes ? { hashes: rootHashes } : {}),
        externalReferences: [
          { type: 'distribution', url: registryTarballUrl(facts.name, facts.version) },
          facts.homepage && { type: 'website', url: facts.homepage },
          facts.repository && { type: 'vcs', url: String(facts.repository).replace(/^git\+/, '') },
          facts.bugs && { type: 'issue-tracker', url: facts.bugs },
        ].filter(Boolean),
        properties: [
          { name: 'tekivex:sbom-scope', value: tarball ? 'tarball' : 'summary' },
          ...(tarball ? [
            { name: 'npm:integrity', value: `sha512-${Buffer.from(rootHashes[0].content, 'hex').toString('base64')}` },
            { name: 'npm:file-count', value: String(tarball.files.length) },
          ] : []),
          { name: 'tekivex:runtime-dependency-count', value: String(facts.runtime.length) },
        ],
      },
    },
    components,
    dependencies: [
      { ref: rootRef, dependsOn: facts.direct.map(refOf) },
      ...facts.runtime.map(([key, c]) => ({ ref: refOf(key), dependsOn: c.dependsOn.map(refOf) })),
    ],
  };
}

/** Stable JSON: two-space indent and a trailing newline. */
export const formatSbom = (sbom) => `${JSON.stringify(sbom, null, 2)}\n`;

/**
 * Check an SBOM against the package it claims to describe. Returns a list of
 * problems (empty = it matches).
 *   facts     packageFacts() of the package.json inside the tarball (and lock)
 *   tarball   optional { tgz, files }; required for a "tarball" scope SBOM
 *   devDependencies  names that must never appear as components
 *   integrity optional npm dist.integrity reported by the registry
 */
export function verifySbom(sbom, { facts, tarball, devDependencies = [], integrity } = {}) {
  const errs = [];
  const prop = (obj, name) => obj?.properties?.find((p) => p.name === name)?.value;
  if (sbom?.bomFormat !== 'CycloneDX') errs.push(`bomFormat is ${JSON.stringify(sbom?.bomFormat)}, expected "CycloneDX"`);
  if (sbom?.specVersion !== SPEC_VERSION) errs.push(`specVersion is ${JSON.stringify(sbom?.specVersion)}, expected "${SPEC_VERSION}"`);
  const root = sbom?.metadata?.component ?? {};
  if (root.name !== facts.name) errs.push(`names package ${JSON.stringify(root.name)}, the package is ${JSON.stringify(facts.name)}`);
  if (root.version !== facts.version) errs.push(`names version ${JSON.stringify(root.version)}, the package is ${JSON.stringify(facts.version)}`);
  const lic = root.licenses?.map((l) => l.license?.id ?? l.expression);
  if (lic?.length !== 1 || lic[0] !== facts.license) errs.push(`licence is ${JSON.stringify(lic)}, the package says ${JSON.stringify(facts.license)}`);
  if (root.purl !== purl(facts.name, facts.version)) errs.push(`purl is ${JSON.stringify(root.purl)}, expected ${purl(facts.name, facts.version)}`);

  const comps = sbom?.components ?? [];
  const libs = comps.filter((c) => c.type === 'library');
  const peers = libs.filter((c) => prop(c, 'tekivex:dependency-kind') === 'peer');
  const runtime = libs.filter((c) => prop(c, 'tekivex:dependency-kind') !== 'peer');

  // Runtime dependencies: exactly what the package installs, nothing else.
  const want = new Set(facts.runtime.map(([k]) => k));
  const have = new Set(runtime.map((c) => `${c.name}@${c.version}`));
  for (const k of have) if (!want.has(k)) errs.push(`lists ${k} as a dependency, but the package does not install it`);
  for (const k of want) if (!have.has(k)) errs.push(`does not list ${k}, which the package installs`);
  const dev = new Set(devDependencies);
  for (const c of runtime) if (dev.has(c.name) && !facts.runtime.some(([, r]) => r.name === c.name)) errs.push(`lists ${c.name}, a devDependency that is not shipped`);

  // Peers: same names, ranges and optional flags as package.json.
  const peerKey = (n, r, o) => `${n} ${r} ${o ? 'optional' : 'required'}`;
  const wantPeers = new Set(facts.peers.map((p) => peerKey(p.name, p.range, p.optional)));
  const havePeers = new Set(peers.map((c) => peerKey(c.name, prop(c, 'npm:range') ?? c.version, c.scope === 'optional')));
  for (const k of havePeers) if (!wantPeers.has(k)) errs.push(`peer "${k}" is not in package.json peerDependencies`);
  for (const k of wantPeers) if (!havePeers.has(k)) errs.push(`peer "${k}" from package.json is missing`);

  const scope = prop(root, 'tekivex:sbom-scope');
  if (scope === 'tarball') {
    if (!tarball) {
      errs.push('this SBOM describes a tarball; verify it against one (--tarball or --registry)');
    } else {
      const h = (alg) => root.hashes?.find((x) => x.alg === alg)?.content;
      if (h('SHA-512') !== sha('sha512', tarball.tgz)) errs.push('tarball SHA-512 does not match');
      if (h('SHA-256') !== sha('sha256', tarball.tgz)) errs.push('tarball SHA-256 does not match');
      const sri = `sha512-${Buffer.from(sha('sha512', tarball.tgz), 'hex').toString('base64')}`;
      if (prop(root, 'npm:integrity') !== sri) errs.push('npm:integrity does not match the tarball');
      if (integrity && integrity !== sri) errs.push(`the registry reports integrity ${integrity}, the tarball is ${sri}`);
      const files = new Map(comps.filter((c) => c.type === 'file').map((c) => [c.name, c.hashes?.find((x) => x.alg === 'SHA-256')?.content]));
      const actual = new Map(tarball.files.map((f) => [f.path, sha('sha256', f.data)]));
      for (const [p, d] of actual) {
        if (!files.has(p)) errs.push(`file ${p} is in the package but not in the SBOM`);
        else if (files.get(p) !== d) errs.push(`file ${p}: SHA-256 differs from the package`);
      }
      for (const p of files.keys()) if (!actual.has(p)) errs.push(`file ${p} is in the SBOM but not in the package`);
      if (prop(root, 'npm:file-count') !== String(actual.size)) errs.push(`npm:file-count is ${prop(root, 'npm:file-count')}, the package has ${actual.size} files`);
    }
  } else if (scope === 'summary') {
    if (comps.some((c) => c.type === 'file') || root.hashes) errs.push('a summary SBOM must not carry file hashes');
  } else {
    errs.push(`metadata.component has no tekivex:sbom-scope property (got ${JSON.stringify(scope)}); regenerate it with npm run sbom:generate`);
  }
  if (prop(root, 'tekivex:runtime-dependency-count') !== String(facts.runtime.length)) {
    errs.push(`tekivex:runtime-dependency-count is ${prop(root, 'tekivex:runtime-dependency-count')}, the package installs ${facts.runtime.length}`);
  }
  return errs;
}
