import{t as e}from"./index-CKOO484n.js";import{t}from"./lib-maX4cx6G.js";var n=e();function r(e){let r={a:`a`,code:`code`,h1:`h1`,h2:`h2`,li:`li`,p:`p`,ul:`ul`,...t(),...e.components};return n.jsxs(n.Fragment,{children:[n.jsx(r.h1,{children:`TkxButton — docs`}),`
`,n.jsxs(r.p,{children:[n.jsx(r.code,{children:`TkxButton`}),` is the canonical action element. Variants, sizes, color
schemes, and a loading state — all in a single component.`]}),`
`,n.jsx(r.h2,{children:`When to use`}),`
`,n.jsxs(r.ul,{children:[`
`,n.jsxs(r.li,{children:[`A primary action on a form (`,n.jsx(r.code,{children:`variant="primary"`}),`)`]}),`
`,n.jsxs(r.li,{children:[`A secondary or destructive action (`,n.jsx(r.code,{children:`colorScheme="danger"`}),`)`]}),`
`,n.jsxs(r.li,{children:[`An inline link-style trigger (`,n.jsx(r.code,{children:`variant="link"`}),`)`]}),`
`]}),`
`,n.jsx(r.h2,{children:`When NOT to use`}),`
`,n.jsxs(r.p,{children:[`For navigation that changes URL, use `,n.jsx(r.code,{children:`<TkxButton as="a" href="...">`}),` or
just an `,n.jsx(r.code,{children:`<a>`}),` tag — buttons should perform actions, links should change
location.`]}),`
`,n.jsx(r.h2,{children:`Variants explained`}),`
`,n.jsxs(r.p,{children:[`| Variant | Use |
|---|---|
| `,n.jsx(r.code,{children:`primary`}),` | The single most-important action on the screen |
| `,n.jsx(r.code,{children:`secondary`}),` | Supporting actions next to a primary |
| `,n.jsx(r.code,{children:`outline`}),` | Non-destructive, equal-weight actions |
| `,n.jsx(r.code,{children:`ghost`}),` | Subtle, e.g. inside a card or tooltip |
| `,n.jsx(r.code,{children:`link`}),` | Inline action that reads as a link |`]}),`
`,n.jsx(r.h2,{children:`Loading state`}),`
`,n.jsxs(r.p,{children:[`When `,n.jsx(r.code,{children:`loading={true}`}),`, the button is `,n.jsx(r.code,{children:`aria-busy`}),` and `,n.jsx(r.code,{children:`disabled`}),`.
The label stays readable to screen readers; the spinner is `,n.jsx(r.code,{children:`aria-hidden`}),`.`]}),`
`,n.jsx(r.h2,{children:`Accessibility`}),`
`,n.jsxs(r.ul,{children:[`
`,n.jsxs(r.li,{children:[`44×44 minimum touch target on `,n.jsx(r.code,{children:`size="md"`}),` and above`]}),`
`,n.jsxs(r.li,{children:[n.jsx(r.code,{children:`:focus-visible`}),` outline at 2px (configurable via theme)`]}),`
`,n.jsxs(r.li,{children:[n.jsx(r.code,{children:`aria-pressed`}),` when used as a toggle (set `,n.jsx(r.code,{children:`pressed={true}`}),`)`]}),`
`,n.jsxs(r.li,{children:[`Disables all pointer events when `,n.jsx(r.code,{children:`disabled`}),` — never visually-only`]}),`
`]}),`
`,n.jsx(r.h2,{children:`Source`}),`
`,n.jsxs(r.ul,{children:[`
`,n.jsx(r.li,{children:n.jsx(r.a,{href:`https://www.tekivex.com/ui`,children:n.jsx(r.code,{children:`src/components/TkxButton.tsx`})})}),`
`,n.jsxs(r.li,{children:[`Docs page on the canonical site: `,n.jsx(r.a,{href:`https://www.tekivex.com/ui/components/button/`,children:`/components/button/`})]}),`
`]})]})}function i(e={}){let{wrapper:i}={...t(),...e.components};return i?n.jsx(i,{...e,children:n.jsx(r,{...e})}):r(e)}export{i as default};