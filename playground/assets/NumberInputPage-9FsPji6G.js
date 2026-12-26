import{r as e}from"./rolldown-runtime-BLXQ4ufn.js";import{E as t}from"./vendor-charts-CwZDMLnP.js";import{t as n}from"./TkxNumberInput-Cb9ORZG-.js";import{t as r}from"./DemoSection-BRMbCPVA.js";import{t as i}from"./vendor-react-Bt0ctgpV.js";var a=e(t(),1),o=i();function s({theme:e}){let[t,i]=a.useState(0),[s,c]=a.useState(50);return o.jsxs(`div`,{style:{maxWidth:900,margin:`0 auto`,padding:`40px 32px`,color:e.text},children:[o.jsx(`h1`,{style:{fontSize:`2rem`,fontWeight:700,marginBottom:8},children:`Number Input`}),o.jsx(`p`,{style:{color:e.textMuted,marginBottom:32},children:`Numeric input with increment/decrement controls, min/max constraints, step, and prefix/suffix support.`}),o.jsx(r,{title:`Basic`,description:`A controlled number input with min/max constraints.`,theme:e,code:`import { TkxNumberInput } from 'tekivex-ui';
import { useState } from 'react';

const [value, setValue] = useState(0);

<TkxNumberInput
  value={value}
  onChange={setValue}
  label="Count"
  min={0}
  max={100}
/>`,children:o.jsxs(`div`,{children:[o.jsx(n,{value:t,onChange:i,label:`Count`,min:0,max:100}),o.jsxs(`p`,{style:{marginTop:8,fontSize:12,color:e.textMuted},children:[`Value: `,t]})]})}),o.jsx(r,{title:`With Prefix / Suffix`,description:`Display currency symbols, percentage signs, or other affixes.`,theme:e,code:`<TkxNumberInput
  value={value}
  onChange={setValue}
  label="Percentage"
  min={0}
  max={100}
  suffix="%"
/>

<TkxNumberInput
  defaultValue={9.99}
  label="Price"
  min={0}
  step={0.01}
  prefix="$"
/>`,children:o.jsxs(`div`,{style:{display:`flex`,alignItems:`flex-start`,gap:24,flexWrap:`wrap`},children:[o.jsx(n,{value:s,onChange:c,label:`Percentage`,min:0,max:100,suffix:`%`}),o.jsx(n,{defaultValue:9.99,label:`Price`,min:0,step:.01,prefix:`$`})]})}),o.jsx(r,{title:`Sizes`,description:`Available size presets: small, medium, and large.`,theme:e,code:`<TkxNumberInput defaultValue={10} size="sm" label="Small" />
<TkxNumberInput defaultValue={10} size="md" label="Medium" />
<TkxNumberInput defaultValue={10} size="lg" label="Large" />`,children:o.jsxs(`div`,{style:{display:`flex`,alignItems:`flex-start`,gap:24,flexWrap:`wrap`},children:[o.jsx(n,{defaultValue:10,size:`sm`,label:`Small`}),o.jsx(n,{defaultValue:10,size:`md`,label:`Medium`}),o.jsx(n,{defaultValue:10,size:`lg`,label:`Large`})]})}),o.jsx(r,{title:`Disabled`,description:`A disabled number input that cannot be interacted with.`,theme:e,code:`<TkxNumberInput defaultValue={42} disabled label="Disabled" />`,children:o.jsx(n,{defaultValue:42,disabled:!0,label:`Disabled`})}),o.jsx(`h2`,{style:{fontSize:`1.1rem`,fontWeight:600,marginBottom:16},children:`Props`}),o.jsxs(`table`,{style:{width:`100%`,borderCollapse:`collapse`,fontSize:13},children:[o.jsx(`thead`,{children:o.jsx(`tr`,{style:{borderBottom:`1px solid ${e.border}`},children:[`Prop`,`Type`,`Default`,`Description`].map(t=>o.jsx(`th`,{style:{textAlign:`left`,padding:`8px 12px`,color:e.textMuted,fontWeight:600},children:t},t))})}),o.jsx(`tbody`,{children:[[`value`,`number`,`—`,`Controlled value`],[`defaultValue`,`number`,`0`,`Initial value (uncontrolled)`],[`onChange`,`(v: number) => void`,`—`,`Change handler`],[`min`,`number`,`—`,`Minimum value`],[`max`,`number`,`—`,`Maximum value`],[`step`,`number`,`1`,`Increment/decrement step`],[`prefix`,`string`,`—`,`Text shown before value`],[`suffix`,`string`,`—`,`Text shown after value`],[`size`,`"sm" | "md" | "lg"`,`"md"`,`Input size`],[`disabled`,`boolean`,`false`,`Disable the input`],[`label`,`string`,`—`,`Input label`]].map(([t,n,r,i])=>o.jsxs(`tr`,{style:{borderBottom:`1px solid ${e.border}`},children:[o.jsx(`td`,{style:{padding:`8px 12px`,fontFamily:`monospace`,color:e.primary},children:t}),o.jsx(`td`,{style:{padding:`8px 12px`,fontFamily:`monospace`,color:e.info},children:n}),o.jsx(`td`,{style:{padding:`8px 12px`,fontFamily:`monospace`,color:e.textMuted},children:r}),o.jsx(`td`,{style:{padding:`8px 12px`,color:e.text},children:i})]},t))})]})]})}export{s as NumberInputPage};