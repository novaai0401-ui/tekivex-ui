# Security policy

We take security seriously. tekivex-ui ships a dedicated security kernel (`@tekivex/security-core`) and an audit CLI (`@tekivex/audit`); we hold our own code to the same bar.

## Supported versions

| Version   | Supported                                   |
| --------- | ------------------------------------------- |
| 5.x       | ✅ active (latest: 5.2.x)                    |
| 4.x       | ✅ security fixes only, until 2027-06-15     |
| 3.x       | ✅ security fixes only, until 2027-01-10     |
| ≤ 2.x     | ❌ upgrade required                          |

Backport policy is defined in [VERSIONING.md](./VERSIONING.md#security-backports):
the current major always, the previous major for 6 months after the next
major's release (5.0.0 shipped 2026-12-15). Keep this table in step with
`package.json` on every major release.

Pro-tier customers: see SLA terms in your contract.

## Reporting a vulnerability

**Do not open a public GitHub issue.** Disclose privately:

- **GitHub private vulnerability report (preferred):** <https://github.com/novaai0401-ui/tekivex-ui/security/advisories/new>.
  The report is visible only to you and the maintainers, and becomes the draft advisory and CVE request.
- **Email:** `novaai0401@gmail.com`.

**Encrypted email.** We have not published a PGP key yet, so plain email is not
end-to-end encrypted. For anything sensitive, use the GitHub form above, or send
a short email asking for a private advisory to be opened for you. When a key is
published it will be served at <https://www.tekivex.com/ui/.well-known/pgp-key.txt>,
listed as `Encryption:` in security.txt, and its fingerprint printed here;
`npm run verify:pgp` fails CI if those three ever disagree
([runbook](./docs/runbooks/pgp-key.md)).

The same channels are advertised machine-readably per [RFC 9116](https://www.rfc-editor.org/rfc/rfc9116):

- **security.txt:** <https://www.tekivex.com/ui/.well-known/security.txt>
- **CycloneDX SBOM (1.5):** <https://www.tekivex.com/ui/security/sbom.json>

The hosted SBOM is a summary of the package npm users install: its name,
version and licence, its runtime dependencies (none) and its peer dependencies.
It lists nothing from this repository's development tooling. Regenerate it with
`npm run sbom:generate`; a test fails if it drifts from `package.json`.

Each GitHub release also carries `sbom.cdx.json`, made from the tarball npm
serves for that version. It adds the tarball's SHA-512 and npm integrity and
every packed file with its SHA-256. Check it against the registry yourself:

```bash
node scripts/verify-sbom.mjs sbom.cdx.json --registry tekivex-ui@<version>
```

It fails if the SBOM names another version or licence, lists a package the
tarball does not install, misses a peer, or if any hash or file differs.

Include:
- Affected package and version (`tekivex-ui@5.0.0`, `tekivex-security-core@0.1.2`, etc.)
- Proof-of-concept or reproduction steps
- Your assessment of impact
- Whether you want credit in the advisory

## Response SLA

| Audience | First response | Triage decision | Patch target |
|---|---|---|---|
| Public disclosure (community) | 3 business days | 7 business days | Next minor release |
| Pro customers | 24 hours (business days) | 48 hours | Patch release, embargoed |
| Enterprise customers | Per contract (typically 4h) | Per contract | Private hotfix branch |

## Embargo process

1. Acknowledge receipt within the SLA window
2. Request a CVE ID through the GitHub Security Advisory (GitHub is a CNA)
3. Build + verify fix on a private branch
4. Notify Pro + Enterprise customers with advisory (embargo window: 30 days default, extendable by reporter request)
5. Public release + advisory + credit
6. Post-mortem published to the repo within 14 days of disclosure

## What's in scope

- `tekivex-ui` — all exports
- `@tekivex/security-core` — all exports
- `@tekivex/audit` — check accuracy, CLI safety
- `create-tekivex-app` — scaffolded-output safety
- `tekivex.dev` — hosted docs site

## What's out of scope

- Attacks requiring physical access to the victim's device
- Social engineering of maintainers
- Third-party dependencies (report to the upstream project; we'll update our lockfile)
- npm registry compromises (report to npm, we'll rotate our tokens)

## Safe harbor

Good-faith security research against the scopes above is explicitly permitted. We will not pursue legal action for:
- Reasonable vulnerability testing against the packages above
- Disclosing findings privately through the channels above
- Abiding by the embargo window while we ship a fix

This policy is modelled on [disclose.io](https://disclose.io/).

## Hall of fame

Researchers who report valid vulnerabilities will be credited in the advisory and listed below (with permission).

_No entries yet — first reporter gets the top line forever._
