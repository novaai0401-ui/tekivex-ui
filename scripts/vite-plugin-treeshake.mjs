// ─────────────────────────────────────────────────────────────────────────────
// vite-plugin-treeshake — make dist/ tree-shakeable by consumer bundlers.
//
// Each entry ships as one file (see vite.config.ts: chunk files break Next.js
// RSC), so a consumer's bundler has to drop unused components *inside* that
// file. Two common React patterns stop it from doing so:
//
//   const TkxFoo = forwardRef(...)      A call the bundler can't prove pure:
//                                       kept even when TkxFoo is unused.
//   TkxFoo.displayName = 'TkxFoo';      A property write: a side effect that
//                                       keeps TkxFoo (and everything it uses)
//                                       alive.
//
// Measured on 4.7.1: an app importing only TkxButton bundled ~91 KB gzip,
// because every component in the root entry survived.
//
// This transform runs on our own source during `vite build` only:
//
//   1. `forwardRef(` / `memo(` / `createContext(` / `lazy(` (optionally
//      `React.`-qualified, optionally with TS type arguments) get a
//      `/*#__PURE__*/` annotation, which Rollup, Rolldown, esbuild, webpack
//      (terser) and Parcel (SWC) all honour.
//   2. A top-level `X.displayName = '…';` becomes
//        typeof process !== 'undefined' && process.env.NODE_ENV !== 'production' && (X.displayName = '…');
//      Production consumer builds replace NODE_ENV, the whole statement folds
//      away and X can be dropped. Dev builds keep the name for React DevTools.
//      The typeof guard keeps the file safe to load with no bundler at all
//      (plain <script type="module">, esm.sh), where `process` is undefined.
//
// Terser must keep the annotations: vite.config.ts sets
// `format.preserve_annotations: true`.
// ─────────────────────────────────────────────────────────────────────────────

const PURE_CALL = /(?<![\w$.])((?:React\.)?(?:forwardRef|memo|createContext|lazy))(?=\s*[<(])/g;

// `X.displayName = '…';` or `(X as { displayName?: string }).displayName = '…';`
// on its own line, at the start of the line (i.e. module top level).
const DISPLAY_NAME = /^((?:\([ \t]*)?[A-Za-z_$][\w$]*(?:[ \t]+as[ \t]+[^)\n]*\))?)\.displayName[ \t]*=[ \t]*([^;\n]+?)[ \t]*;?[ \t]*$/gm;

const DEV_ONLY = "typeof process !== 'undefined' && process.env.NODE_ENV !== 'production'";

/** Pure string transform, exported for tests. */
export function annotateForTreeShaking(code) {
  let out = code.replace(PURE_CALL, (m, call, offset, src) => {
    // Already annotated?
    const before = src.slice(Math.max(0, offset - 16), offset);
    return /__PURE__\*\/\s*$/.test(before) ? call : `/*#__PURE__*/ ${call}`;
  });
  out = out.replace(DISPLAY_NAME, (_m, target, value) => `${DEV_ONLY} && (${target}.displayName = ${value});`);
  return out;
}

/** @returns {import('vite').Plugin} */
export default function treeshakePlugin({ include = /\/src\/.*\.[jt]sx?$/ } = {}) {
  return {
    name: 'tekivex:treeshake',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      const path = id.split('?')[0];
      if (!include.test(path) || path.includes('/node_modules/')) return null;
      if (!/forwardRef|memo|createContext|lazy|displayName/.test(code)) return null;
      const out = annotateForTreeShaking(code);
      return out === code ? null : { code: out, map: null };
    },
  };
}
