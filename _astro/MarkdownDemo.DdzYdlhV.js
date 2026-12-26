import{F as e,bn as t,t as n}from"./Preview.DP7ZsEnZ.js";var r=t(),i=`# Hello, **Markdown**

A small sample to show the renderer in action.

- Lists work
- _Italic_ and **bold**
- \`inline code\`

> Blockquotes are styled to match the design system.

\`\`\`tsx
import { TkxMarkdown } from 'tekivex-ui';

<TkxMarkdown source={mdString} />
\`\`\`

| Feature   | Supported |
|-----------|:---------:|
| Headings  | ✓         |
| Tables    | ✓         |
| Code      | ✓         |
| Sanitised | ✓         |
`;function a(){return r.jsx(n,{label:`Rendering a markdown string`,children:r.jsx(`div`,{style:{width:`100%`,maxWidth:560},children:r.jsx(e,{source:i})})})}export{a as MarkdownBasic};