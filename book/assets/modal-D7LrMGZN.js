import{t as e}from"./index-CKOO484n.js";import{t}from"./lib-maX4cx6G.js";var n=e();function r(e){let r={code:`code`,h1:`h1`,h2:`h2`,p:`p`,...t(),...e.components};return n.jsxs(n.Fragment,{children:[n.jsx(r.h1,{children:`TkxModal — docs`}),`
`,n.jsxs(r.p,{children:[n.jsx(r.code,{children:`TkxModal`}),` is a centred, focus-trapped dialog for decisions that must
block the page: confirming a destructive action, a short form that cannot
be abandoned half-way, or a message the user must acknowledge. Reach for
it only when interrupting the user is the point. For secondary workflows
that run alongside the page (filters, detail panes, settings) use
`,n.jsx(r.code,{children:`TkxDrawer`}),`; for passive feedback use `,n.jsx(r.code,{children:`TkxToast`}),`. It requires a `,n.jsx(r.code,{children:`title`}),`
(used as the dialog's accessible name), returns focus to the trigger on
close, and supports `,n.jsx(r.code,{children:`sm`}),` / `,n.jsx(r.code,{children:`md`}),` / `,n.jsx(r.code,{children:`lg`}),` / `,n.jsx(r.code,{children:`full`}),` sizes plus an optional
`,n.jsx(r.code,{children:`footer`}),` slot for action buttons.`]}),`
`,n.jsx(r.h2,{children:`Key props`}),`
`,n.jsxs(r.p,{children:[`| Prop | Use |
|---|---|
| `,n.jsx(r.code,{children:`isOpen`}),` / `,n.jsx(r.code,{children:`onClose`}),` | Fully controlled — you own the open state |
| `,n.jsx(r.code,{children:`size`}),` | `,n.jsx(r.code,{children:`sm`}),`, `,n.jsx(r.code,{children:`md`}),`, `,n.jsx(r.code,{children:`lg`}),`, `,n.jsx(r.code,{children:`full`}),` |
| `,n.jsx(r.code,{children:`closeOnOverlayClick`}),` / `,n.jsx(r.code,{children:`closeOnEscape`}),` | Turn off for forms with unsaved input |
| `,n.jsx(r.code,{children:`footer`}),` | Action row; keep the primary action right-most |`]})]})}function i(e={}){let{wrapper:i}={...t(),...e.components};return i?n.jsx(i,{...e,children:n.jsx(r,{...e})}):r(e)}export{i as default};