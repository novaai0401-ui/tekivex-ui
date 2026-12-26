import{t as e}from"./use-page-meta-emPfzfQT.js";import{n as t,r as n}from"./index-DrSal74L.js";import{c as r}from"./vendor-react-7HhRE06h.js";var i={versions:{tekivex:`5.3.1`,mui:`9.20.0`,ag:`37.0.0`,checked:`December 2026`},features:[{feature:`Row grouping`,tekivex:`Yes`,mui:`Premium`,ag:`Enterprise`},{feature:`Totals and averages per group`,tekivex:`Yes`,mui:`Premium`,ag:`Enterprise`},{feature:`Tree rows`,tekivex:`Yes`,mui:`Pro`,ag:`Enterprise`},{feature:`Pinned columns`,tekivex:`Yes`,mui:`Pro`,ag:`Yes`},{feature:`Load more rows on scroll`,tekivex:`Yes`,mui:`Pro`,ag:`Yes`},{feature:`Filter several columns at once`,tekivex:`Yes, by text`,mui:`Pro`,ag:`Yes`},{feature:`All rows without paging`,tekivex:`Yes`,mui:`Pro`,ag:`Yes`},{feature:`Cell editing`,tekivex:`Yes`,mui:`Yes`,ag:`Yes`},{feature:`CSV export`,tekivex:`Yes`,mui:`Yes`,ag:`Yes`},{feature:`Number and date filters`,tekivex:`No`,mui:`Yes`,ag:`Yes`},{feature:`Sort by several columns`,tekivex:`No`,mui:`Pro`,ag:`Yes`},{feature:`Drag columns to reorder`,tekivex:`No`,mui:`Pro`,ag:`Yes`},{feature:`Expandable detail panels`,tekivex:`No`,mui:`Pro`,ag:`Enterprise`},{feature:`Excel export`,tekivex:`No`,mui:`Premium`,ag:`Enterprise`},{feature:`Paste from a spreadsheet`,tekivex:`No`,mui:`Premium`,ag:`Enterprise`},{feature:`Pivoting`,tekivex:`No`,mui:`Premium`,ag:`Enterprise`}],alternatives:[{need:`To stay inside MUI's design system, free`,pick:`Material React Table. It is MIT licensed, built on MUI, and includes row grouping. Its latest release is from March 2025.`},{need:`A free grid with more features, but no grouping`,pick:`AG Grid Community. It has sorting by several columns, column dragging and richer filters.`},{need:`Full control of the markup`,pick:`TanStack Table. It gives you the logic, grouping included, and you build the interface.`},{need:`Excel export, pivoting, paid support or a long track record`,pick:`MUI X or AG Grid Enterprise. We don't match them there.`},{need:`Grouping, totals, tree rows and pinned columns, free and with no extra dependencies`,pick:`TekiVex UI.`}],mapping:[{mui:`rows`,tekivex:`data`,note:``},{mui:`getRowId`,tekivex:`rowKey`,note:`Required. A field name, or a function that returns a string.`},{mui:`columns[].field`,tekivex:`columns[].key`,note:``},{mui:`columns[].headerName`,tekivex:`columns[].header`,note:`Required.`},{mui:`columns[].valueFormatter`,tekivex:`columns[].renderCell`,note:`Receives (value, row). Sorting, filtering and CSV export still use the raw value.`},{mui:`columns[].valueGetter`,tekivex:`None`,note:`Add the computed value to each row before passing data.`},{mui:`columns[].flex`,tekivex:`None`,note:`Use width, or leave it out.`},{mui:`rowGrouping model`,tekivex:`groupBy`,note:`A column key, or a list of keys for nested groups.`},{mui:`aggregation model`,tekivex:`columns[].aggregate`,note:`sum, avg, min, max, count (MUI's size), or your own function. Totals skip renderCell, so use a function to format them.`},{mui:`pinnedColumns`,tekivex:`columns[].pinned`,note:`'left' or 'right', set on the column.`},{mui:`treeData + getTreeDataPath`,tekivex:`childRowsKey`,note:`Rows must be nested, not flat paths. Mark one column with tree: true.`},{mui:`checkboxSelection`,tekivex:`selectable`,note:`You hold the selection: pass selectedRows and onSelectionChange.`},{mui:`processRowUpdate`,tekivex:`onCellEdit`,note:`Mark columns editable. It is called per cell; update your own data in it.`},{mui:`onRowsScrollEnd`,tekivex:`onLoadMore`,note:`Set hasMore while there are more rows.`},{mui:`Sorting and filtering, on by default`,tekivex:`Off by default`,note:`Set sortable and showFilters on the grid, or sortable and filterable per column.`}]},a=r(),o=[{id:1,region:`Europe`,customer:`Acorn`,amount:1200},{id:2,region:`Europe`,customer:`Birch`,amount:800},{id:3,region:`Americas`,customer:`Cedar`,amount:450}],s=[{key:`region`,header:`Region`,width:180,sortable:!0},{key:`customer`,header:`Customer`,width:180,sortable:!0},{key:`amount`,header:`Amount`,align:`right`,width:140,sortable:!0,aggregate:`sum`}];function c(){return a.jsx(n,{data:o,rowKey:`id`,columns:s,groupBy:`region`})}var l=`import { TkxDataGrid, type DataGridColumn } from 'tekivex-ui';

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
`,u=`import { DataGridPremium, type GridColDef } from '@mui/x-data-grid-premium';

const rows = [
  { id: 1, region: 'Europe', customer: 'Acorn', amount: 1200 },
  { id: 2, region: 'Europe', customer: 'Birch', amount: 800 },
  { id: 3, region: 'Americas', customer: 'Cedar', amount: 450 },
];

const columns: GridColDef[] = [
  { field: 'region', headerName: 'Region', width: 180 },
  { field: 'customer', headerName: 'Customer', width: 180 },
  { field: 'amount', headerName: 'Amount', type: 'number', width: 140 },
];

export function Orders() {
  return (
    <DataGridPremium
      rows={rows}
      columns={columns}
      initialState={{
        rowGrouping: { model: ['region'] },
        aggregation: { model: { amount: 'sum' } },
      }}
    />
  );
}
`,{versions:d}=i;function f({label:e,head:t,children:n}){return a.jsx(`div`,{className:`mga-scroll`,role:`group`,"aria-label":e,tabIndex:0,children:a.jsxs(`table`,{children:[a.jsx(`thead`,{children:a.jsx(`tr`,{children:t.map(e=>a.jsx(`th`,{scope:`col`,children:e},e))})}),a.jsx(`tbody`,{children:n})]})})}function p(){return e(`Free MUI X Data Grid alternative with row grouping | TekiVex UI`,`What MUI X and AG Grid charge for, what TekiVex UI includes for free, what it lacks, and how to move a grid over.`),a.jsxs(`div`,{className:`mga`,children:[a.jsx(`h1`,{children:`A free alternative to MUI X’s paid data grid`}),a.jsx(`p`,{className:`mga-lead`,children:`Row grouping needs MUI X Premium or AG Grid Enterprise. In TekiVex UI it is free, along with group totals, tree rows and pinned columns. It is also a much younger grid, and it lacks things they have. Both sides are below.`}),a.jsxs(`section`,{"aria-labelledby":`mga-pick`,children:[a.jsx(`h2`,{id:`mga-pick`,children:`Which grid should you pick?`}),a.jsx(f,{label:`Which grid to pick`,head:[`If you want`,`Pick`],children:i.alternatives.map(e=>a.jsxs(`tr`,{children:[a.jsx(`th`,{scope:`row`,children:e.need}),a.jsx(`td`,{children:e.pick})]},e.need))})]}),a.jsxs(`section`,{"aria-labelledby":`mga-features`,children:[a.jsx(`h2`,{id:`mga-features`,children:`Feature by feature`}),a.jsx(`p`,{children:`“Yes” means it is in the free version. A plan name means you need that paid plan.`}),a.jsx(f,{label:`Feature comparison`,head:[`Feature`,`TekiVex UI`,`MUI X`,`AG Grid`],children:i.features.map(e=>a.jsxs(`tr`,{children:[a.jsx(`th`,{scope:`row`,children:e.feature}),a.jsx(`td`,{children:e.tekivex}),a.jsx(`td`,{children:e.mui}),a.jsx(`td`,{children:e.ag})]},e.feature))}),a.jsxs(`p`,{className:`mga-note`,children:[`Checked in `,d.checked,` against the npm packages: tekivex-ui `,d.tekivex,`, MUI X`,` `,d.mui,` and AG Grid `,d.ag,`. MUI’s free grid shows at most 100 rows per page. For prices, see `,a.jsx(`a`,{href:`https://mui.com/pricing/`,children:`MUI`}),` and`,` `,a.jsx(`a`,{href:`https://www.ag-grid.com/license-pricing/`,children:`AG Grid`}),`. Something wrong?`,` `,a.jsx(`a`,{href:`https://github.com/novaai0401-ui/tekivex-ui/issues`,children:`Tell us`}),`.`]})]}),a.jsxs(`section`,{"aria-labelledby":`mga-move`,children:[a.jsx(`h2`,{id:`mga-move`,children:`Moving a grid over`}),a.jsx(`h3`,{children:`Before: MUI X Premium`}),a.jsx(`pre`,{tabIndex:0,"aria-label":`Code before, using MUI X Premium`,children:a.jsx(`code`,{children:u.trim()})}),a.jsx(`h3`,{children:`After: TekiVex UI`}),a.jsx(`pre`,{tabIndex:0,"aria-label":`Code after, using TekiVex UI`,children:a.jsx(`code`,{children:l.trim()})}),a.jsx(`h3`,{children:`The result, running here`}),a.jsx(c,{}),a.jsxs(`p`,{children:[`Install it with `,a.jsx(`code`,{children:`npm install tekivex-ui`}),` and import `,a.jsx(`code`,{children:`tekivex-ui/styles`}),` once. You can move one grid at a time: it runs next to MUI in the same app. It has its own look, so set its`,` `,a.jsx(`a`,{href:t(`/themes/`),children:`theme`}),` to match yours.`]})]}),a.jsxs(`section`,{"aria-labelledby":`mga-map`,children:[a.jsx(`h2`,{id:`mga-map`,children:`What each MUI setting becomes`}),a.jsx(f,{label:`MUI settings and their TekiVex UI equivalents`,head:[`MUI X`,`TekiVex UI`,`What to know`],children:i.mapping.map(e=>a.jsxs(`tr`,{children:[a.jsx(`th`,{scope:`row`,children:e.mui}),a.jsx(`td`,{children:e.tekivex}),a.jsx(`td`,{children:e.note})]},e.mui))})]}),a.jsxs(`section`,{"aria-labelledby":`mga-try`,children:[a.jsx(`h2`,{id:`mga-try`,children:`Try it with your own data`}),a.jsxs(`p`,{children:[a.jsx(`a`,{href:t(`/csv-to-grid/`),children:`Paste a CSV`}),` to get a working grid and its code. If something you need is missing, `,a.jsx(`a`,{href:`https://github.com/novaai0401-ui/tekivex-ui/issues`,children:`open an issue`}),`. That is how we decide what to build next.`]})]}),a.jsx(`style`,{children:`
        .mga { max-width: 960px; margin: 0 auto; padding: 72px 24px 96px; color: #1f2937; line-height: 1.6; }
        .mga section { margin-top: 64px; }
        .mga h1 { font-size: clamp(2rem, 4.6vw, 3rem); line-height: 1.1; letter-spacing: -0.03em; font-weight: 800; color: #0a0a0f; margin: 0 0 20px; text-wrap: balance; }
        .mga h2 { font-size: clamp(1.4rem, 2.6vw, 1.9rem); line-height: 1.2; letter-spacing: -0.02em; font-weight: 700; color: #0a0a0f; margin: 0 0 20px; }
        .mga h3 { font-size: 1.05rem; font-weight: 700; color: #0a0a0f; margin: 28px 0 10px; }
        .mga p { max-width: 68ch; margin: 16px 0; }
        .mga .mga-lead { font-size: 18px; margin: 0; }
        .mga .mga-note { font-size: 14px; color: #4b5563; }
        .mga p a { color: #0f766e; text-decoration: underline; }
        .mga a:focus-visible, .mga pre:focus-visible, .mga-scroll:focus-visible { outline: 3px solid #0f766e; outline-offset: 2px; }
        .mga-scroll { overflow-x: auto; }
        .mga-scroll table { width: 100%; border-collapse: collapse; background: #fff; }
        .mga-scroll th, .mga-scroll td { text-align: left; vertical-align: top; padding: 12px 16px; border-bottom: 1px solid #e5e7eb; }
        .mga-scroll thead th { font-size: 14px; color: #374151; }
        .mga-scroll tbody th { font-weight: 500; }
        .mga pre { margin: 0; padding: 20px; overflow-x: auto; border-radius: 10px; border: 1px solid #e5e7eb; background: #f9fafb; color: #1f2937; font-size: 14px; line-height: 1.6; }
      `})]})}export{p as MuiGridAlternative};