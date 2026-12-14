#!/usr/bin/env node
/**
 * verify-pgp-key.mjs — keeps the advertised PGP key honest.
 *
 * SECURITY.md and /.well-known/security.txt may only mention a PGP key
 * when one is really published. This script checks that the key file,
 * the fingerprint in SECURITY.md and the `Encryption:` line in
 * security.txt agree with each other.
 *
 *   • No key file (landing/public/.well-known/pgp-key.txt):
 *       SECURITY.md must not print a fingerprint or a "link when live"
 *       placeholder, and security.txt must not have an `Encryption:` line.
 *       This passes: email plus the GitHub private advisory form is a
 *       complete disclosure channel without PGP.
 *
 *   • Key file present: it is parsed with `gpg --show-keys` in a
 *       throw-away GNUPGHOME (nothing is imported into a real keyring)
 *       and must be
 *         - an ASCII-armoured PUBLIC key block, with no private key material;
 *         - exactly one primary key, neither revoked nor expired;
 *         - a strong algorithm (Ed25519/Cv25519, or RSA of 3072 bits or more);
 *         - able to encrypt (a primary key or subkey with the `e` capability);
 *         - for a UID that carries the security contact email;
 *         - valid at least until security.txt's `Expires:`;
 *         - the key whose fingerprint SECURITY.md prints;
 *       and security.txt must point `Encryption:` at the published URL.
 *
 * Runbook for creating and rotating the key: docs/runbooks/pgp-key.md.
 *
 * Usage: node scripts/verify-pgp-key.mjs   (npm run verify:pgp)
 * Exit code 0 = consistent, 1 = something to fix.
 */

import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

export const PATHS = {
  key: 'landing/public/.well-known/pgp-key.txt',
  securityTxt: 'landing/public/.well-known/security.txt',
  securityMd: 'SECURITY.md',
};

/** The URL the key is served from once the landing site is deployed. */
export const KEY_URL = 'https://www.tekivex.com/ui/.well-known/pgp-key.txt';

/** Algorithms from RFC 4880 / RFC 9580 that we accept. */
const ALGO = {
  RSA: 1,
  RSA_E: 2,
  ECDH: 18,
  ECDSA: 19,
  EDDSA: 22,
  X25519: 25,
  ED25519: 27,
  X448: 26,
  ED448: 28,
};
const MIN_RSA_BITS = 3072;

/** Upper-case, strip whitespace. Returns '' for a non-string. */
export function normalizeFingerprint(fp) {
  return typeof fp === 'string' ? fp.replace(/\s+/g, '').toUpperCase() : '';
}

/**
 * Read the `- **PGP fingerprint:** `XXXX …`` line from SECURITY.md.
 * Returns the normalised 40-hex (v4) or 64-hex (v6) fingerprint, or null.
 */
export function fingerprintFromSecurityMd(md) {
  const m = md.match(/\*\*PGP fingerprint:\*\*\s*`([0-9A-Fa-f ]+)`/);
  return m ? normalizeFingerprint(m[1]) : null;
}

/** The contact email from security.txt's first `Contact: mailto:` line. */
export function contactEmail(securityTxt) {
  const m = securityTxt.match(/^Contact:\s*mailto:(\S+)\s*$/m);
  return m ? m[1].toLowerCase() : null;
}

/** All `Encryption:` values in security.txt. */
export function encryptionLines(securityTxt) {
  return [...securityTxt.matchAll(/^Encryption:\s*(\S+)\s*$/gm)].map((m) => m[1]);
}

