# TekiVex UI

**A free React data grid with row grouping, totals, tree rows and pinned columns.** MIT licensed, no paid tier, no runtime dependencies.

Part of TekiVex UI, a free React library with [180+ other components](https://www.tekivex.com/ui/components/).

[![npm version](https://img.shields.io/npm/v/tekivex-ui?label=tekivex-ui&logo=npm)](https://www.npmjs.com/package/tekivex-ui)
[![CI](https://github.com/novaai0401-ui/tekivex-ui/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/novaai0401-ui/tekivex-ui/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://github.com/novaai0401-ui/tekivex-ui/blob/master/LICENSE)

![A grid of 10,000 orders grouped by region and product, with unit and amount totals for each group](https://raw.githubusercontent.com/novaai0401-ui/tekivex-ui/master/docs/images/data-grid.png)

**[Paste a CSV and get a working grid](https://www.tekivex.com/ui/csv-to-grid/)** · [Live demo](https://www.tekivex.com/ui/) · [Grid docs](https://www.tekivex.com/ui/components/data-grid/) · [Compare with MUI X and AG Grid](https://www.tekivex.com/ui/mui-data-grid-alternative/)

## Install

```bash
npm install tekivex-ui
```

Works with React 18 and 19. Starting a new project? Run `npx create-tekivex-app@latest my-app`.

## Use it

Rows grouped by region, with a total for each group:

```tsx
import { ThemeProvider, TkxDataGrid, type DataGridColumn } from 'tekivex-ui';
import 'tekivex-ui/styles';

const rows = [
  { id: 1, region: 'Europe', customer: 'Acorn', amount: 1200 },
  { id: 2, region: 'Europe', customer: 'Birch', amount: 800 },
  { id: 3, region: 'Americas', customer: 'Cedar', amount: 450 },
];

const columns: DataGridColumn[] = [
  { key: 'region', header: 'Region', sortable: true },
  { key: 'customer', header: 'Customer', sortable: true },
  { key: 'amount', header: 'Amount', align: 'right', aggregate: 'sum' },
];

export function App() {
  return (
    <ThemeProvider mode="auto">
      <TkxDataGrid data={rows} rowKey="id" columns={columns} groupBy="region" />
    </ThemeProvider>
  );
}

export default App;
```

`mode="auto"` follows the user's light or dark setting. To get this code for your own data, [paste a CSV](https://www.tekivex.com/ui/csv-to-grid/).

## What you get

| Feature | TekiVex UI | MUI X | AG Grid |
|---|---|---|---|
| Row grouping | Yes | Premium | Enterprise |
| Totals and averages per group | Yes | Premium | Enterprise |
| Tree rows | Yes | Pro | Enterprise |
| Pinned columns | Yes | Pro | Yes |
| Load more rows on scroll | Yes | Pro | Yes |
| Filter several columns at once | Yes, by text | Pro | Yes |
| All rows without paging | Yes | Pro | Yes |
| Cell editing | Yes | Yes | Yes |
| CSV export | Yes | Yes | Yes |
| Number and date filters | No | Yes | Yes |
| Sort by several columns | No | Pro | Yes |
| Drag columns to reorder | No | Pro | Yes |
| Expandable detail panels | No | Pro | Enterprise |
| Excel export | No | Premium | Enterprise |
| Paste from a spreadsheet | No | Premium | Enterprise |
| Pivoting | No | Premium | Enterprise |

"Yes" means included in the free version; the other words are the paid plan you need. Checked in December 2026 against tekivex-ui 5.3.1, MUI X 9.20.0 and AG Grid 37.0.0.

- **Fast with many rows:** only the rows on screen are drawn. 10,000 grouped rows appear in about 0.1 seconds (measured in Chromium).
- **Small:** about 23 KB gzipped for an app that uses only the grid, not counting React.
- **Accessible:** full keyboard navigation and ARIA grid roles, tested in Chromium, Firefox and WebKit. We work to WCAG 2.1 AA. No outside audit has been done yet; our own is [published in full](https://github.com/novaai0401-ui/tekivex-ui/blob/master/docs/A11Y-AUDIT.md#status).

## The rest of the library

The package also has 180+ other components (forms, dialogs, charts, media and more), themes, and right-to-left and translation support. You only ship what you import. See the [component docs](https://www.tekivex.com/ui/components/) or the [library reference](https://github.com/novaai0401-ui/tekivex-ui/blob/master/docs/library.md).

## When to pick something else

- **To stay inside MUI's design system, free:** Material React Table. It is MIT licensed, built on MUI, and includes row grouping. Its latest release is from March 2025.
- **A free grid with more features, but no grouping:** AG Grid Community. It has sorting by several columns, column dragging and richer filters.
- **Full control of the markup:** TanStack Table. It gives you the logic, grouping included, and you build the interface.
- **Excel export, pivoting, paid support or a long track record:** MUI X or AG Grid Enterprise. We don't match them there.

Moving from MUI X? The [comparison page](https://www.tekivex.com/ui/mui-data-grid-alternative/) shows the same grid before and after, with a table of matching props.

## Project status

- **Small team.** Weigh that as you would for any library with few maintainers.
- **Stable within 5.x.** Breaking changes come only in major versions, each with a migration guide ([versioning](https://github.com/novaai0401-ui/tekivex-ui/blob/master/VERSIONING.md), [changelog](https://github.com/novaai0401-ui/tekivex-ui/blob/master/CHANGELOG.md)).
- **6.0 is planned for March 2027 and will need React 19.** 5.x gets security fixes for 6 months after that ([how to prepare](https://github.com/novaai0401-ui/tekivex-ui/blob/master/docs/migrations/v5-to-v6.md)).
- **Releases can be verified.** They are published from GitHub with npm provenance and a list of contents (SBOM). There is also a [threat model](https://github.com/novaai0401-ui/tekivex-ui/blob/master/docs/SECURITY-THREAT-MODEL.md).

## Help and feedback

Something broken or missing? [Open an issue](https://github.com/novaai0401-ui/tekivex-ui/issues). "I didn't use it because…" is just as useful as a bug report.

Report security problems privately, as described in [SECURITY.md](https://github.com/novaai0401-ui/tekivex-ui/blob/master/SECURITY.md). To contribute, see [CONTRIBUTING.md](https://github.com/novaai0401-ui/tekivex-ui/blob/master/CONTRIBUTING.md).

## License

[MIT](https://github.com/novaai0401-ui/tekivex-ui/blob/master/LICENSE)
