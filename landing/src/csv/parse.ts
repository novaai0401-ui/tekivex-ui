// ─────────────────────────────────────────────────────────────────────────────
// CSV text → typed table. Handles what people paste: commas, semicolons, pipes,
// or the tabs a spreadsheet puts on the clipboard; quoted fields; short, long
// and blank rows; missing or repeated headers.
// ─────────────────────────────────────────────────────────────────────────────

export const MAX_TEXT_LENGTH = 10_000_000;
export const MAX_COLUMNS = 200;

export interface TextColumn { key: string; header: string; type: 'text' }
export interface NumberColumn {
  key: string;
  header: string;
  type: 'number';
  /** Most decimal places seen, so 1.50 stays 1.50. */
  decimals: number;
  /** The source wrote thousands separators: 1,200. */
  grouping: boolean;
  /** ISO code when every value carried the same currency sign. */
  currency?: string;
}
export type CsvColumn = TextColumn | NumberColumn;

/** A blank cell has no key at all, so totals and averages skip it. */
export type CsvRow = { rowId: string } & Record<string, string | number>;

export interface CsvTable { columns: CsvColumn[]; rows: CsvRow[] }

/** A problem the person can fix; `message` is shown as is. */
export class CsvError extends Error {}

const DELIMITERS = [',', '\t', ';', '|'];
const CURRENCIES: Record<string, string> = { $: 'USD', '€': 'EUR', '£': 'GBP', '₹': 'INR' };

function detectDelimiter(text: string): string {
  const counts = new Map(DELIMITERS.map((d) => [d, 0]));
  let quoted = false;
  let seen = false;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && (ch === '\n' || ch === '\r')) {
      if (seen) break;
    } else {
      seen = true;
      if (!quoted && counts.has(ch)) counts.set(ch, counts.get(ch)! + 1);
    }
  }
  return DELIMITERS.reduce((best, d) => (counts.get(d)! > counts.get(best)! ? d : best));
}

function parseRecords(text: string, delimiter: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let field = '';
  let quoted = false;
  const endField = () => { record.push(field.trim()); field = ''; };
  const endRecord = () => {
    endField();
    if (record.some((f) => f !== '')) records.push(record);
    record = [];
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch !== '"') field += ch;
      else if (text[i + 1] === '"') { field += '"'; i++; }
      else quoted = false;
    } else if (ch === '"' && field.trim() === '') { quoted = true; field = ''; }
    else if (ch === delimiter) endField();
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      endRecord();
    } else field += ch;
  }
  if (quoted) throw new CsvError('A quote mark (") is opened but never closed. Add the missing one and try again.');
  endRecord();
  return records;
}

function makeKey(header: string, index: number, used: Set<string>): string {
  const words = header.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').match(/[A-Za-z0-9]+/g) ?? [];
  let base = words
    .map((w, i) => (i === 0 ? w.toLowerCase() : w[0]!.toUpperCase() + w.slice(1).toLowerCase()))
    .join('');
  if (!/^[a-z]/.test(base)) base = `column${index + 1}`;
  let key = base;
  for (let n = 2; used.has(key); n++) key = `${base}${n}`;
  used.add(key);
  return key;
}

interface ParsedNumber { value: number; decimals: number; grouping: boolean; sign: string }

function parseNumber(raw: string, commaThousands: boolean): ParsedNumber | null {
  const m = /^([-+]?)([$€£₹]?)\s?(\d+|\d{1,3}(?:,\d{2,3})*,\d{3})(?:\.(\d+))?$/.exec(raw);
  if (!m) return null;
  const [, minus, sign, whole, fraction = ''] = m;
  const grouping = whole!.includes(',');
  if (grouping && !commaThousands) return null;
  const digits = whole!.replaceAll(',', '');
  // 007 is a code, and a 16-digit number would lose digits: keep both as text.
  if ((digits.length > 1 && digits[0] === '0') || digits.length + fraction.length > 15) return null;
  const value = Number(`${digits}.${fraction || 0}`);
  return { value: minus === '-' ? -value : value, decimals: fraction.length, grouping, sign: sign! };
}

function readColumn(key: string, header: string, cells: string[], commaThousands: boolean) {
  const numbers: Array<ParsedNumber | undefined> = [];
  let first: ParsedNumber | undefined;
  let decimals = 0;
  let grouping = false;
  for (const raw of cells) {
    if (raw === '') { numbers.push(undefined); continue; }
    const n = parseNumber(raw, commaThousands);
    if (!n || (first && n.sign !== first.sign)) { first = undefined; break; }
    first ??= n;
    decimals = Math.max(decimals, n.decimals);
    grouping ||= n.grouping;
    numbers.push(n);
  }
  if (!first) {
    const column: CsvColumn = { key, header, type: 'text' };
    return { column, values: cells.map((c) => (c === '' ? undefined : c)) };
  }
  const currency = CURRENCIES[first.sign];
  const column: CsvColumn = { key, header, type: 'number', decimals, grouping, ...(currency && { currency }) };
  return { column, values: numbers.map((n) => n?.value) };
}

export function parseCsv(input: string): CsvTable {
  if (input.length > MAX_TEXT_LENGTH) {
    throw new CsvError('That is more than 10 MB of text, which is too much for this page. Try fewer rows.');
  }
  const text = input.replace(/^\uFEFF/, '');
  const delimiter = detectDelimiter(text);
  const [headers, ...body] = parseRecords(text, delimiter);
  if (!headers) throw new CsvError('There is nothing to show yet. Paste some rows or choose a file.');
  if (body.length === 0) {
    throw new CsvError('Only one row was found. The first row is used for column names, so add at least one more.');
  }
  const width = body.reduce((max, r) => Math.max(max, r.length), headers.length);
  if (width > MAX_COLUMNS) throw new CsvError(`That has ${width} columns. This page takes up to ${MAX_COLUMNS}.`);

  const used = new Set(['rowId']);
  const rows = body.map((_, i) => ({ rowId: String(i + 1) }) as CsvRow);
  const columns: CsvColumn[] = [];
  for (let c = 0; c < width; c++) {
    const cells = body.map((r) => r[c] ?? '');
    const header = headers[c] || `Column ${c + 1}`;
    // A trailing delimiter on every line makes an empty, unnamed column.
    if (!headers[c] && cells.every((v) => v === '')) continue;
    const { column, values } = readColumn(makeKey(header, c, used), header, cells, delimiter !== ';');
    columns.push(column);
    values.forEach((v, i) => { if (v !== undefined) rows[i]![column.key] = v; });
  }
  return { columns, rows };
}
