import{t as e}from"./index-CKOO484n.js";import{t}from"./lib-maX4cx6G.js";var n=e();function r(e){let r={code:`code`,h1:`h1`,h2:`h2`,p:`p`,...t(),...e.components};return n.jsxs(n.Fragment,{children:[n.jsx(r.h1,{children:`TkxSelect — docs`}),`
`,n.jsxs(r.p,{children:[n.jsx(r.code,{children:`TkxSelect`}),` is the listbox-style picker for choosing one or many values
from a known set. Reach for it when there are more than five or six
options (otherwise `,n.jsx(r.code,{children:`TkxRadioGroup`}),` or `,n.jsx(r.code,{children:`TkxCheckbox`}),` is faster to scan),
when options need grouping, icons or descriptions, or when the user must
be able to type to filter (`,n.jsx(r.code,{children:`searchable`}),`). Pass `,n.jsx(r.code,{children:`multiple`}),` for tag-style
multi-select and `,n.jsx(r.code,{children:`clearable`}),` to let the user reset to empty. It is fully
keyboard-operable and announces the selected option, so it is the right
choice over a native `,n.jsx(r.code,{children:`<select>`}),` whenever you need custom rendering without
giving up accessibility.`]}),`
`,n.jsx(r.h2,{children:`Key props`}),`
`,n.jsxs(r.p,{children:[`| Prop | Use |
|---|---|
| `,n.jsx(r.code,{children:`options`}),` | `,n.jsx(r.code,{children:`{ value, label, group?, disabled?, icon?, description? }[]`}),` |
| `,n.jsx(r.code,{children:`value`}),` / `,n.jsx(r.code,{children:`onChange`}),` | Controlled value — `,n.jsx(r.code,{children:`string`}),` or `,n.jsx(r.code,{children:`string[]`}),` when `,n.jsx(r.code,{children:`multiple`}),` |
| `,n.jsx(r.code,{children:`searchable`}),` | Type-to-filter; use `,n.jsx(r.code,{children:`virtualScroll`}),` for very long lists |
| `,n.jsx(r.code,{children:`isInvalid`}),` + `,n.jsx(r.code,{children:`errorMessage`}),` | Validation state |`]})]})}function i(e={}){let{wrapper:i}={...t(),...e.components};return i?n.jsx(i,{...e,children:n.jsx(r,{...e})}):r(e)}export{i as default};