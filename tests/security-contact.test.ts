// The advertised security contact channels must be real: SECURITY.md,
// security.txt and the package metadata point at the repository that takes
// private vulnerability reports, no "PGP key: [link when live]" placeholder
// survives, and scripts/verify-pgp-key.mjs (npm run verify:pgp) keeps any
// published PGP key, its fingerprint and security.txt's Encryption: line in
// agreement.
import { describe, it, expect, afterAll } from 'vitest';
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import {
  verify,
  checkKey,
  parseColons,
  gpgShowKeys,
  fingerprintFromSecurityMd,
  contactEmail,
  KEY_URL,
  PATHS,
  // @ts-expect-error -- plain ESM script without type declarations
} from '../scripts/verify-pgp-key.mjs';

const root = join(__dirname, '..');
const readRepo = (p: string): string | null => {
  const abs = join(root, p);
  return existsSync(abs) ? readFileSync(abs, 'utf8') : null;
};

const REPO = 'https://github.com/novaai0401-ui/tekivex-ui';
const ADVISORY_FORM = `${REPO}/security/advisories/new`;

describe('security contact channels', () => {
  const md = readRepo('SECURITY.md')!;
  const txt = readRepo(PATHS.securityTxt)!;

  it('SECURITY.md and security.txt both offer the private advisory form on the report repo', () => {
    expect(md).toContain(ADVISORY_FORM);
    expect(txt).toMatch(new RegExp(`^Contact: ${ADVISORY_FORM.replace(/[/.]/g, '\\$&')}$`, 'm'));
  });

  it('security.txt keeps the mailto contact first (RFC 9116 order of preference) and a Policy on the default branch', () => {
    expect(txt.split('\n')[0]).toMatch(/^Contact: mailto:\S+@\S+$/);
    expect(txt).toMatch(
      new RegExp(`^Policy: ${REPO.replace(/[/.]/g, '\\$&')}/blob/master/SECURITY\\.md$`, 'm'),
    );
  });

  it('no disclosure channel points at the old 007krcs repository', () => {
    for (const p of [
      'SECURITY.md',
      PATHS.securityTxt,
      '.github/ISSUE_TEMPLATE/config.yml',
      'landing/src/pages/Contact.tsx',
    ]) {
      const text = readRepo(p)!;
      expect(text, p).not.toMatch(
        /github\.com\/007krcs\/tekivex-ui\/(security|blob\/\w+\/SECURITY)/,
      );
    }
  });

  it('package.json repository and bugs point at the report repository', () => {
    const pkg = JSON.parse(readRepo('package.json')!);
    expect(pkg.repository.url).toBe(`git+${REPO}.git`);
    expect(pkg.bugs.url).toBe(`${REPO}/issues`);
  });

  it('no PGP placeholder is left in any disclosure text', () => {
    for (const p of [
      'SECURITY.md',
      'landing/src/pages/Contact.tsx',
      'docs/SECURITY-THREAT-MODEL.md',
      'packages/security-core/THREAT-MODEL.md',
    ]) {
      const text = readRepo(p)!;
      expect(text, p).not.toMatch(/link when live|PGP key on request|placeholder until we set up/i);
    }
  });

  it('the repository state passes verify:pgp', () => {
    // A key file is only parsed when one is committed; gpg is on CI runners.
    const res = verify({ read: readRepo });
    expect(res.errors).toEqual([]);
  });

  it('only a public key is ever committed under .well-known', () => {
    const key = readRepo(PATHS.key);
    if (key != null) expect(key).not.toMatch(/PRIVATE KEY BLOCK/);
    expect(txt).not.toMatch(/PRIVATE KEY/);
  });
});

// ── verify-pgp-key.mjs logic, against canned `gpg --with-colons` output ─────

