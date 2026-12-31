// ─────────────────────────────────────────────────────────────────────────────
// Internal links of the built site.
//
// Astro adds the site's path prefix (/ui) to its own navigation, but not to
// links written in the docs content. fixLinks() adds it to those, and returns
// the internal links that still point at nothing.
//
//   node scripts/site-links.mjs docs-site/dist /ui
// ─────────────────────────────────────────────────────────────────────────────
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, posix, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ORIGIN = 'https://www.tekivex.com';
// Articles on the main site, which this build cannot check. A full address is
// needed: other tekivex.com links outside /ui are nearly always a missing /ui.
const MAIN_SITE = `${ORIGIN}/use-cases/`;

function htmlFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? htmlFiles(p) : p.endsWith('.html') ? [p] : [];
  });
}

function resolves(dist, path) {
  let p;
  try {
    p = join(dist, decodeURI(path));
  } catch {
    return false;
  }
  if (!existsSync(p)) return false;
  return !statSync(p).isDirectory() || existsSync(join(p, 'index.html'));
}

/** Rewrites the pages under `dist` in place. `base` is '' or like '/ui'. */
export function fixLinks(dist, base) {
  let fixed = 0;
  const broken = [];
  for (const file of htmlFiles(dist)) {
    const page = '/' + relative(dist, file).split(sep).join('/').replace(/index\.html$/, '');
    // Live demos hold sample links, and React checks their markup when it loads.
    const parts = readFileSync(file, 'utf8').split(/(<astro-island\b[\s\S]*?<\/astro-island>)/);
    const before = fixed;
    const out = parts.map((part, i) =>
      i % 2
        ? part
        : part.replace(/(<a\b[^>]*?\shref=")([^"]*)(")/g, (all, open, href, close) => {
            if (href.startsWith(MAIN_SITE)) return all;
            const own = href.startsWith(ORIGIN + '/') ? href.slice(ORIGIN.length) : href;
            if (!own || own.startsWith('//') || /^([a-z][a-z0-9+.-]*:|#|\?)/i.test(own)) return all;
            const path = own.split(/[?#]/)[0];
            const absolute = path.startsWith('/') ? path : posix.join(base + page, path);
            if (absolute === base || absolute.startsWith(base + '/')) {
              if (resolves(dist, absolute.slice(base.length) || '/')) return all;
            } else if (own === href && resolves(dist, absolute)) {
              fixed++;
              return open + base + href + close;
            }
            broken.push(`${page} -> ${href}`);
            return all;
          }),
    );
    if (fixed > before) writeFileSync(file, out.join(''));
  }
  return { fixed, broken };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { fixed, broken } = fixLinks(process.argv[2], process.argv[3] ?? '');
  console.log(`${fixed} links fixed, ${broken.length} broken`);
  for (const b of broken) console.log('  ' + b);
  process.exit(broken.length ? 1 : 0);
}
