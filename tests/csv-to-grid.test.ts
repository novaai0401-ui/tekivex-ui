// @vitest-environment node
// Logic behind the site's CSV to grid page (landing/src/pages/CsvToGrid.tsx).
import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import { deflateRawSync } from 'node:zlib';
import about from '../landing/src/csv/about.json';
import { MAX_COLUMNS, MAX_TEXT_LENGTH, parseCsv } from '../landing/src/csv/parse';
import { cleanConfig, defaultConfig, gridColumns, total } from '../landing/src/csv/config';
import { generateCode } from '../landing/src/csv/code';
import { decodeShare, encodeShare, MAX_HASH_LENGTH } from '../landing/src/csv/share';

const values = (text: string, key: string) => parseCsv(text).rows.map((r) => r[key]);

describe('parseCsv', () => {
  it.each([[','], ['\t'], [';'], ['|']])('detects the delimiter %j', (d) => {
    const t = parseCsv([['Name', 'Units'], ['Ada', '3']].map((r) => r.join(d)).join('\n'));
    expect(t.columns.map((c) => c.header)).toEqual(['Name', 'Units']);
    expect(t.rows).toEqual([{ rowId: '1', name: 'Ada', units: 3 }]);
  });

  it('reads quoted delimiters, quotes and line breaks, CRLF and a BOM', () => {
    const t = parseCsv('\uFEFFName,Note\r\n"Smith, J","said ""hi""\nthen left"\r\n');
    expect(t.rows).toEqual([{ rowId: '1', name: 'Smith, J', note: 'said "hi"\nthen left' }]);
  });

  it('copes with blank lines, short rows, long rows and trailing delimiters', () => {
    const t = parseCsv('a,b,\n\n1\n2,3,,x\n,,\n');
    expect(t.columns.map((c) => c.header)).toEqual(['a', 'b', 'Column 4']);
    expect(t.rows).toEqual([{ rowId: '1', a: 1 }, { rowId: '2', a: 2, b: 3, column4: 'x' }]);
  });

  it('gives every column a safe, unique key', () => {
    const t = parseCsv('Unit price,unit-price,Row ID,__proto__,Größe,名前,2024\n1,2,3,4,5,6,7');
    const keys = t.columns.map((c) => c.key);
    expect(keys).toEqual(['unitPrice', 'unitPrice2', 'rowId2', 'proto', 'groE', 'column6', 'column7']);
    expect(new Set(keys).size).toBe(7);
  });

  it('leaves blank cells out instead of making them zero', () => {
    const t = parseCsv('team,n\nA,10\nA,\nA,20');
    expect('n' in t.rows[1]!).toBe(false);
    expect(total(t.rows, 'n', 'avg')).toBe(15);
  });

  it('reads thousands, decimals and currency', () => {
    const t = parseCsv('a,b\n"$1,200.50",10\n-$3,2.25');
    expect(t.columns[0]).toMatchObject({ type: 'number', decimals: 2, grouping: true, currency: 'USD' });
    expect(t.rows.map((r) => r.a)).toEqual([1200.5, -3]);
    expect(t.columns[1]).toMatchObject({ decimals: 2, grouping: false });
  });

  it.each([
    ['leading zeros', '007\n123'],
    ['more digits than a number holds', '12345678901234567\n1'],
    ['mixed currencies', '$5\n€5'],
    ['dates', '2026-01-02\n2026-01-03'],
    ['one word among numbers', '1\nn/a'],
  ])('keeps text as written: %s', (_, body) => {
    expect(values(`x\n${body}`, 'x')).toEqual(body.split('\n'));
  });

  it('does not read a decimal comma as thousands', () => {
    expect(values('x;y\n1,234;a', 'x')).toEqual(['1,234']);
  });

  it.each([
    ['', /nothing to show/],
    ['a,b', /Only one row/],
    ['a\n"open', /never closed/],
    [`${'a,'.repeat(300)}\n1`, /up to 200/],
  ])('explains bad input %#', (text, message) => {
    expect(() => parseCsv(text)).toThrow(message);
  });
});

const SALES = 'Region,Order ID,Amount\nEU,1,"$1,000.00"\nEU,2,$0.10\nUS,3,\nUS,4,$0.20';

