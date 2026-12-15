// tekivex-ui/agent/runtime is the agent without React, for Vue, Svelte,
// Solid, vanilla and server-only apps. Importing anything from
// tekivex-ui/agent pulls React into the bundle (its components need it, and
// React's modules cannot be tree-shaken away), so this entry must never
// import `react` at runtime, directly or through any module it reaches.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import * as runtime from '../../src/agent/runtime';
import * as full from '../../src/agent';

const ROOT = resolve(__dirname, '../..');

/** Runtime (non-type) import specifiers of a TS module. */
function runtimeImports(code: string): string[] {
  const out: string[] = [];
  const stripped = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const re = /^\s*(import|export)\s+(type\s+)?([\s\S]*?)\s*from\s*['"]([^'"]+)['"]/gm;
  for (const m of stripped.matchAll(re)) {
    if (m[2]) continue; // import type / export type
    const clause = m[3].trim();
    // `import { type A, type B }` is type-only as well.
    const braced = /^\{([\s\S]*)\}$/.exec(clause);
    if (braced && braced[1].split(',').every((s) => !s.trim() || /^type\s/.test(s.trim()))) continue;
    out.push(m[4]);
  }
  for (const m of stripped.matchAll(/^\s*import\s+['"]([^'"]+)['"]/gm)) out.push(m[1]);
  for (const m of stripped.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)) out.push(m[1]);
  return out;
}

function resolveLocal(from: string, spec: string): string | null {
  const base = resolve(dirname(from), spec);
  for (const c of [base, `${base}.ts`, `${base}.tsx`, resolve(base, 'index.ts'), resolve(base, 'index.tsx')]) {
    if (existsSync(c) && !c.endsWith('/') && /\.tsx?$/.test(c)) return c;
  }
  return null;
}

/** Every bare package the entry reaches at runtime, with the path that reached it. */
function reachablePackages(entry: string): Map<string, string[]> {
  const seen = new Set<string>();
  const packages = new Map<string, string[]>();
  const stack: Array<{ file: string; chain: string[] }> = [{ file: entry, chain: [] }];
  while (stack.length) {
    const { file, chain } = stack.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    const here = [...chain, file.replace(`${ROOT}/`, '')];
    for (const spec of runtimeImports(readFileSync(file, 'utf8'))) {
      if (spec.startsWith('.')) {
        const next = resolveLocal(file, spec);
        if (next) stack.push({ file: next, chain: here });
      } else if (!packages.has(spec)) {
        packages.set(spec, here);
      }
    }
  }
  return packages;
}

describe('tekivex-ui/agent/runtime', () => {
  it('never imports React at runtime, directly or indirectly', () => {
    const pkgs = reachablePackages(resolve(ROOT, 'src/agent/runtime.ts'));
    const react = [...pkgs].filter(([p]) => p === 'react' || p.startsWith('react/') || p === 'react-dom' || p.startsWith('react-dom/'));
    expect(react.map(([p, chain]) => `${p} via ${chain.join(' → ')}`)).toEqual([]);
  });

  it('has no runtime dependencies at all', () => {
    expect([...reachablePackages(resolve(ROOT, 'src/agent/runtime.ts')).keys()]).toEqual([]);
  });

  it('the walker does see React in the full entry (so the check above is real)', () => {
    expect([...reachablePackages(resolve(ROOT, 'src/agent/index.ts')).keys()]).toContain('react');
  });

  it('exports the same objects as tekivex-ui/agent', () => {
    for (const [name, value] of Object.entries(runtime)) {
      expect((full as Record<string, unknown>)[name], name).toBe(value);
    }
  });

  it('leaves out only the React components and hooks', () => {
    const missing = Object.keys(full).filter((k) => !(k in runtime)).sort();
    for (const name of missing) {
      expect(name, `${name} is in tekivex-ui/agent but not in agent/runtime`).toMatch(
        // DEFAULT_AGENT_STATUS_LABELS is TkxAgentStatus's label table, defined in the component file.
        /^(Tkx[A-Z]\w*|use[A-Z]\w*|DevToolsPanel|DEFAULT_AGENT_STATUS_LABELS)$/,
      );
    }
  });

  it('includes the framework bindings and the core runtime', () => {
    for (const name of [
      'createAgent',
      'Agent',
      'createAgentController',
      'createUseAgentVue',
      'createAgentStore',
      'createUseAgentSolid',
      'createApprovalQueue',
      'createAgentRoute',
      'AnthropicProvider',
      'mcpTools',
    ]) {
      expect(runtime, name).toHaveProperty(name);
    }
  });

  it('is wired into the build and package exports', () => {
    const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'));
    expect(pkg.exports['./agent/runtime'].import.default).toBe('./dist/agent-runtime.js');
    expect(pkg.exports['./agent/runtime'].require.default).toBe('./dist/agent-runtime.cjs');
    expect(readFileSync(resolve(ROOT, 'vite.config.ts'), 'utf8')).toContain("'agent-runtime': 'src/agent/runtime.ts'");
    expect(readFileSync(resolve(ROOT, 'scripts/build-all-entries.mjs'), 'utf8')).toContain("'agent-runtime'");
    expect(readFileSync(resolve(ROOT, 'scripts/emit-dts-shims.mjs'), 'utf8')).toContain("src: './src/agent/runtime'");
  });
});
