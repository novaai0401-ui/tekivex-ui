import { TkxDataGrid, type DataGridColumn } from 'tekivex-ui';

const rows = [
  { id: 1, region: 'Europe', customer: 'Acorn', amount: 1200 },
  { id: 2, region: 'Europe', customer: 'Birch', amount: 800 },
  { id: 3, region: 'Americas', customer: 'Cedar', amount: 450 },
];

const columns: DataGridColumn[] = [
  { key: 'region', header: 'Region', width: 180, sortable: true },
  { key: 'customer', header: 'Customer', width: 180, sortable: true },
  { key: 'amount', header: 'Amount', align: 'right', width: 140, sortable: true, aggregate: 'sum' },
];

export function Orders() {
  return <TkxDataGrid data={rows} rowKey="id" columns={columns} groupBy="region" />;
}
