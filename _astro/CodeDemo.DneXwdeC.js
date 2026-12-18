import{_n as e,bn as t,t as n}from"./Preview.8xvIGMf1.js";var r=t(),i=`interface Greeting {
  name: string;
  excited?: boolean;
}

// Build the greeting line
export function greet({ name, excited }: Greeting): string {
  const punctuation = excited ? '!' : '.';
  return \`Hello, \${name}\${punctuation}\`;
}`;function a(){return r.jsx(n,{style:{flexDirection:`column`,alignItems:`stretch`},children:r.jsx(`div`,{style:{minWidth:320,width:`100%`},children:r.jsx(e,{language:`ts`,filename:`greet.ts`,code:i})})})}function o(){return r.jsx(n,{label:`showLineNumbers + highlightLines`,style:{flexDirection:`column`,alignItems:`stretch`},children:r.jsx(`div`,{style:{minWidth:320,width:`100%`},children:r.jsx(e,{language:`ts`,showLineNumbers:!0,highlightLines:[8,9],code:i})})})}export{a as CodeBasic,o as CodeLineNumbers};