const FPR = '61B06C5B0FA7BCBDE16BB607FD1D1152647CB525';
const NOW = new Date('2026-12-20T00:00:00Z');
const CREATED = 1797258530; // 2026-12-14
const TWO_YEARS = 1860330530; // 2028-12-13
const EXPIRES = new Date('2027-05-26T23:59:59Z');
const EMAIL = 'novaai0401@gmail.com';

function colons({
  pubValidity = '-',
  pubAlgo = 22,
  pubBits = 255,
  pubCurve = 'ed25519',
  pubExpires = TWO_YEARS,
  pubCaps = 'cEC',
  uid = `TekiVex UI Security <${EMAIL}>`,
  sub = true,
  subExpires = TWO_YEARS,
  subValidity = '-',
  fpr = FPR,
  extra = '',
} = {}) {
  return [
    `pub:${pubValidity}:${pubBits}:${pubAlgo}:FD1D1152647CB525:${CREATED}:${pubExpires || ''}::-:::${pubCaps}:::::${pubCurve}:::0:`,
    `fpr:::::::::${fpr}:`,
    `uid:-::::${CREATED}::27D0BA7C1E42E775B4D7730B447BDFB95FEBF311::${uid}::::::::::0:`,
    ...(sub
      ? [
          `sub:${subValidity}:255:18:8EC8463FD5BF3008:${CREATED}:${subExpires || ''}:::::e:::::cv25519::`,
          'fpr:::::::::3238DA9F4EA6183AE2A30FDF8EC8463FD5BF3008:',
        ]
      : []),
    extra,
  ].join('\n');
}

const ctx = { fingerprint: FPR, email: EMAIL, expires: EXPIRES, now: NOW };
const errs = (out: string, c = ctx): string[] => checkKey(parseColons(out), c).errors;

