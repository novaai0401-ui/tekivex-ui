// docs/SECURITY-THREAT-MODEL.md maps every threat to the code and tests that
// address it. This fails when that map drifts from the repository: a control
// renamed or deleted, a test file removed, a threat left unmapped, or a new
// major version shipped without a re-review.

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..');
const read = (p: string) => readFileSync(resolve(ROOT, p), 'utf8');
const doc = read('docs/SECURITY-THREAT-MODEL.md');
const pkg = JSON.parse(read('package.json')) as { version: string; scripts: Record<string, string> };

interface Control {
  threat: string;
  symbol: string;
  source: string;
  tests: string[];
}

const controlSection = doc.split(/^## Control map$/m)[1]?.split(/^## /m)[0] ?? '';
const controls: Control[] = controlSection
  .split('\n')
  .map((line) => /^\| (T\d+|Audit) \| `([^`]+)`[^|]* \| `([^`]+)` \| (.+) \|$/.exec(line))
  .filter((m): m is RegExpExecArray => m !== null)
  .map((m) => ({ threat: m[1], symbol: m[2], source: m[3], tests: [...m[4].matchAll(/`(tests\/[^`]+)`/g)].map((t) => t[1]) }));

const threatIds = [...doc.matchAll(/^\| (T\d+) \| /gm)].map((m) => m[1]).filter((id, i, all) => all.indexOf(id) === i);

describe('threat model control map', () => {
  it('maps every threat in the threats table', () => {
    expect(threatIds.length).toBeGreaterThanOrEqual(17);
    const mapped = new Set(controls.map((c) => c.threat));
    expect(threatIds.filter((t) => !mapped.has(t))).toEqual([]);
  });

  it.each(controls.map((c) => [`${c.threat} ${c.symbol}`, c] as const))('%s exists where the map says', (_name, c) => {
    expect(existsSync(resolve(ROOT, c.source)), `${c.source} is missing`).toBe(true);
    if (c.source.startsWith('src/')) {
      expect(read(c.source), `${c.source} does not define ${c.symbol}`).toMatch(
        new RegExp(`(?:function|const|class)\\s+${c.symbol}\\b`),
      );
    } else {
      expect(Object.values(pkg.scripts).join('\n')).toContain(c.source);
    }
    for (const t of c.tests) expect(existsSync(resolve(ROOT, t)), `${t} is missing`).toBe(true);
  });

  it('was reviewed against the current major version', () => {
    const reviewed = /reviewed against `tekivex-ui@(\d+)\.(\d+)\.\d+`/.exec(doc);
    expect(reviewed, 'Version line must say which release was reviewed').not.toBeNull();
    const [major] = pkg.version.split('.');
    expect(reviewed![1], `Threat model was reviewed for v${reviewed![1]}, package is v${pkg.version}: re-review T1–T17`).toBe(major);
  });
});
