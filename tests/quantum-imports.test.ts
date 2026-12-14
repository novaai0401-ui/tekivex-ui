import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// The `QuantumAI` object references every engine class, so importing it from a
// component defeats tree-shaking: TkxThemeBuilder pulled in the whole engine
// (~3 KB gzip more than it uses). Components must import the functions they
// need by name. The aggregate stays a public convenience export of
// 'tekivex-ui/quantum' for consumers.
describe('quantum engine imports', () => {
  it('no component imports the QuantumAI aggregate', () => {
    const dir = join(__dirname, '../src/components');
    const offenders = readdirSync(dir)
      .filter((f) => /\.tsx?$/.test(f))
      .filter((f) => {
        const src = readFileSync(join(dir, f), 'utf8');
        return /import\s*\{[^}]*\bQuantumAI\b[^}]*\}\s*from\s*['"][^'"]*quantum-ai['"]/.test(src);
      });
    expect(offenders).toEqual([]);
  });
});
