// ─────────────────────────────────────────────────────────────────────────────
// GridHome — the whole homepage: one message (a free React data grid with the
// features MUI X charges for), one live grid, one comparison, a short list of
// what else is in the package, one snippet.
//
// The comparison is about a named competitor, so every row must stay checkable.
// Source: the published npm packages @mui/x-data-grid, -pro and -premium at the
// version in MUI_VERSION (which package ships the feature hook, and which props
// DataGrid forces off in useDataGridProps). Re-check when bumping the version.
// ─────────────────────────────────────────────────────────────────────────────

import { useMemo, useState } from 'react';
import { TkxDataGrid, type DataGridColumn } from 'tekivex-ui';
import { withBase } from '../base';
import COMPONENT_GROUPS from '../component-groups.json';

const MUI_VERSION = '9.20.0';
const CHECKED = 'December 2026';
const REPO = 'https://github.com/novaai0401-ui/tekivex-ui';

interface Order {
  id: string;
  region: string;
  product: string;
  customer: string;
  units: number;
  amount: number;
}

const REGIONS = ['Americas', 'Asia Pacific', 'Europe', 'Middle East'];
const PRODUCTS = ['Gateway', 'Monitor', 'Sensor', 'Switch', 'Terminal'];
const CUSTOMERS = ['Acorn', 'Birch', 'Cedar', 'Dune', 'Ember', 'Fjord', 'Grove', 'Harbor'];
const ROWS = 10_000;

const ORDERS: Order[] = Array.from({ length: ROWS }, (_, i) => {
  const units = 1 + ((i * 7) % 40);
  return {
    id: String(i),
    region: REGIONS[(i * 13) % 17 % REGIONS.length]!,
    product: PRODUCTS[(i * 11) % 23 % PRODUCTS.length]!,
    customer: `${CUSTOMERS[i % CUSTOMERS.length]} ${100 + (i % 900)}`,
    units,
    amount: units * (20 + ((i * 31) % 180)),
  };
});

const usd = (n: number) => `$${n.toLocaleString('en-US')}`;

const COLUMNS: DataGridColumn<Order>[] = [
  { key: 'region', header: 'Region', pinned: 'left', width: 210, sortable: true, filterable: true },
  { key: 'product', header: 'Product', width: 150, sortable: true, filterable: true },
  { key: 'customer', header: 'Customer', width: 170, sortable: true, filterable: true },
  { key: 'units', header: 'Units', width: 110, align: 'right', sortable: true, aggregate: 'sum' },
  {
    key: 'amount',
    header: 'Amount',
    width: 150,
    align: 'right',
    sortable: true,
    renderCell: (v: number) => usd(v),
    aggregate: (rows) => usd(rows.reduce((sum, r) => sum + r.amount, 0)),
  },
];

const GROUPINGS = [
  { label: 'Region and product', groupBy: ['region', 'product'] },
  { label: 'Region', groupBy: ['region'] },
  { label: 'No grouping', groupBy: undefined },
];

const COMPARISON: Array<{ feature: string; mui: string }> = [
  { feature: 'Row grouping', mui: 'Premium' },
  { feature: 'Totals and averages per group', mui: 'Premium' },
  { feature: 'Tree rows', mui: 'Pro' },
  { feature: 'Pinned columns', mui: 'Pro' },
  { feature: 'Load more rows on scroll', mui: 'Pro' },
  { feature: 'Filter several columns at once', mui: 'Pro' },
];

const SNIPPET = `import { ThemeProvider, TkxDataGrid, auroraLight } from 'tekivex-ui';
import 'tekivex-ui/styles';

<ThemeProvider theme={auroraLight}>
  <TkxDataGrid
    data={orders}
    rowKey="id"
    groupBy={['region', 'product']}
    maxHeight={440}
    columns={[
      { key: 'region', header: 'Region', pinned: 'left' },
      { key: 'product', header: 'Product' },
      { key: 'amount', header: 'Amount', aggregate: 'sum' },
    ]}
  />
</ThemeProvider>`;

