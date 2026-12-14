// docs/A11Y-AUDIT.md#status is the single source of truth for the internal APG
// audit. This keeps it complete, keeps every cited regression test real, and
// stops other documents from claiming a status the table does not support.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..');
const read = (p: string) => readFileSync(resolve(ROOT, p), 'utf8');

interface Row {
  id: string;
  status: string;
  file: string;
  test: string;
}

function statusRows(md: string): Row[] {
  const section = md.split(/^## Status$/m)[1]?.split(/^## /m)[0] ?? '';
  const rows: Row[] = [];
  for (const line of section.split('\n')) {
    const m = /^\| ([HML]\d+) \| .+? \| (\w[\w ]*?) \| .+? \| `([^`]+)` › `([^`]+)` \|$/.exec(line);
    if (m) rows.push({ id: m[1], status: m[2], file: m[3], test: m[4] });
  }
  return rows;
}

const audit = read('docs/A11Y-AUDIT.md');
const rows = statusRows(audit);
const open = rows.filter((r) => r.status !== 'Fixed');

/** Documents that summarise the audit's status. */
const SUMMARIES = ['README.md', 'docs/COMPETITIVE-ANALYSIS.md', 'docs/audit/ACCESSIBILITY-AUDIT-RFP.md', 'demo/index.html', 'index.ts'];

describe('A11Y-AUDIT status table', () => {
  it('lists every confirmed finding exactly once (4 high, 26 medium, 5 low)', () => {
    const ids = rows.map((r) => r.id);
    const expected = [
      ...Array.from({ length: 4 }, (_, i) => `H${i + 1}`),
      ...Array.from({ length: 26 }, (_, i) => `M${i + 1}`),
      ...Array.from({ length: 5 }, (_, i) => `L${i + 1}`),
    ];
    expect(ids).toEqual(expected);
  });

  it('uses only known statuses', () => {
    for (const r of rows) expect(['Fixed', 'Open', 'Partial', 'Deferred'], r.id).toContain(r.status);
  });

  it.each(rows.filter((r) => r.status === 'Fixed').map((r) => [r.id, r] as const))(
    '%s cites a regression test that exists',
    (_id, r) => {
      const src = read(r.file);
      const escaped = r.test.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "\\\\?'");
      expect(src, `${r.file} has no test named "${r.test}"`).toMatch(new RegExp(`\\b(?:it|test)\\(\\s*['"\`]${escaped}['"\`]`));
    },
  );

  it('the headline count matches the table', () => {
    const fixed = rows.length - open.length;
    expect(audit).toContain(`**${fixed} of ${rows.length} findings fixed**`);
  });
});

describe('documents that summarise the audit agree with it', () => {
  const allFixed = /all 35\b[^.]{0,60}\bfixed|all 35 were fixed|fixed all 35|all 35\s+confirmed findings[^.]{0,40}fixed/i;
  const somethingOpen = /\b(?:low|medium|high|findings?|items?)\s+(?:still\s+)?remain\b|\bremain(?:s|ing)? open\b|known gaps being cleared/i;

  it.each([['docs/A11Y-AUDIT.md'], ...SUMMARIES.map((f) => [f])])('%s', (file) => {
    const text = read(file);
    if (open.length === 0) {
      expect(text, `${file} says findings remain, but every row in the status table is Fixed`).not.toMatch(somethingOpen);
    } else {
      expect(text, `${file} says all 35 are fixed, but ${open.map((r) => r.id).join(', ')} are not`).not.toMatch(allFixed);
    }
  });

  it('markdown summaries link to the status table', () => {
    expect(read('README.md')).toContain('docs/A11Y-AUDIT.md#status');
    expect(read('docs/COMPETITIVE-ANALYSIS.md')).toContain('A11Y-AUDIT.md#status');
  });
});
