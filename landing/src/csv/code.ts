// The component a person copies. It must compile and look like the live grid.
import { numberFormat, type GridConfig } from './config';
import type { CsvTable } from './parse';

/** Up to this many rows are written into the code; more go in data.json. */
export const INLINE_ROWS = 20;

const literal = (value: unknown): string => {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(literal).join(', ')}]`;
  const entries = Object.entries(value);
  return entries.length === 0 ? '{}' : `{ ${entries.map(([k, v]) => `${k}: ${literal(v)}`).join(', ')} }`;
};

export function generateCode(table: CsvTable, config: GridConfig): string {
  const inline = table.rows.length <= INLINE_ROWS;
  const grouped = config.groupBy.length > 0;
  let usesTotal = false;

  const columns = table.columns.map((col, i) => {
    const parts = [`key: ${literal(col.key)}`, `header: ${literal(col.header)}`, 'sortable: true'];
    if (i === 0 && config.pinFirst) parts.push(`pinned: 'left'`, 'width: 200');
    if (col.type === 'text') return `  { ${parts.join(', ')} },`;
    parts.push(`align: 'right'`);
    const lines = [
      parts.join(', '),
      `renderCell: (v?: number) => v?.toLocaleString('en-US', ${literal(numberFormat(col))}) ?? ''`,
    ];
    if (grouped && config.totals.includes(col.key)) {
      usesTotal = true;
      lines.push(
        `aggregate: (rows) => total(rows, ${literal(col.key)})?.toLocaleString('en-US', ${literal(numberFormat(col, config.totalKind))}) ?? ''`,
      );
    }
    return `  {\n${lines.map((l) => `    ${l},`).join('\n')}\n  },`;
  });

  const out = [
    `import { ThemeProvider, TkxDataGrid, auroraLight, type DataGridColumn } from 'tekivex-ui';`,
    `import 'tekivex-ui/styles';`,
    ...(inline ? [] : [`import data from './data.json';`]),
    '',
    'interface Row {',
    '  rowId: string;',
    ...table.columns.map((c) => `  ${c.key}?: ${c.type === 'number' ? 'number' : 'string'};`),
    '}',
    '',
    ...(inline
      ? ['const rows: Row[] = [', ...table.rows.map((r) => `  ${literal(r)},`), '];']
      : ['const rows: Row[] = data;']),
    '',
  ];
  if (usesTotal) {
    out.push(
      `// ${config.totalKind === 'avg' ? 'Average' : 'Sum'} of a group's values, skipping blank cells.`,
      'const total = (group: Row[], key: keyof Row): number | undefined => {',
      `  const values = group.map((r) => r[key]).filter((v): v is number => typeof v === 'number');`,
      '  if (values.length === 0) return undefined;',
      config.totalKind === 'avg'
        ? '  return values.reduce((a, b) => a + b, 0) / values.length;'
        : '  return values.reduce((a, b) => a + b, 0);',
      '};',
      '',
    );
  }
  out.push(
    'const columns: DataGridColumn<Row>[] = [',
    ...columns,
    '];',
    '',
    'export default function DataTable() {',
    '  return (',
    '    <ThemeProvider theme={auroraLight}>',
    '      <TkxDataGrid',
    '        data={rows}',
    '        columns={columns}',
    '        rowKey="rowId"',
    ...(grouped ? [`        groupBy={${literal(config.groupBy)}}`] : []),
    ...(config.filters ? ['        showFilters'] : []),
    '        maxHeight={480}',
    '        stickyHeader',
    '      />',
    '    </ThemeProvider>',
    '  );',
    '}',
    '',
  );
  return out.join('\n');
}