describe('config', () => {
  it('groups by a repeating text column and does not total ids', () => {
    expect(defaultConfig(parseCsv(SALES))).toMatchObject({ groupBy: ['region'], totals: ['amount'] });
  });

  it('formats values and totals like the source', () => {
    const t = parseCsv(SALES);
    const amount = gridColumns(t, defaultConfig(t)).find((c) => c.key === 'amount')!;
    expect(amount.renderCell!(1000, t.rows[0]!)).toBe('$1,000.00');
    expect((amount.aggregate as (r: unknown[]) => string)(t.rows)).toBe('$1,000.30');
  });

  it('drops anything from a link that the table does not have', () => {
    const t = parseCsv(SALES);
    const c = cleanConfig({ groupBy: ['nope', 'region', 'region', 3], totals: ['region', 'amount'], totalKind: 'x', filters: 'yes' }, t);
    expect(c).toEqual({ groupBy: ['region'], totals: ['amount'], totalKind: 'sum', pinFirst: false, filters: false });
    expect(cleanConfig(null, t).groupBy).toEqual([]);
  });
});

describe('share links', () => {
  it('round-trips data and options', async () => {
    const t = parseCsv(SALES);
    const config = { ...defaultConfig(t), totalKind: 'avg' as const, pinFirst: true };
    const hash = await encodeShare(SALES + '\n名前,5,$1', config);
    expect(hash).toMatch(/^#grid=[\w-]+$/);
    const shared = (await decodeShare(hash))!;
    expect(shared.config).toEqual(config);
    expect(shared.table.rows.at(-1)).toMatchObject({ region: '名前' });
  });

  it('ignores other hashes and explains damaged links', async () => {
    expect(await decodeShare('')).toBeNull();
    expect(await decodeShare('#top')).toBeNull();
    const hash = await encodeShare(SALES, defaultConfig(parseCsv(SALES)));
    for (const bad of ['#grid=%%%', '#grid=AAAA', hash.slice(0, -20)]) {
      await expect(decodeShare(bad)).rejects.toThrow(/damaged or was cut short/);
    }
  });

  it('refuses data that would make a huge link', async () => {
    let text = 'a';
    for (let i = 0; i < 9000; i++) text += `\n${Math.sin(i)}`;
    expect(text.length).toBeGreaterThan(MAX_HASH_LENGTH);
    await expect(encodeShare(text, defaultConfig(parseCsv(text)))).rejects.toThrow(/too much data for a link/);
  });

  it('stops unpacking a link that expands past the limit', async () => {
    const bomb = deflateRawSync(Buffer.alloc(200_000_000, 'a')).toString('base64url');
    await expect(decodeShare(`#grid=${bomb}`)).rejects.toThrow(/damaged/);
  });
});

describe('generateCode', () => {
  const syntaxErrors = (code: string) =>
    ts.transpileModule(code, { reportDiagnostics: true, compilerOptions: { jsx: ts.JsxEmit.ReactJSX }, fileName: 'a.tsx' })
      .diagnostics!.map((d) => d.messageText);

  it('is valid TSX whatever the data holds', () => {
    const t = parseCsv('"He said ""hi"" ${x} `",</script>\n"\\ \'; alert(1)//","a\nb"\n\u2028,2');
    expect(syntaxErrors(generateCode(t, { ...defaultConfig(t), groupBy: ['script'], filters: true, pinFirst: true }))).toEqual([]);
  });

  it('writes small data inline and points larger data at data.json', () => {
    const rows = (n: number) => `g,n\n${Array.from({ length: n }, (_, i) => `x${i % 2},${i}`).join('\n')}`;
    const small = parseCsv(rows(20));
    const large = parseCsv(rows(21));
    expect(generateCode(small, defaultConfig(small))).toContain('{ rowId: "20", g: "x1", n: 19 }');
    expect(generateCode(large, defaultConfig(large))).toContain(`import data from './data.json'`);
  });

  it('leaves out the totals helper when nothing uses it', () => {
    const t = parseCsv(SALES);
    expect(generateCode(t, { ...defaultConfig(t), groupBy: [] })).not.toContain('total');
  });
});

describe('the text on the page', () => {
  const text = about.flatMap((s) => [s.heading, ...s.items]).join(' ');

  it('states the real limits', () => {
    expect(text).toContain(`up to ${MAX_TEXT_LENGTH / 1e6} MB of text and ${MAX_COLUMNS} columns`);
  });

  it('is right about which values are numbers, codes and dates', () => {
    const types = (cell: string) => parseCsv(`x\n"${cell}"`).columns[0]!.type;
    expect(['1,440.00', '$5', '€5', '£5', '₹5'].map(types)).toEqual(Array(5).fill('number'));
    expect(['007', '2026-11-02'].map(types)).toEqual(['text', 'text']);
  });

  it('is long enough for tekivex.com to offer the page to search engines', () => {
    expect(text.split(/\s+/).length).toBeGreaterThan(150);
  });
});