/** security.txt `Expires:` as a Date, or null. */
export function securityTxtExpires(securityTxt) {
  const m = securityTxt.match(/^Expires:\s*(\S+)\s*$/m);
  if (!m) return null;
  const d = new Date(m[1]);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Parse `gpg --show-keys --with-colons --with-fingerprint` output into
 * a list of primary keys with their fingerprint, UIDs and subkeys.
 * Field numbers follow GnuPG's doc/DETAILS (1-based there, 0-based here).
 */
export function parseColons(out) {
  const keys = [];
  let current = null;
  let last = null; // record a following `fpr` belongs to
  for (const line of out.split(/\r?\n/)) {
    const f = line.split(':');
    const type = f[0];
    if (type === 'pub' || type === 'sub') {
      const rec = {
        validity: f[1] ?? '',
        bits: Number(f[2]) || 0,
        algo: Number(f[3]) || 0,
        keyId: f[4] ?? '',
        created: Number(f[5]) || 0,
        expires: Number(f[6]) || 0, // 0 = never
        caps: f[11] ?? '',
        curve: f[16] ?? '',
        fingerprint: '',
      };
      if (type === 'pub') {
        current = { ...rec, uids: [], subkeys: [] };
        keys.push(current);
      } else if (current) {
        current.subkeys.push(rec);
      }
      last = type === 'pub' ? current : rec;
    } else if (type === 'fpr' && last && !last.fingerprint) {
      last.fingerprint = normalizeFingerprint(f[9]);
    } else if (type === 'uid' && current) {
      current.uids.push({ validity: f[1] ?? '', userId: f[9] ?? '' });
    } else if (type === 'sec' || type === 'ssb') {
      // --show-keys lists secret keys too if the file contains them.
      keys.push({ secret: true });
    }
  }
  return keys;
}

function algoProblem(k, label) {
  if (k.algo === ALGO.RSA || k.algo === ALGO.RSA_E) {
    return k.bits >= MIN_RSA_BITS
      ? null
      : `${label} is RSA-${k.bits}; use Ed25519/Cv25519 or RSA-${MIN_RSA_BITS}+`;
  }
  if (
    [ALGO.ECDH, ALGO.ECDSA, ALGO.EDDSA, ALGO.X25519, ALGO.ED25519, ALGO.X448, ALGO.ED448].includes(
      k.algo,
    )
  ) {
    // ECC: accept the Curve25519/448 family and NIST P-384/P-521; reject P-256 and Brainpool-256.
    if (!k.curve || /25519|448|nistp384|nistp521|brainpoolP384|brainpoolP512/i.test(k.curve))
      return null;
    return `${label} uses curve ${k.curve}; use Ed25519/Cv25519`;
  }
  return `${label} uses public-key algorithm ${k.algo} (DSA/ElGamal/other); use Ed25519/Cv25519`;
}

const dead = (k) => k.validity === 'r' || k.validity === 'e';
const isoDate = (epoch) => new Date(epoch * 1000).toISOString().slice(0, 10);

/**
 * Check one parsed key against the documented fingerprint, contact email
 * and security.txt expiry. Pure: `now` is a Date. Returns { errors, warnings }.
 */
export function checkKey(keys, { fingerprint, email, expires, now = new Date() }) {
  const errors = [];
  const warnings = [];
  if (keys.some((k) => k.secret)) {
    errors.push(
      'the key file contains SECRET key material. Delete it, and treat the key as compromised: revoke it and generate a new one.',
    );
    return { errors, warnings };
  }
  if (keys.length !== 1) {
    errors.push(`expected exactly one primary key, found ${keys.length}`);
    return { errors, warnings };
  }
  const [k] = keys;
  const nowEpoch = Math.floor(now.getTime() / 1000);

  if (k.validity === 'r') errors.push('the primary key is revoked');
  if (k.validity === 'e' || (k.expires && k.expires <= nowEpoch))
    errors.push(`the primary key expired on ${isoDate(k.expires)}`);

  const ap = algoProblem(k, 'the primary key');
  if (ap) errors.push(ap);

  const live = (s) => !dead(s) && !(s.expires && s.expires <= nowEpoch);
  const encKeys = [
    ...(/e/.test(k.caps) ? [k] : []),
    ...k.subkeys.filter((s) => /e/.test(s.caps) && live(s)),
  ];
  if (encKeys.length === 0)
    errors.push(
      'no usable encryption key: add an encryption subkey (gpg --quick-add-key <fpr> cv25519 encr 2y)',
    );
  for (const s of encKeys) {
    if (s === k) continue;
    const sp = algoProblem(s, `encryption subkey ${s.keyId}`);
    if (sp) errors.push(sp);
  }

  if (!fingerprint) {
    errors.push(
      `${PATHS.securityMd} has no "**PGP fingerprint:** \`…\`" line for the published key`,
    );
  } else if (fingerprint !== k.fingerprint) {
    errors.push(
      `fingerprint mismatch: ${PATHS.securityMd} says ${fingerprint}, the key file holds ${k.fingerprint}`,
    );
  }

  if (email) {
    const want = `<${email}>`;
    const ok = k.uids.some((u) => u.validity !== 'r' && u.userId.toLowerCase().includes(want));
    if (!ok)
      errors.push(
        `no UID carries the security contact ${email} (UIDs: ${k.uids.map((u) => u.userId).join('; ') || 'none'})`,
      );
  }

  // The key must stay usable for as long as security.txt advertises it.
  const keyEnd = Math.min(k.expires || Infinity, ...encKeys.map((s) => s.expires || Infinity));
  if (keyEnd === Infinity) {
    warnings.push(
      'the key never expires; an expiry (e.g. 2y) limits the damage of a lost key. Extend it with gpg --quick-set-expire.',
    );
  } else if (expires && keyEnd * 1000 < expires.getTime()) {
    errors.push(
      `the key expires on ${isoDate(keyEnd)}, before security.txt's Expires (${expires.toISOString().slice(0, 10)}). Extend the key or shorten Expires.`,
    );
  } else if (keyEnd - nowEpoch < 60 * 86400) {
    warnings.push(
      `the key expires on ${isoDate(keyEnd)} (under 60 days). Extend it with gpg --quick-set-expire.`,
    );
  }

  return { errors, warnings, key: k };
}

/** Run gpg on an armoured key without touching any real keyring. */
export function gpgShowKeys(armored) {
  const home = mkdtempSync(join(tmpdir(), 'tkx-pgp-'));
  try {
    const res = spawnSync(
      'gpg',
      [
        '--homedir',
        home,
        '--batch',
        '--no-autostart',
        '--with-colons',
        '--with-fingerprint',
        '--show-keys',
      ],
      { input: armored, encoding: 'utf8' },
    );
    if (res.error)
      return { error: res.error.code === 'ENOENT' ? 'gpg is not installed' : res.error.message };
    if (res.status !== 0) return { error: `gpg exited ${res.status}: ${res.stderr.trim()}` };
    return { out: res.stdout };
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

/**
 * Check the repository state. `read(path)` returns file text or null
 * (injectable for tests); `show(armored)` defaults to gpgShowKeys.
 */
export function verify({ read, show = gpgShowKeys, now = new Date() }) {
  const errors = [];
  const warnings = [];
  const notes = [];
  const md = read(PATHS.securityMd) ?? '';
  const txt = read(PATHS.securityTxt) ?? '';
  const armored = read(PATHS.key);
  const fingerprint = fingerprintFromSecurityMd(md);
  const enc = encryptionLines(txt);

  if (/link when live|PGP key on request/i.test(md)) {
    errors.push(
      `${PATHS.securityMd} still has a PGP placeholder ("link when live" / "on request")`,
    );
  }

  if (armored == null) {
    if (fingerprint)
      errors.push(`${PATHS.securityMd} prints a PGP fingerprint but ${PATHS.key} does not exist`);
    if (enc.length)
      errors.push(
        `security.txt declares Encryption: ${enc.join(', ')} but ${PATHS.key} does not exist`,
      );
    notes.push(
      `no PGP key published (${PATHS.key} absent). Email and the GitHub private advisory form are the channels. See docs/runbooks/pgp-key.md to add one.`,
    );
    return { errors, warnings, notes };
  }

  if (/-----BEGIN PGP PRIVATE KEY BLOCK-----/.test(armored)) {
    errors.push(
      `${PATHS.key} contains a PRIVATE key block. Remove it from the repository and its history, revoke the key, and generate a new one.`,
    );
    return { errors, warnings, notes };
  }
  if (
    !/-----BEGIN PGP PUBLIC KEY BLOCK-----[\s\S]+-----END PGP PUBLIC KEY BLOCK-----/.test(armored)
  ) {
    errors.push(`${PATHS.key} is not an ASCII-armoured public key (gpg --armor --export <fpr>)`);
    return { errors, warnings, notes };
  }

  if (enc.length !== 1 || enc[0] !== KEY_URL) {
    errors.push(
      `security.txt must have exactly one "Encryption: ${KEY_URL}" line (found: ${enc.join(', ') || 'none'})`,
    );
  }

  const shown = show(armored);
  if (shown.error) {
    errors.push(`could not parse ${PATHS.key}: ${shown.error}`);
    return { errors, warnings, notes };
  }
  const res = checkKey(parseColons(shown.out), {
    fingerprint,
    email: contactEmail(txt),
    expires: securityTxtExpires(txt),
    now,
  });
  errors.push(...res.errors);
  warnings.push(...res.warnings);
  if (res.key && res.errors.length === 0) {
    notes.push(`PGP key ${res.key.fingerprint} is consistent with SECURITY.md and security.txt`);
  }
  return { errors, warnings, notes };
}

function main() {
  const read = (p) => {
    const abs = resolve(ROOT, p);
    return existsSync(abs) ? readFileSync(abs, 'utf8') : null;
  };
  const { errors, warnings, notes } = verify({ read });
  console.log('\nverifying PGP key wiring\n');
  for (const n of notes) console.log(`  ✓ ${n}`);
  for (const w of warnings) console.log(`  ⚠ ${w}`);
  for (const e of errors) console.log(`  ✗ ${e}`);
  if (errors.length) {
    console.log(`\n${errors.length} problem(s). See docs/runbooks/pgp-key.md.\n`);
    process.exit(1);
  }
  console.log('');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
