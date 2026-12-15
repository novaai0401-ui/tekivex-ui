// The published SBOM must describe the package npm users install. These tests
// need no build or network: the hosted summary is checked against
// package.json, and the tarball checks run on a tarball built here.
// CI also packs the real build and runs scripts/verify-sbom.mjs on it.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import {
  readTarball, packageFacts, buildSbom, verifySbom, formatSbom, registryTarballUrl,
  // @ts-expect-error -- plain ESM script without type declarations
} from '../scripts/sbom-lib.mjs';

const root = join(__dirname, '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'));
const hosted = readFileSync(join(root, 'landing/public/security/sbom.json'), 'utf8');

type Comp = { type: string; name: string; version?: string; scope?: string; hashes?: Array<{ alg: string; content: string }> };

// ── A minimal tar writer, so the reader is tested on real tar bytes ────────
function tarHeader(name: string, size: number, type = '0'): Buffer {
  const h = Buffer.alloc(512);
  h.write(name.slice(0, 100), 0);
  h.write('0000644\0', 100);
  h.write('0000000\0', 108);
  h.write('0000000\0', 116);
  h.write(`${size.toString(8).padStart(11, '0')}\0`, 124);
  h.write('00000000000\0', 136);
  h.write('        ', 148);
  h.write(type, 156);
  h.write('ustar\0', 257);
  h.write('00', 263);
  let sum = 0;
  for (const b of h) sum += b;
  h.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
  return h;
}
const pad = (b: Buffer) => Buffer.concat([b, Buffer.alloc((512 - (b.length % 512)) % 512)]);
function makeTgz(files: Record<string, string>, { longName }: { longName?: string } = {}): Buffer {
  const parts: Buffer[] = [];
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text);
    parts.push(tarHeader(`package/${name}`, data.length), pad(data));
  }
  if (longName) {
    const rec = (k: string, v: string) => { const body = ` ${k}=${v}\n`; let n = body.length; n += String(n + 1).length; return `${n}${body}`; };
    const pax = Buffer.from(rec('path', `package/${longName}`));
    const data = Buffer.from('long');
    parts.push(tarHeader('PaxHeader/x', pax.length, 'x'), pad(pax), tarHeader('package/truncated', data.length), pad(data));
  }
  parts.push(tarHeader('package/dir/', 0, '5'));
  parts.push(Buffer.alloc(1024));
  return gzipSync(Buffer.concat(parts));
}

const testPkg = {
  name: 'tekivex-ui', version: '9.9.9', license: 'MIT', description: 'test',
  peerDependencies: { react: '>=18.0.0', three: '>=0.160.0' },
  peerDependenciesMeta: { three: { optional: true } },
  devDependencies: { vitest: '^3.0.0' },
};
const files = { 'package.json': JSON.stringify(testPkg), 'dist/index.js': 'export const a = 1;\n', 'README.md': '# hi\n' };
const tgz = makeTgz(files);
const tarball = { tgz, files: readTarball(tgz) };
const facts = packageFacts(testPkg);
const sbom = () => JSON.parse(JSON.stringify(buildSbom(facts, { tarball, timestamp: '2026-01-01T00:00:00.000Z' })));
const sri = `sha512-${createHash('sha512').update(tgz).digest('base64')}`;

describe('hosted SBOM (landing/public/security/sbom.json)', () => {
  it('is exactly what `npm run sbom:generate` writes for this package.json', () => {
    expect(hosted).toBe(formatSbom(buildSbom(packageFacts(pkg, lock))));
  });

  it('passes the verifier against package.json', () => {
    expect(verifySbom(JSON.parse(hosted), {
      facts: packageFacts(pkg, lock), devDependencies: Object.keys(pkg.devDependencies ?? {}),
    })).toEqual([]);
  });

  it('lists no devDependencies, only peers, matching the zero-runtime-dependency claim', () => {
    const doc = JSON.parse(hosted);
    const names = doc.components.map((c: Comp) => c.name);
    for (const dev of Object.keys(pkg.devDependencies ?? {})) {
      if (!(dev in (pkg.peerDependencies ?? {}))) expect(names).not.toContain(dev);
    }
    expect(Object.keys(pkg.dependencies ?? {})).toEqual([]);
    expect(names.sort()).toEqual(Object.keys(pkg.peerDependencies).sort());
    expect(doc.metadata.component.version).toBe(pkg.version);
  });
});

describe('readTarball', () => {
  it('reads files, strips "package/", skips directories and follows PAX long names', () => {
    const long = `dist/${'x'.repeat(120)}.js`;
    const out = readTarball(makeTgz(files, { longName: long }));
    expect(out.map((f: { path: string }) => f.path)).toEqual(['README.md', 'dist/index.js', long, 'package.json'].sort());
    expect(out.find((f: { path: string }) => f.path === 'dist/index.js').data.toString()).toBe(files['dist/index.js']);
  });
});

