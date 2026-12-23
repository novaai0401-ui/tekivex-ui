// What the person chose to show, and the grid columns that follow from it.
import type { DataGridColumn } from 'tekivex-ui';
import type { CsvRow, CsvTable, NumberColumn } from './parse';

export type TotalKind = 'sum' | 'avg';

export interface GridConfig {
  groupBy: string[];
  totals: string[];
  totalKind: TotalKind;
  pinFirst: boolean;
  filters: boolean;
}

/** Numbers that name something, so adding them up means nothing. */
const NOT_A_QUANTITY = /(^|[^a-z])(id|no|nr|number|code|zip|postcode|phone|year|month|day|rank|lat|lng|latitude|longitude)([^a-z]|$)/i;

export function defaultConfig({ columns, rows }: CsvTable): GridConfig {
  const groupable = columns.find((c) => {
    if (c.type !== 'text') return false;
    const distinct = new Set(rows.map((r) => r[c.key])).size;
    return distinct >= 2 && distinct <= 20 && distinct <= rows.length / 2;
  });
  return {
    groupBy: groupable ? [groupable.key] : [],
    totals: columns.filter((c) => c.type === 'number' && !NOT_A_QUANTITY.test(c.header)).map((c) => c.key),
    totalKind: 'sum',
    pinFirst: false,
    filters: false,
  };
}

/** Rebuilds a config from a link, keeping only what this table has. */
export function cleanConfig(raw: unknown, table: CsvTable): GridConfig {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const keys = (value: unknown, allowed: string[]) =>
    Array.isArray(value) ? [...new Set(value)].filter((k): k is string => allowed.includes(k as string)) : [];
  return {
    groupBy: keys(c.groupBy, table.columns.map((x) => x.key)).slice(0, 2),
    totals: keys(c.totals, table.columns.filter((x) => x.type === 'number').map((x) => x.key)),
    totalKind: c.totalKind === 'avg' ? 'avg' : 'sum',
    pinFirst: c.pinFirst === true,
    filters: c.filters === true,
  };
}

/** `toLocaleString` options that show a value the way the source wrote it. */
export function numberFormat(col: NumberColumn, kind?: TotalKind): Intl.NumberFormatOptions {
  return {
    ...(col.currency ? { style: 'currency', currency: col.currency } : !col.grouping && { useGrouping: false }),
    minimumFractionDigits: col.decimals,
    maximumFractionDigits: kind === 'avg' ? Math.max(col.decimals, 2) : col.decimals,
  };
}

export function total(rows: CsvRow[], key: string, kind: TotalKind): number | undefined {
  let sum = 0;
  let count = 0;
  for (const row of rows) {
    const v = row[key];
    if (typeof v === 'number') { sum += v; count++; }
  }
  return count === 0 ? undefined : kind === 'avg' ? sum / count : sum;
}

export function gridColumns(table: CsvTable, config: GridConfig): DataGridColumn<CsvRow>[] {
  return table.columns.map((col, i) => {
    const out: DataGridColumn<CsvRow> = {
      key: col.key,
      header: col.header,
      sortable: true,
      ...(i === 0 && config.pinFirst && { pinned: 'left' as const, width: 200 }),
    };
    if (col.type === 'text') return out;
    const format = numberFormat(col);
    out.align = 'right';
    out.renderCell = (v?: number) => v?.toLocaleString('en-US', format) ?? '';
    if (config.groupBy.length > 0 && config.totals.includes(col.key)) {
      const totalFormat = numberFormat(col, config.totalKind);
      out.aggregate = (rows) => total(rows, col.key, config.totalKind)?.toLocaleString('en-US', totalFormat) ?? '';
    }
    return out;
  });
}
