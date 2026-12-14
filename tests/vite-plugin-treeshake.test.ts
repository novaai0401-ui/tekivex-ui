// The build-time transform that keeps dist/ tree-shakeable. The end-to-end
// guard is the consumer-scenario budgets (`npm run size:check` in CI); these
// tests pin the source rewrite itself.
import { describe, it, expect } from 'vitest';
// @ts-expect-error -- plain ESM script without type declarations
import treeshake, { annotateForTreeShaking } from '../scripts/vite-plugin-treeshake.mjs';

const DEV = "typeof process !== 'undefined' && process.env.NODE_ENV !== 'production'";

describe('annotateForTreeShaking', () => {
  it('marks forwardRef / memo / createContext / lazy calls pure, with or without type args', () => {
    const src = [
      'export const A = forwardRef<HTMLButtonElement, Props>((p, ref) => null);',
      'export const B = React.forwardRef((p, ref) => null);',
      'const C = memo(Inner);',
      'const Ctx = createContext<Value | null>(null);',
      'const L = lazy(() => import("./x"));',
    ].join('\n');
    const out = annotateForTreeShaking(src);
    expect(out).toContain('= /*#__PURE__*/ forwardRef<HTMLButtonElement, Props>(');
    expect(out).toContain('= /*#__PURE__*/ React.forwardRef(');
    expect(out).toContain('= /*#__PURE__*/ memo(Inner)');
    expect(out).toContain('= /*#__PURE__*/ createContext<Value | null>(null)');
    expect(out).toContain('= /*#__PURE__*/ lazy(');
  });

  it('leaves imports, type positions, member calls and existing annotations alone', () => {
    const src = [
      "import { forwardRef, createContext } from 'react';",
      'type R = ReturnType<typeof forwardRef>;',
      'obj.memo(x);',
      'const D = /*#__PURE__*/ forwardRef(f);',
    ].join('\n');
    const out = annotateForTreeShaking(src);
    expect(out).toContain("import { forwardRef, createContext } from 'react';");
    expect(out).toContain('ReturnType<typeof forwardRef>');
    expect(out).toContain('obj.memo(x);');
    expect(out.match(/__PURE__/g)).toHaveLength(1);
  });

  it('makes top-level displayName writes dev-only', () => {
    const out = annotateForTreeShaking(
      [
        "TkxButton.displayName = 'TkxButton';",
        '(TkxSortable as { displayName?: string }).displayName = "TkxSortable"',
      ].join('\n'),
    );
    expect(out).toContain(`${DEV} && (TkxButton.displayName = 'TkxButton');`);
    expect(out).toContain(`${DEV} && ((TkxSortable as { displayName?: string }).displayName = "TkxSortable");`);
  });

  it('does not touch indented (non-top-level) displayName writes', () => {
    const src = 'function f() {\n  C.displayName = "C";\n}';
    expect(annotateForTreeShaking(src)).toBe(src);
  });

  it('keeps displayName when NODE_ENV is not production and drops it when it is', () => {
    const run = (env: string | undefined) => {
      const C: { displayName?: string } = {};
      const code = annotateForTreeShaking("C.displayName = 'C';");
      // eslint-disable-next-line no-new-func
      new Function('C', 'process', code)(C, env === undefined ? undefined : { env: { NODE_ENV: env } });
      return C.displayName;
    };
    expect(run('development')).toBe('C');
    expect(run('production')).toBeUndefined();
    expect(run(undefined)).toBeUndefined(); // no bundler: `process` is undefined, no throw
  });
});

describe('treeshake plugin', () => {
  const plugin = treeshake();
  it('only runs on build, before other transforms, on our src files', () => {
    expect(plugin.apply).toBe('build');
    expect(plugin.enforce).toBe('pre');
    expect(plugin.transform('const A = forwardRef(f);', '/repo/src/components/A.tsx')?.code).toContain('/*#__PURE__*/');
    expect(plugin.transform('const A = forwardRef(f);', '/repo/node_modules/x/src/A.tsx')).toBeNull();
    expect(plugin.transform('const A = forwardRef(f);', '/repo/tests/A.tsx')).toBeNull();
  });
});