describe('tarball SBOM', () => {
  it('records tarball hashes, npm integrity and every file', () => {
    const doc = sbom();
    const rootC = doc.metadata.component;
    expect(rootC.hashes.find((h: { alg: string }) => h.alg === 'SHA-512').content).toBe(createHash('sha512').update(tgz).digest('hex'));
    expect(rootC.properties).toContainEqual({ name: 'npm:integrity', value: sri });
    expect(rootC.externalReferences).toContainEqual({ type: 'distribution', url: registryTarballUrl('tekivex-ui', '9.9.9') });
    expect(doc.components.filter((c: Comp) => c.type === 'file').map((c: Comp) => c.name)).toEqual(Object.keys(files).sort());
  });

  it('is stable: the same tarball gives the same serial number', () => {
    expect(sbom().serialNumber).toBe(sbom().serialNumber);
    expect(sbom().serialNumber).toMatch(/^urn:uuid:[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('verifies against its own tarball and the registry integrity', () => {
    expect(verifySbom(sbom(), { facts, tarball, devDependencies: ['vitest'], integrity: sri })).toEqual([]);
  });

  const fails = (doc: unknown, extra: object = {}) =>
    verifySbom(doc, { facts, tarball, devDependencies: ['vitest'], ...extra }).join('\n');

  it('fails when a file changed, was added or is missing', () => {
    const changed = makeTgz({ ...files, 'dist/index.js': 'export const a = 2;\n' });
    expect(fails(sbom(), { tarball: { tgz: changed, files: readTarball(changed) } })).toMatch(/dist\/index\.js: SHA-256 differs/);
    const added = makeTgz({ ...files, 'dist/extra.js': '' });
    expect(fails(sbom(), { tarball: { tgz: added, files: readTarball(added) } })).toMatch(/dist\/extra\.js is in the package but not in the SBOM/);
    const doc = sbom();
    doc.components.push({ type: 'file', name: 'ghost.js', hashes: [{ alg: 'SHA-256', content: '00' }] });
    expect(fails(doc)).toMatch(/ghost\.js is in the SBOM but not in the package/);
  });

  it('fails on a different tarball or registry integrity', () => {
    const other = makeTgz({ ...files, 'README.md': '# changed\n' });
    expect(fails(sbom(), { tarball: { tgz: other, files: readTarball(other) } })).toMatch(/tarball SHA-512 does not match/);
    expect(fails(sbom(), { integrity: 'sha512-AAAA' })).toMatch(/registry reports integrity/);
  });

  it('fails on the wrong name, version or licence', () => {
    const doc = sbom();
    doc.metadata.component.version = '9.9.8';
    doc.metadata.component.licenses = [{ license: { id: 'Apache-2.0' } }];
    const out = fails(doc);
    expect(out).toMatch(/names version "9\.9\.8"/);
    expect(out).toMatch(/licence is \["Apache-2\.0"\]/);
  });

  it('fails when it lists a devDependency or other package the tarball does not install', () => {
    const doc = sbom();
    doc.components.push({ type: 'library', name: 'vitest', version: '3.2.0', scope: 'required' });
    const out = fails(doc);
    expect(out).toMatch(/lists vitest@3\.2\.0 as a dependency, but the package does not install it/);
    expect(out).toMatch(/lists vitest, a devDependency/);
  });

  it('fails when peers differ from package.json', () => {
    const doc = sbom();
    const three = doc.components.find((c: Comp) => c.name === 'three');
    three.scope = 'required';
    expect(fails(doc)).toMatch(/peer "three >=0\.160\.0 optional" from package\.json is missing/);
  });

  it('refuses to verify a tarball SBOM without the tarball', () => {
    expect(verifySbom(sbom(), { facts }).join('\n')).toMatch(/verify it against one/);
  });

  it('refuses an SBOM from the old generator (no scope property)', () => {
    const doc = sbom();
    doc.metadata.component.properties = [];
    expect(fails(doc)).toMatch(/no tekivex:sbom-scope property/);
  });
});

describe('packageFacts', () => {
  it('resolves runtime dependencies, nested ones included, from the lockfile', () => {
    const p = { name: 'x', version: '1.0.0', license: 'MIT', dependencies: { a: '^1.0.0' } };
    const l = { packages: {
      'node_modules/a': { version: '1.2.0', license: 'MIT', integrity: 'sha512-a', dependencies: { b: '^2.0.0' } },
      'node_modules/a/node_modules/b': { version: '2.1.0', license: 'ISC' },
      'node_modules/b': { version: '3.0.0' },
    } };
    const f = packageFacts(p, l);
    expect(f.runtime.map(([k]: [string]) => k)).toEqual(['a@1.2.0', 'b@2.1.0']);
    const doc = buildSbom(f);
    expect(doc.dependencies).toEqual([
      { ref: 'pkg:npm/x@1.0.0', dependsOn: ['pkg:npm/a@1.2.0'] },
      { ref: 'pkg:npm/a@1.2.0', dependsOn: ['pkg:npm/b@2.1.0'] },
      { ref: 'pkg:npm/b@2.1.0', dependsOn: [] },
    ]);
    expect(verifySbom(doc, { facts: f })).toEqual([]);
  });
});