describe('checkKey', () => {
  it('accepts an Ed25519 key with a Cv25519 encryption subkey', () => {
    const r = checkKey(parseColons(colons()), ctx);
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.key.fingerprint).toBe(FPR);
  });

  it('parses the primary fingerprint, not the subkey one', () => {
    const [k] = parseColons(colons());
    expect(k.fingerprint).toBe(FPR);
    expect(k.subkeys[0].fingerprint).toBe('3238DA9F4EA6183AE2A30FDF8EC8463FD5BF3008');
  });

  it('rejects a fingerprint that does not match SECURITY.md', () => {
    expect(errs(colons({ fpr: 'A'.repeat(40) })).join()).toMatch(/fingerprint mismatch/);
  });

  it('rejects a missing SECURITY.md fingerprint', () => {
    expect(errs(colons(), { ...ctx, fingerprint: null }).join()).toMatch(/no "\*\*PGP fingerprint/);
  });

  it('rejects a key without the security contact email in a UID', () => {
    expect(errs(colons({ uid: 'Someone <other@example.com>' })).join()).toMatch(/no UID carries/);
  });

  it('rejects a key with no encryption capability', () => {
    expect(errs(colons({ sub: false, pubCaps: 'scSC' })).join()).toMatch(
      /no usable encryption key/,
    );
  });

  it('rejects an expired or revoked encryption subkey as the only one', () => {
    expect(errs(colons({ subValidity: 'r' })).join()).toMatch(/no usable encryption key/);
    expect(errs(colons({ subExpires: CREATED + 10 })).join()).toMatch(/no usable encryption key/);
  });

  it('rejects a revoked or expired primary key', () => {
    expect(errs(colons({ pubValidity: 'r' })).join()).toMatch(/revoked/);
    expect(errs(colons({ pubExpires: CREATED + 10 })).join()).toMatch(/expired/);
  });

  it('rejects a key that expires before security.txt Expires', () => {
    const early = Math.floor(new Date('2027-02-01T00:00:00Z').getTime() / 1000);
    expect(errs(colons({ subExpires: early })).join()).toMatch(/before security\.txt's Expires/);
  });

  it('warns, without failing, about a key that never expires', () => {
    const r = checkKey(parseColons(colons({ pubExpires: 0, subExpires: 0 })), ctx);
    expect(r.errors).toEqual([]);
    expect(r.warnings.join()).toMatch(/never expires/);
  });

  it('rejects weak algorithms: RSA-2048, DSA, NIST P-256', () => {
    expect(errs(colons({ pubAlgo: 1, pubBits: 2048, pubCurve: '' })).join()).toMatch(/RSA-2048/);
    expect(errs(colons({ pubAlgo: 17, pubBits: 2048, pubCurve: '' })).join()).toMatch(
      /algorithm 17/,
    );
    expect(errs(colons({ pubAlgo: 19, pubBits: 256, pubCurve: 'nistp256' })).join()).toMatch(
      /curve nistp256/,
    );
    expect(errs(colons({ pubCurve: 'brainpoolP256r1' })).join()).toMatch(/curve brainpoolP256r1/);
  });

  it('accepts RSA-4096', () => {
    expect(errs(colons({ pubAlgo: 1, pubBits: 4096, pubCurve: '' }))).toEqual([]);
  });

  it('rejects more than one primary key and any secret key record', () => {
    expect(errs(colons() + '\n' + colons()).join()).toMatch(/exactly one primary key, found 2/);
    expect(errs(colons({ extra: 'sec:u:255:22:FD1D1152647CB525:::::::' })).join()).toMatch(
      /SECRET key material/,
    );
  });
});

describe('verify (repository wiring)', () => {
  const SECURITY_TXT = [
    `Contact: mailto:${EMAIL}`,
    `Contact: ${ADVISORY_FORM}`,
    'Expires: 2027-05-26T23:59:59Z',
    'Canonical: https://www.tekivex.com/ui/.well-known/security.txt',
  ].join('\n');
  const ARMORED =
    '-----BEGIN PGP PUBLIC KEY BLOCK-----\n\nmDMEZ...\n-----END PGP PUBLIC KEY BLOCK-----\n';
  const mdWith = (fp: string | null) =>
    `# Security\n- **Email:** \`${EMAIL}\`\n${fp ? `- **PGP fingerprint:** \`${fp.replace(/(.{4})/g, '$1 ').trim()}\`\n` : ''}`;
  const files = (f: Record<string, string | null>) => (p: string) => f[p] ?? null;
  const show = () => ({ out: colons() });

  it('passes with no key, no fingerprint and no Encryption line', () => {
    const r = verify({
      read: files({ [PATHS.securityMd]: mdWith(null), [PATHS.securityTxt]: SECURITY_TXT }),
      now: NOW,
    });
    expect(r.errors).toEqual([]);
    expect(r.notes.join()).toMatch(/no PGP key published/);
  });

  it('fails on a "link when live" placeholder', () => {
    const r = verify({
      read: files({
        [PATHS.securityMd]: '(PGP key: [link when live])',
        [PATHS.securityTxt]: SECURITY_TXT,
      }),
      now: NOW,
    });
    expect(r.errors.join()).toMatch(/placeholder/);
  });

  it('fails when a fingerprint or Encryption line is advertised without a key file', () => {
    const r = verify({
      read: files({
        [PATHS.securityMd]: mdWith(FPR),
        [PATHS.securityTxt]: `${SECURITY_TXT}\nEncryption: ${KEY_URL}`,
      }),
      now: NOW,
    });
    expect(r.errors.join('\n')).toMatch(/prints a PGP fingerprint/);
    expect(r.errors.join('\n')).toMatch(/declares Encryption/);
  });

  it('passes with a consistent key, fingerprint (spacing ignored) and Encryption line', () => {
    const r = verify({
      read: files({
        [PATHS.securityMd]: mdWith(FPR),
        [PATHS.securityTxt]: `${SECURITY_TXT}\nEncryption: ${KEY_URL}`,
        [PATHS.key]: ARMORED,
      }),
      show,
      now: NOW,
    });
    expect(r.errors).toEqual([]);
    expect(r.notes.join()).toMatch(FPR);
  });

  it('fails when the key is published but security.txt has no Encryption line', () => {
    const r = verify({
      read: files({
        [PATHS.securityMd]: mdWith(FPR),
        [PATHS.securityTxt]: SECURITY_TXT,
        [PATHS.key]: ARMORED,
      }),
      show,
      now: NOW,
    });
    expect(r.errors.join()).toMatch(/must have exactly one "Encryption:/);
  });

  it('refuses a private key block outright, before running gpg', () => {
    let ran = false;
    const r = verify({
      read: files({
        [PATHS.securityMd]: mdWith(FPR),
        [PATHS.securityTxt]: `${SECURITY_TXT}\nEncryption: ${KEY_URL}`,
        [PATHS.key]:
          '-----BEGIN PGP PRIVATE KEY BLOCK-----\nx\n-----END PGP PRIVATE KEY BLOCK-----',
      }),
      show: () => {
        ran = true;
        return { out: '' };
      },
      now: NOW,
    });
    expect(r.errors.join()).toMatch(/PRIVATE key block/);
    expect(ran).toBe(false);
  });

  it('reads the fingerprint and contact email the way the runbook writes them', () => {
    expect(fingerprintFromSecurityMd(mdWith(FPR))).toBe(FPR);
    expect(
      fingerprintFromSecurityMd(
        '- **PGP fingerprint:** `61B0 6C5B 0FA7 BCBD E16B  B607 FD1D 1152 647C B525`',
      ),
    ).toBe(FPR);
    expect(contactEmail(SECURITY_TXT)).toBe(EMAIL);
  });
});

// ── End to end with a real, throw-away gpg key (skipped without gpg) ────────

const hasGpg = spawnSync('gpg', ['--version']).status === 0;
describe.skipIf(!hasGpg)('verify with real gpg', () => {
  const home = mkdtempSync(join(tmpdir(), 'tkx-pgp-test-'));
  const gpg = (...args: string[]) =>
    spawnSync(
      'gpg',
      ['--homedir', home, '--batch', '--passphrase', '', '--pinentry-mode', 'loopback', ...args],
      {
        encoding: 'utf8',
      },
    );
  afterAll(() => {
    spawnSync('gpgconf', ['--homedir', home, '--kill', 'gpg-agent']);
    rmSync(home, { recursive: true, force: true });
  });

  it('accepts a key made with the runbook commands and rejects its secret export', () => {
    const email = 'security-test@example.invalid';
    expect(gpg('--quick-gen-key', `Test Security <${email}>`, 'ed25519', 'cert', '3y').status).toBe(
      0,
    );
    const fpr = gpg('--list-keys', '--with-colons', email).stdout.match(
      /^fpr:+([0-9A-F]{40}):/m,
    )![1];
    expect(gpg('--quick-add-key', fpr, 'cv25519', 'encr', '3y').status).toBe(0);
    const pub = gpg('--armor', '--export', fpr).stdout;
    const txt = `Contact: mailto:${email}\nExpires: 2027-05-26T23:59:59Z\nEncryption: ${KEY_URL}\n`;
    const md = `- **PGP fingerprint:** \`${fpr}\`\n`;

    const shown = gpgShowKeys(pub);
    expect(shown.error).toBeUndefined();

    const ok = verify({
      read: (p: string) =>
        ({ [PATHS.securityMd]: md, [PATHS.securityTxt]: txt, [PATHS.key]: pub })[p] ?? null,
    });
    expect(ok.errors).toEqual([]);

    const sec = gpg('--armor', '--export-secret-keys', fpr).stdout;
    const bad = verify({
      read: (p: string) =>
        ({ [PATHS.securityMd]: md, [PATHS.securityTxt]: txt, [PATHS.key]: sec })[p] ?? null,
    });
    expect(bad.errors.join()).toMatch(/PRIVATE key block/);
  }, 30_000);
});
