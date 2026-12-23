// ─────────────────────────────────────────────────────────────────────────────
// Comparison with MUI X and AG Grid, plus how to move a grid over.
//
// Facts live in ../compare/mui-grid.json, which the prerender script also puts
// in the static HTML. They come from the published npm packages at the versions
// named there; re-check them when a version changes. The "after" code shown is
// the source of the grid that runs on the page.
// ─────────────────────────────────────────────────────────────────────────────

import type { ReactNode } from 'react';
import { usePageMeta } from '../use-page-meta';
import { withBase } from '../base';
import facts from '../compare/mui-grid.json';
import { Orders } from '../compare/After';
import afterCode from '../compare/After.tsx?raw';
import beforeCode from '../compare/before.txt?raw';

const { versions } = facts;

function Table({ label, head, children }: { label: string; head: string[]; children: ReactNode }) {
  return (
    <div className="mga-scroll" role="group" aria-label={label} tabIndex={0}>
      <table>
        <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function MuiGridAlternative() {
  usePageMeta(
    'Free MUI X Data Grid alternative with row grouping | TekiVex UI',
    'What MUI X and AG Grid charge for, what TekiVex UI includes for free, what it lacks, and how to move a grid over.',
  );
  return (
    <div className="mga">
      <h1>A free alternative to MUI X’s paid data grid</h1>
      <p className="mga-lead">
        Row grouping needs MUI X Premium or AG Grid Enterprise. In TekiVex UI it is free, along with group
        totals, tree rows and pinned columns. It is also a much younger grid, and it lacks things they have.
        Both sides are below.
      </p>

      <section aria-labelledby="mga-pick">
        <h2 id="mga-pick">Which grid should you pick?</h2>
        <Table label="Which grid to pick" head={['If you want', 'Pick']}>
          {facts.alternatives.map((a) => (
            <tr key={a.need}><th scope="row">{a.need}</th><td>{a.pick}</td></tr>
          ))}
        </Table>
      </section>

      <section aria-labelledby="mga-features">
        <h2 id="mga-features">Feature by feature</h2>
        <p>“Yes” means it is in the free version. A plan name means you need that paid plan.</p>
        <Table label="Feature comparison" head={['Feature', 'TekiVex UI', 'MUI X', 'AG Grid']}>
          {facts.features.map((f) => (
            <tr key={f.feature}>
              <th scope="row">{f.feature}</th><td>{f.tekivex}</td><td>{f.mui}</td><td>{f.ag}</td>
            </tr>
          ))}
        </Table>
        <p className="mga-note">
          Checked in {versions.checked} against the npm packages: tekivex-ui {versions.tekivex}, MUI X{' '}
          {versions.mui} and AG Grid {versions.ag}. MUI’s free grid shows at most 100 rows per page. For prices,
          see <a href="https://mui.com/pricing/">MUI</a> and{' '}
          <a href="https://www.ag-grid.com/license-pricing/">AG Grid</a>. Something wrong?{' '}
          <a href="https://github.com/novaai0401-ui/tekivex-ui/issues">Tell us</a>.
        </p>
      </section>

      <section aria-labelledby="mga-move">
        <h2 id="mga-move">Moving a grid over</h2>
        <h3>Before: MUI X Premium</h3>
        <pre tabIndex={0} aria-label="Code before, using MUI X Premium"><code>{beforeCode.trim()}</code></pre>
        <h3>After: TekiVex UI</h3>
        <pre tabIndex={0} aria-label="Code after, using TekiVex UI"><code>{afterCode.trim()}</code></pre>
        <h3>The result, running here</h3>
        <Orders />
        <p>
          Install it with <code>npm install tekivex-ui</code> and import <code>tekivex-ui/styles</code> once. You
          can move one grid at a time: it runs next to MUI in the same app. It has its own look, so set its{' '}
          <a href={withBase('/themes/')}>theme</a> to match yours.
        </p>
      </section>

      <section aria-labelledby="mga-map">
        <h2 id="mga-map">What each MUI setting becomes</h2>
        <Table label="MUI settings and their TekiVex UI equivalents" head={['MUI X', 'TekiVex UI', 'What to know']}>
          {facts.mapping.map((m) => (
            <tr key={m.mui}><th scope="row">{m.mui}</th><td>{m.tekivex}</td><td>{m.note}</td></tr>
          ))}
        </Table>
      </section>

      <section aria-labelledby="mga-try">
        <h2 id="mga-try">Try it with your own data</h2>
        <p>
          <a href={withBase('/csv-to-grid/')}>Paste a CSV</a> to get a working grid and its code. If something you
          need is missing, <a href="https://github.com/novaai0401-ui/tekivex-ui/issues">open an issue</a>. That
          is how we decide what to build next.
        </p>
      </section>

      <style>{`
        .mga { max-width: 960px; margin: 0 auto; padding: 72px 24px 96px; color: #1f2937; line-height: 1.6; }
        .mga section { margin-top: 64px; }
        .mga h1 { font-size: clamp(2rem, 4.6vw, 3rem); line-height: 1.1; letter-spacing: -0.03em; font-weight: 800; color: #0a0a0f; margin: 0 0 20px; text-wrap: balance; }
        .mga h2 { font-size: clamp(1.4rem, 2.6vw, 1.9rem); line-height: 1.2; letter-spacing: -0.02em; font-weight: 700; color: #0a0a0f; margin: 0 0 20px; }
        .mga h3 { font-size: 1.05rem; font-weight: 700; color: #0a0a0f; margin: 28px 0 10px; }
        .mga p { max-width: 68ch; margin: 16px 0; }
        .mga .mga-lead { font-size: 18px; margin: 0; }
        .mga .mga-note { font-size: 14px; color: #4b5563; }
        .mga p a { color: #0f766e; text-decoration: underline; }
        .mga a:focus-visible, .mga pre:focus-visible, .mga-scroll:focus-visible { outline: 3px solid #0f766e; outline-offset: 2px; }
        .mga-scroll { overflow-x: auto; }
        .mga-scroll table { width: 100%; border-collapse: collapse; background: #fff; }
        .mga-scroll th, .mga-scroll td { text-align: left; vertical-align: top; padding: 12px 16px; border-bottom: 1px solid #e5e7eb; }
        .mga-scroll thead th { font-size: 14px; color: #374151; }
        .mga-scroll tbody th { font-weight: 500; }
        .mga pre { margin: 0; padding: 20px; overflow-x: auto; border-radius: 10px; border: 1px solid #e5e7eb; background: #f9fafb; color: #1f2937; font-size: 14px; line-height: 1.6; }
      `}</style>
    </div>
  );
}
