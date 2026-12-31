import{t as e}from"./index-CKOO484n.js";import{t}from"./lib-maX4cx6G.js";var n=e();function r(e){let r={code:`code`,h1:`h1`,h2:`h2`,p:`p`,...t(),...e.components};return n.jsxs(n.Fragment,{children:[n.jsx(r.h1,{children:`TkxTabs — docs`}),`
`,n.jsxs(r.p,{children:[n.jsx(r.code,{children:`TkxTabs`}),` switches between sibling views of the same object, such as the
Overview / Activity / Settings of one record. Reach for it when the
sections are peers, the user will move between them often, and only one
needs to be visible at a time. Do not use tabs for sequential steps (use
a stepper) or for content that should all be readable at once (use
`,n.jsx(r.code,{children:`TkxAccordion`}),`). It is a compound component — `,n.jsx(r.code,{children:`TkxTabList`}),`, `,n.jsx(r.code,{children:`TkxTab`}),`,
`,n.jsx(r.code,{children:`TkxTabPanels`}),`, `,n.jsx(r.code,{children:`TkxTabPanel`}),` — with a roving tabindex, arrow-key
navigation and correct `,n.jsx(r.code,{children:`aria-controls`}),` wiring; pass `,n.jsx(r.code,{children:`tabCount`}),` so
keyboard navigation knows the bounds, and use `,n.jsx(r.code,{children:`activeIndex`}),` + `,n.jsx(r.code,{children:`onChange`}),`
to control it or `,n.jsx(r.code,{children:`defaultIndex`}),` to leave it uncontrolled.`]}),`
`,n.jsx(r.h2,{children:`Key props`}),`
`,n.jsxs(r.p,{children:[`| Prop | Use |
|---|---|
| `,n.jsx(r.code,{children:`activeIndex`}),` / `,n.jsx(r.code,{children:`onChange`}),` | Controlled mode |
| `,n.jsx(r.code,{children:`defaultIndex`}),` | Uncontrolled initial tab |
| `,n.jsx(r.code,{children:`tabCount`}),` | Number of tabs, for keyboard wrap-around |
| `,n.jsx(r.code,{children:`TkxTab disabled`}),` | Skips the tab in arrow navigation |`]})]})}function i(e={}){let{wrapper:i}={...t(),...e.components};return i?n.jsx(i,{...e,children:n.jsx(r,{...e})}):r(e)}export{i as default};