export function GridHome() {
  const [grouping, setGrouping] = useState(0);
  const { groupBy } = GROUPINGS[grouping]!;
  // The grid reads its starting expansion once, so remount per grouping.
  const expanded = useMemo(() => (groupBy ? [REGIONS[0]!] : undefined), [groupBy]);

  return (
    <div className="grid-home">
      <section aria-labelledby="home-heading">
        <h1 id="home-heading">The React data grid with row grouping, tree rows and pinned columns. Free.</h1>
        <p className="grid-home-lead">
          MUI X charges for these. TekiVex UI is MIT licensed, has no paid tier and adds no runtime
          dependencies.
        </p>
        <p className="grid-home-part-of">
          Part of TekiVex UI, a free React library with{' '}
          <a href="#more-heading">180+ other components</a>.
        </p>
        <div className="grid-home-actions">
          <code className="grid-home-install">npm install tekivex-ui</code>
          <a className="grid-home-primary" href={withBase('/components/data-grid/')}>Read the grid docs</a>
          <a className="grid-home-secondary" href={REPO}>View source</a>
        </div>
      </section>

      <section aria-labelledby="demo-heading">
        <h2 id="demo-heading">Try it: {ROWS.toLocaleString('en-US')} rows, live</h2>
        <div className="grid-home-groupings" role="group" aria-label="Group rows by">
          <span aria-hidden="true">Group by</span>
          {GROUPINGS.map((g, i) => (
            <button key={g.label} type="button" aria-pressed={i === grouping} onClick={() => setGrouping(i)}>
              {g.label}
            </button>
          ))}
        </div>
        <TkxDataGrid
          key={grouping}
          columns={COLUMNS}
          data={ORDERS}
          rowKey="id"
          groupBy={groupBy}
          defaultExpandedGroups={expanded}
          maxHeight={440}
          stickyHeader
          showExport
          exportFileName="orders"
        />
        <p>
          <a href={withBase('/csv-to-grid/')}>Try it with your own data</a>: paste a CSV, then share the grid or
          copy its code.
        </p>
      </section>

      <section aria-labelledby="compare-heading">
        <h2 id="compare-heading">What you would pay MUI X for</h2>
        <div className="grid-home-scroll" role="group" aria-label="Comparison table" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th scope="col">Feature</th>
                <th scope="col">TekiVex UI</th>
                <th scope="col">MUI X plan needed</th>
              </tr>
            </thead>
            <tbody>
              {COMPARISON.map((row) => (
                <tr key={row.feature}>
                  <th scope="row">{row.feature}</th>
                  <td>Free</td>
                  <td>{row.mui}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          <strong>Choose MUI X if you need</strong> column reordering, sorting by several columns at once, Excel
          export, clipboard paste or expandable detail panels. Our grid does not have these yet. MUI X also
          has far more production use than we do.{' '}
          <a href={withBase('/mui-data-grid-alternative/')}>Full comparison and how to move a grid over</a>.
        </p>
        <p className="grid-home-note">
          Checked against the @mui/x-data-grid {MUI_VERSION} npm packages, {CHECKED}. Something wrong?{' '}
          <a href={`${REPO}/issues`}>Tell us</a>.
        </p>
      </section>

      <section aria-labelledby="more-heading">
        <h2 id="more-heading">Also in the package</h2>
        <p className="grid-home-more-intro">
          The same install gives you 180+ other components. You only ship the ones you import.
        </p>
        <ul className="grid-home-groups">
          {COMPONENT_GROUPS.map((group) => (
            <li key={group.name}>
              <h3>{group.name}</h3>
              <p>{group.summary}</p>
              <ul>
                {group.links.map((link) => (
                  <li key={link.path}><a href={withBase(link.path)}>{link.label}</a></li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
        <p><a href={withBase('/components/')}>See all components</a>.</p>
      </section>

      <section aria-labelledby="code-heading">
        <h2 id="code-heading">The code</h2>
        <pre tabIndex={0} aria-label="Example: a grouped data grid"><code>{SNIPPET}</code></pre>
        <p>
          New to the library? <a href={withBase('/getting-started/')}>Get started</a>.
        </p>
      </section>

      <style>{`
        .grid-home { max-width: 1080px; margin: 0 auto; padding: 72px 24px 96px; color: #1f2937; line-height: 1.6; }
        .grid-home > section + section { margin-top: 72px; }
        .grid-home h1 { font-size: clamp(2rem, 4.6vw, 3.25rem); line-height: 1.1; letter-spacing: -0.03em; font-weight: 800; color: #0a0a0f; max-width: 19em; margin: 0 0 20px; text-wrap: balance; }
        .grid-home h2 { font-size: clamp(1.4rem, 2.6vw, 1.9rem); line-height: 1.2; letter-spacing: -0.02em; font-weight: 700; color: #0a0a0f; margin: 0 0 20px; }
        .grid-home p { max-width: 68ch; margin: 20px 0 0; }
        .grid-home .grid-home-lead { font-size: 18px; margin: 0; }
        .grid-home .grid-home-part-of { margin: 8px 0 28px; }
        .grid-home #more-heading { scroll-margin-top: 96px; }
        .grid-home .grid-home-more-intro { margin: 0 0 24px; }
        .grid-home-groups { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 32px; }
        .grid-home-groups, .grid-home-groups ul { list-style: none; margin: 0; padding: 0; }
        .grid-home h3 { font-size: 17px; line-height: 1.3; font-weight: 700; color: #0a0a0f; margin: 0; }
        .grid-home .grid-home-groups p { margin: 4px 0 8px; font-size: 15px; color: #4b5563; }
        .grid-home-groups ul a { display: inline-block; padding: 4px 0; color: #0f766e; text-decoration: underline; }
        .grid-home p a { color: #0f766e; text-decoration: underline; }
        .grid-home-actions, .grid-home-groupings { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
        .grid-home-actions > * { display: inline-flex; align-items: center; min-height: 44px; padding: 0 20px; border-radius: 8px; border: 1px solid #d1d5db; font-size: 15px; font-weight: 600; text-decoration: none; }
        .grid-home-install { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-weight: 500; background: #f3f4f6; color: #1f2937; }
        .grid-home-primary { background: #0f766e; border-color: #0f766e; color: #fff; }
        .grid-home-secondary { background: #fff; color: #1f2937; }
        .grid-home-primary:hover { background: #115e59; }
        .grid-home-secondary:hover { background: #f9fafb; }
        .grid-home-groupings { gap: 8px; margin-bottom: 16px; font-size: 14px; }
        .grid-home-groupings button { min-height: 36px; padding: 0 14px; border-radius: 8px; border: 1px solid #d1d5db; background: #fff; color: #1f2937; font: inherit; cursor: pointer; }
        .grid-home-groupings button[aria-pressed="true"] { background: #0f766e; border-color: #0f766e; color: #fff; }
        .grid-home a:focus-visible, .grid-home button:focus-visible, .grid-home pre:focus-visible, .grid-home-scroll:focus-visible { outline: 3px solid #0f766e; outline-offset: 2px; }
        .grid-home-scroll { overflow-x: auto; }
        .grid-home-scroll table { width: 100%; border-collapse: collapse; background: #fff; }
        .grid-home-scroll th, .grid-home-scroll td { text-align: left; padding: 12px 16px; border-bottom: 1px solid #e5e7eb; }
        .grid-home-scroll thead th { font-size: 14px; color: #374151; }
        .grid-home-scroll tbody th { font-weight: 500; }
        .grid-home-scroll tbody td:nth-child(2) { font-weight: 700; color: #0f766e; }
        .grid-home .grid-home-note { font-size: 14px; color: #4b5563; }
        .grid-home pre { margin: 0; padding: 20px; overflow-x: auto; border-radius: 10px; border: 1px solid #e5e7eb; background: #f9fafb; color: #1f2937; font-size: 14px; line-height: 1.6; }
      `}</style>
    </div>
  );
}
