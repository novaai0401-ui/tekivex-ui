// Server-side render through the ESM entry points, in plain Node (no bundler).
import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { ThemeProvider, TkxButton, TkxCard, sanitizeString } from 'tekivex-ui';
import { useDisclosure } from 'tekivex-ui/headless';
import { auroraLight } from 'tekivex-ui/themes';
import { createAgent } from 'tekivex-ui/agent';

for (const [name, v] of Object.entries({ useDisclosure, auroraLight, createAgent, sanitizeString })) {
  if (!v) throw new Error(`ESM export missing: ${name}`);
}
const html = renderToString(
  h(ThemeProvider, { mode: 'light' }, h(TkxCard, null, h(TkxButton, null, 'SSR button'))),
);
if (!html.includes('SSR button') || !html.includes('<button')) throw new Error(`unexpected SSR output: ${html.slice(0, 300)}`);
console.log('  ✓ ESM: imports resolve and renderToString works');
