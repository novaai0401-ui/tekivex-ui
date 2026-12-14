// Same check through the CommonJS (require) entry points.
const { createElement: h } = require('react');
const { renderToString } = require('react-dom/server');
const { ThemeProvider, TkxButton, TkxCard } = require('tekivex-ui');
const { useDisclosure } = require('tekivex-ui/headless');
const { auroraLight } = require('tekivex-ui/themes');

if (!useDisclosure || !auroraLight) throw new Error('CJS subpath export missing');
const html = renderToString(
  h(ThemeProvider, { mode: 'light' }, h(TkxCard, null, h(TkxButton, null, 'SSR button'))),
);
if (!html.includes('SSR button')) throw new Error(`unexpected SSR output: ${html.slice(0, 300)}`);
console.log('  ✓ CJS: require() resolves and renderToString works');
