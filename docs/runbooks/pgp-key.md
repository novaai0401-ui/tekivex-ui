# Runbook: the security PGP key

Researchers who report a vulnerability by email should be able to encrypt
the report. This runbook covers creating, publishing, rotating and revoking
that key.

**Status:** no key published yet. Until one is, SECURITY.md sends sensitive
reports to the GitHub private vulnerability report form, which is private
without PGP.

**Rule:** generate the key on a maintainer's own machine. Never generate it in
CI, a cloud dev box or an AI agent session, and never commit, paste or upload
the private key or the revocation certificate.

`npm run verify:pgp` (also run in CI, in the Security Scan job) checks that the
following agree:

| Where | What |
|---|---|
| `landing/public/.well-known/pgp-key.txt` | ASCII-armoured **public** key (served at `https://www.tekivex.com/ui/.well-known/pgp-key.txt`) |
| `landing/public/.well-known/security.txt` | `Encryption: https://www.tekivex.com/ui/.well-known/pgp-key.txt` |
| `SECURITY.md` | `- **PGP fingerprint:** \`XXXX XXXX …\`` |

The check fails if:

- the key file has private key material;
- the key is revoked or expired;
- the key is weak (DSA, ElGamal, RSA under 3072 bits, or a 256-bit NIST curve);
- the key has no encryption subkey;
- no UID carries the `Contact: mailto:` address from security.txt;
- the key expires before security.txt's `Expires:`;
- the fingerprints differ.

If no key file exists, the check fails when SECURITY.md or security.txt
mentions one anyway.

## 1. Create the key (once, on your own machine)

Use GnuPG 2.2 or newer. Set the address from security.txt:

```bash
export SEC_EMAIL=novaai0401@gmail.com
```

```bash
gpg --quick-gen-key "TekiVex UI Security <$SEC_EMAIL>" ed25519 cert 2y
```

Choose a strong passphrase when asked. Then put the fingerprint in a variable:

```bash
export FPR=$(gpg --list-keys --with-colons "$SEC_EMAIL" | awk -F: '/^fpr/{print $10; exit}')
```

Add an encryption subkey:

```bash
gpg --quick-add-key "$FPR" cv25519 encr 2y
```

The primary key only certifies and the subkey encrypts. That lets you rotate
the subkey later without changing the fingerprint researchers have pinned.

## 2. Back up the secret parts (offline)

```bash
gpg --armor --export-secret-keys "$FPR" > tekivex-security-SECRET.asc
```

GnuPG already wrote a revocation certificate to
`~/.gnupg/openpgp-revocs.d/$FPR.rev`. Store both files offline, for example on an
encrypted USB stick or in a password manager. Don't keep them in the repository
or in cloud sync.

## 3. Publish the public key

From the repository root:

```bash
gpg --armor --export "$FPR" > landing/public/.well-known/pgp-key.txt
```

```bash
gpg --fingerprint "$FPR"
```

Then make three edits in the same commit:

1. **security.txt.** Add this line after the `Contact:` lines:
   ```
   Encryption: https://www.tekivex.com/ui/.well-known/pgp-key.txt
   ```
2. **SECURITY.md.** Under "Reporting a vulnerability", replace the
   "Encrypted email" paragraph with:
   ```markdown
   - **PGP key:** <https://www.tekivex.com/ui/.well-known/pgp-key.txt>
   - **PGP fingerprint:** `XXXX XXXX XXXX XXXX XXXX  XXXX XXXX XXXX XXXX XXXX`
   ```
   Paste the fingerprint exactly as `gpg --fingerprint` prints it. Spacing is
   ignored.
3. Run the check:
   ```bash
   npm run verify:pgp
   ```

Optionally upload it to keys.openpgp.org as well, and confirm the email they
send so the UID is searchable:

```bash
gpg --export "$FPR" | curl -T - https://keys.openpgp.org
```

## 4. Decrypting a report

```bash
gpg --decrypt report.asc
```

Reply encrypted to the reporter's key if they sent one. Otherwise move the
conversation to a GitHub private advisory: maintainers can open one on the
reporter's behalf and invite them to it.

## 5. Extending, rotating, revoking

- **Before expiry.** The check warns when there are fewer than 60 days left,
  and fails if the key would expire before security.txt's `Expires:`. Extend
  the primary key and all subkeys with:
  ```bash
  gpg --quick-set-expire "$FPR" 2y '*'
  ```
  ```bash
  gpg --quick-set-expire "$FPR" 2y
  ```
  Then re-export the key (step 3) and commit it. The fingerprint does not
  change.
- **New encryption subkey.** Run `gpg --quick-add-key "$FPR" cv25519 encr 2y`
  and re-export the key. The fingerprint does not change.
- **Compromise or loss.** Import the revocation certificate with
  `gpg --import ~/.gnupg/openpgp-revocs.d/$FPR.rev`. Re-export and publish the
  *revoked* key for a release cycle so clients learn about the revocation.
  Then follow steps 1–3 with a new key, and mention the change in the
  CHANGELOG under `### Security`.
- **Private key committed by mistake.** Treat it as compromised. Revoke it as
  above, rewrite history to remove the file, and rotate. `verify:pgp` refuses
  to pass while a private key block is in `pgp-key.txt`.
