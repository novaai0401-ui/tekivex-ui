import{t as e}from"./index-CKOO484n.js";import{t}from"./lib-maX4cx6G.js";var n=e();function r(e){let r={code:`code`,h1:`h1`,h2:`h2`,p:`p`,...t(),...e.components};return n.jsxs(n.Fragment,{children:[n.jsx(r.h1,{children:`TkxDataGrid — docs`}),`
`,n.jsxs(r.p,{children:[n.jsx(r.code,{children:`TkxDataGrid`}),` is the heavyweight table for operational data: hundreds or
thousands of rows that users sort, filter, select, group, page through,
edit inline and export. Reach for it when a screen's main job is working
a dataset — admin lists, order books, ledgers. If you only need to
present a short, read-mostly list with sortable headers, `,n.jsx(r.code,{children:`TkxTable`}),` is
lighter and simpler. Columns are declared with `,n.jsx(r.code,{children:`DataGridColumn`}),`, rows are
identified by `,n.jsx(r.code,{children:`rowKey`}),`, and every feature is opt-in: `,n.jsx(r.code,{children:`selectable`}),`,
`,n.jsx(r.code,{children:`showFilters`}),`, `,n.jsx(r.code,{children:`pageSize`}),`, `,n.jsx(r.code,{children:`groupBy`}),`, `,n.jsx(r.code,{children:`virtualScroll`}),`, `,n.jsx(r.code,{children:`showExport`}),`,
`,n.jsx(r.code,{children:`editable`}),` on a column plus `,n.jsx(r.code,{children:`onCellEdit`}),`, and `,n.jsx(r.code,{children:`childRowsKey`}),` for tree
data.`]}),`
`,n.jsx(r.h2,{children:`Key props`}),`
`,n.jsxs(r.p,{children:[`| Prop | Use |
|---|---|
| `,n.jsx(r.code,{children:`columns`}),` / `,n.jsx(r.code,{children:`data`}),` / `,n.jsx(r.code,{children:`rowKey`}),` | Required core |
| `,n.jsx(r.code,{children:`selectable`}),` + `,n.jsx(r.code,{children:`selectedRows`}),` / `,n.jsx(r.code,{children:`onSelectionChange`}),` | Row checkboxes |
| `,n.jsx(r.code,{children:`pageSize`}),` | Client-side pagination; omit for one long list |
| `,n.jsx(r.code,{children:`groupBy`}),` | Group rows by a column key with per-group aggregates |
| `,n.jsx(r.code,{children:`virtualScroll`}),` + `,n.jsx(r.code,{children:`rowHeight`}),` | Render only visible rows for large data |`]})]})}function i(e={}){let{wrapper:i}={...t(),...e.components};return i?n.jsx(i,{...e,children:n.jsx(r,{...e})}):r(e)}export{i as default};